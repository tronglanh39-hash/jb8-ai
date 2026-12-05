/**
 * GET /api/evaluation/updates/stream — 平台详情页右列实时推送（SSE 短连接，v1）。
 * 设计文档 docs/PLATFORM_UPDATES_DESIGN_20261201.md §3.4：
 *   GET ?brand=<slug>&module=<...>&since=<游标 published_at|sort_order|id>
 *   → 200 text/event-stream（force-dynamic，runtime = "nodejs"，
 *     写法与限流思路抄 app/api/blockchain/probe/route.ts）。
 *   事件：update（data: {"items":[UpdateItem…], "lastCollectedAt":"…"}，
 *     有新已发布动态时推）、heartbeat（每 25 秒一次）、done（服务端
 *     55 秒主动断开，data: {"reason":"timeout"}，客户端立即重连）。
 *
 * 服务端：连接建立后每 5 秒查一次 D1（SELECT MAX(id), MAX(published_at),
 * COUNT(*) FROM evaluation_updates WHERE platform_slug=? AND
 * status='published'；有新 id → 取新行推送）。重连带 since 时先回放
 * since 之后的新行再进入轮询，重连不丢不重（客户端按 id 去重兜底）。
 * 另补一条：draft → published 的发布动作不产生新 id，只改变 COUNT；
 * COUNT 变化而 MAX(id) 不变时，对当前前 5 条做 id 差分再推送，避免
 * “后台点了发布、页面却等不到推送”的漏推。
 *
 * 限流：每 IP 同时最多 3 条 stream 连接 + 全局连接数软上限 100；
 * 超限返回 429 JSON，客户端直接进轮询模式（EventSource 拿不到状态码，
 * 靠“3 次重连失败 → 轮询”兜底，见 PlatformUpdatesLive）。
 *
 * 诚实口径（§3.4）：“10 秒内显示”指内容进入 D1 已发布态之后 10 秒内
 * 出现在已打开的页面上；采集本身（agent 每日/每 30–60 分钟跑批 +
 * 人工导入）不在这 10 秒内。本路由只对“已入库已发布”负责。
 *
 * 计时与限流数字可用环境变量覆盖，仅供测试用（生产不设即默认值）：
 * UPDATES_STREAM_POLL_MS / UPDATES_STREAM_TTL_MS /
 * UPDATES_STREAM_HEARTBEAT_MS / UPDATES_STREAM_MAX_PER_IP /
 * UPDATES_STREAM_GLOBAL_MAX。
 */
import { NextResponse } from "next/server";
import { getDbOrNull } from "@/lib/evaluation";
import type { D1Like } from "@/lib/d1";
import {
  isUpdatesUnavailableError,
  toLocalizedUpdateItems,
  type UpdateItem,
} from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 服务端轮询 D1 的间隔：新已发布动态最迟该间隔后被发现（默认 5 秒）。 */
const POLL_MS_DEFAULT = 5_000;
/** 单连接最长存活：到期发 done 后关闭，客户端立即重连（默认 55 秒）。 */
const STREAM_TTL_MS_DEFAULT = 55_000;
/** 心跳间隔：防中间代理掐连接（默认 25 秒）。 */
const HEARTBEAT_MS_DEFAULT = 25_000;
/** 每 IP 同时最多 stream 连接数（超限 429，客户端进轮询模式）。 */
const MAX_PER_IP_DEFAULT = 3;
/** 全局连接数软上限（超限 429）。 */
const GLOBAL_MAX_DEFAULT = 100;
/** 单次推送/回放最多条数。 */
const MAX_BATCH = 50;
/** 右列一屏条数：COUNT 变化时只对前 5 条做 id 差分（超出本页不展示）。 */
const LIVE_LIMIT = 5;

function envNum(name: string, fallback: number): number {
  const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env?.[name];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/* ------------------------------------------------------------------ */
/* 并发连接数（内存计数；Workers 多实例下为每实例计数，v1 够用）          */
/* ------------------------------------------------------------------ */

const liveByIp = new Map<string, Set<symbol>>();
let liveTotal = 0;

/** 仅供测试：清空并发连接计数。 */
export function resetUpdatesStreamLimitsForTests(): void {
  liveByIp.clear();
  liveTotal = 0;
}

function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

/* ------------------------------------------------------------------ */
/* 游标与取数（游标格式与 lib/evaluation-updates.ts 一致）               */
/* ------------------------------------------------------------------ */

/** 解析游标：三段 `published_at|sort_order|id`，兼容两段 `published_at|id`。 */
function parseSince(since: string | null): {
  publishedAt: string;
  sortOrder: number;
  id: number;
} | null {
  if (!since) return null;
  const parts = since.split("|");
  if (parts.length === 2) {
    const id = Number(parts[1]);
    if (!parts[0] || !Number.isFinite(id)) return null;
    return { publishedAt: parts[0], sortOrder: 0, id };
  }
  if (parts.length === 3) {
    const sortOrder = Number(parts[1]);
    const id = Number(parts[2]);
    if (!parts[0] || !Number.isFinite(sortOrder) || !Number.isFinite(id)) return null;
    return { publishedAt: parts[0], sortOrder, id };
  }
  return null;
}

const FEED_SELECT = `SELECT u.id, u.platform_slug AS platformSlug, u.module, u.channel,
  u.kind, u.title, u.summary, u.url, u.media_url AS mediaUrl,
  u.published_at AS publishedAt, u.sort_order AS sortOrder, u.is_pinned AS isPinned,
  u.account_id AS accountId,
  a.handle AS accountHandle
FROM evaluation_updates u LEFT JOIN evaluation_accounts a ON a.id = u.account_id`;

/** 游标之后的新行（回放用；含置顶行，客户端按 id 去重）。 */
async function fetchNewerThanCursor(
  db: D1Like,
  brand: string,
  module: string | undefined,
  cur: { publishedAt: string; sortOrder: number; id: number },
  locale: string | undefined,
): Promise<UpdateItem[]> {
  const conds = [
    "u.platform_slug = ?",
    "u.status = 'published'",
    `(u.published_at > ? OR (u.published_at = ? AND u.sort_order > ?) OR (u.published_at = ? AND u.sort_order = ? AND u.id > ?))`,
  ];
  const args: unknown[] = [
    brand,
    cur.publishedAt,
    cur.publishedAt,
    cur.sortOrder,
    cur.publishedAt,
    cur.sortOrder,
    cur.id,
  ];
  if (module) {
    conds.push("u.module = ?");
    args.push(module);
  }
  const { results } = await db
    .prepare(
      `${FEED_SELECT} WHERE ${conds.join(" AND ")} ORDER BY u.published_at ASC, u.sort_order ASC, u.id ASC LIMIT ?`,
    )
    .bind(...args, MAX_BATCH)
    .all<Record<string, unknown>>();
  return toLocalizedUpdateItems(db, locale, results);
}

/** id 大于 lastId 的新行（轮询主路径；含置顶行）。 */
async function fetchNewerThanId(
  db: D1Like,
  brand: string,
  module: string | undefined,
  lastId: number,
  locale: string | undefined,
): Promise<UpdateItem[]> {
  const conds = ["u.platform_slug = ?", "u.status = 'published'", "u.id > ?"];
  const args: unknown[] = [brand, lastId];
  if (module) {
    conds.push("u.module = ?");
    args.push(module);
  }
  const { results } = await db
    .prepare(
      `${FEED_SELECT} WHERE ${conds.join(" AND ")} ORDER BY u.published_at ASC, u.sort_order ASC, u.id ASC LIMIT ?`,
    )
    .bind(...args, MAX_BATCH)
    .all<Record<string, unknown>>();
  return toLocalizedUpdateItems(db, locale, results);
}

/** 当前前 N 条已发布动态（COUNT 变化时的 id 差分与连接初识 seen 集用）。 */
async function fetchTop(
  db: D1Like,
  brand: string,
  module: string | undefined,
  limit: number,
  locale: string | undefined,
): Promise<UpdateItem[]> {
  const conds = ["u.platform_slug = ?", "u.status = 'published'"];
  const args: unknown[] = [brand];
  if (module) {
    conds.push("u.module = ?");
    args.push(module);
  }
  const { results } = await db
    .prepare(
      `${FEED_SELECT} WHERE ${conds.join(" AND ")} ORDER BY u.published_at DESC, u.sort_order DESC, u.id DESC LIMIT ?`,
    )
    .bind(...args, limit)
    .all<Record<string, unknown>>();
  return toLocalizedUpdateItems(db, locale, results);
}

/**
 * 该品牌最近一次成功采集入库时间（update 事件附带，供右列底部“更新于”用）。
 * evaluation_collection_runs 表未建（迁移 071 未应用）时回退
 * MAX(collected_at)；都没有为 null。缺表不抛错。
 */
async function getLastCollectedAt(db: D1Like, brand: string): Promise<string | null> {
  try {
    const row = await db
      .prepare(
        `SELECT ran_at AS ranAt FROM evaluation_collection_runs
         WHERE platform_slug = ? AND status = 'success'
         ORDER BY ran_at DESC, id DESC LIMIT 1`,
      )
      .bind(brand)
      .first<{ ranAt: string | null }>();
    return row?.ranAt ?? null;
  } catch (e) {
    if (!/no such table: evaluation_collection_runs/i.test(e instanceof Error ? e.message : String(e))) {
      return null;
    }
    try {
      const fallback = await db
        .prepare(
          `SELECT MAX(collected_at) AS maxCollected FROM evaluation_updates
           WHERE platform_slug = ? AND status = 'published'`,
        )
        .bind(brand)
        .first<{ maxCollected: string | null }>();
      return fallback?.maxCollected ?? null;
    } catch {
      return null;
    }
  }
}

const isModule = (v: string | null): v is "betting" | "cex" | "dex" =>
  v === "betting" || v === "cex" || v === "dex";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const brand = (sp.get("brand") ?? "").trim();
  if (!brand) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "brand 必填" } },
      { status: 400 },
    );
  }
  const moduleRaw = sp.get("module");
  if (moduleRaw !== null && !isModule(moduleRaw)) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "module 须为 betting / cex / dex" } },
      { status: 400 },
    );
  }
  const moduleId = moduleRaw ?? undefined;
  const since = parseSince(sp.get("since"));
  // ?locale=：非中文时推送的动态同样按品牌域 account_handle 译文覆盖
  // handle；不传 / zh-CN 时行为不变。
  const locale = sp.get("locale") || undefined;

  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }

  const pollMs = envNum("UPDATES_STREAM_POLL_MS", POLL_MS_DEFAULT);
  const ttlMs = envNum("UPDATES_STREAM_TTL_MS", STREAM_TTL_MS_DEFAULT);
  const heartbeatMs = envNum("UPDATES_STREAM_HEARTBEAT_MS", HEARTBEAT_MS_DEFAULT);
  const maxPerIp = envNum("UPDATES_STREAM_MAX_PER_IP", MAX_PER_IP_DEFAULT);
  const globalMax = envNum("UPDATES_STREAM_GLOBAL_MAX", GLOBAL_MAX_DEFAULT);

  const ip = clientIp(req);
  const perIp = liveByIp.get(ip) ?? new Set<symbol>();
  if (perIp.size >= maxPerIp || liveTotal >= globalMax) {
    return NextResponse.json(
      { ok: false, error: { code: "RATE_LIMITED", message: "实时连接数已满，请稍后重试或使用轮询。" } },
      { status: 429 },
    );
  }
  const token = Symbol("updates-stream");
  perIp.add(token);
  liveByIp.set(ip, perIp);
  liveTotal += 1;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      let closed = false;
      let initialized = false;
      let lastMaxId = 0;
      let lastCount = 0;
      let pollInFlight = false;
      // 已推给客户端的 id 集：回放/轮询/差分三路都以它去重，防重复推送。
      const seenIds = new Set<number>();
      // 定时器句柄：heartbeat 在 D1 初始化前即启动（首字节加速，见下），
      // 其余在初始化后启动；cleanup 用 clearInterval(undefined) 安全。
      // 用对象收纳句柄（不用 let 逐个声明）：let 无初始值 + 后续单次赋值
      // 会被 prefer-const 误报。
      const timers: {
        poll?: ReturnType<typeof setInterval>;
        heartbeat?: ReturnType<typeof setInterval>;
        ttl?: ReturnType<typeof setTimeout>;
      } = {};

      const send = (event: string, payload: unknown): void => {
        if (closed) return;
        try {
          controller.enqueue(
            enc.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`),
          );
        } catch {
          // 客户端已断开：下一次 poll / abort 会收尾。
        }
      };

      const cleanup = (): void => {
        if (closed) return;
        closed = true;
        clearInterval(timers.poll);
        clearInterval(timers.heartbeat);
        clearTimeout(timers.ttl);
        const set = liveByIp.get(ip);
        if (set) {
          set.delete(token);
          if (set.size === 0) liveByIp.delete(ip);
        }
        liveTotal = Math.max(0, liveTotal - 1);
        try {
          controller.close();
        } catch {
          // 已关闭，无需处理。
        }
      };

      /** 轻量水位：MAX(id) / MAX(published_at) / COUNT（设计文档 §3.4 原句）。 */
      const snapshot = async (): Promise<{
        maxId: number;
        count: number;
      } | null> => {
        try {
          const row = await db
            .prepare(
              `SELECT MAX(id) AS maxId, COUNT(*) AS count FROM evaluation_updates
               WHERE platform_slug = ? AND status = 'published'`,
            )
            .bind(brand)
            .first<{ maxId: number | null; count: number }>();
          return { maxId: row?.maxId ?? 0, count: row?.count ?? 0 };
        } catch (e) {
          // 缺表（迁移 066 未应用）时静默当作无数据，不炸掉整条流。
          if (isUpdatesUnavailableError(e)) return { maxId: 0, count: 0 };
          return null;
        }
      };

      const pushUpdate = async (items: UpdateItem[]): Promise<void> => {
        if (items.length === 0 || closed) return;
        const lastCollectedAt = await getLastCollectedAt(db, brand);
        send("update", { items, lastCollectedAt });
      };

      const poll = async (): Promise<void> => {
        if (closed || pollInFlight) return;
        pollInFlight = true;
        try {
          const snap = await snapshot();
          if (!snap) return;
          if (!initialized) {
            initialized = true;
            lastMaxId = snap.maxId;
            lastCount = snap.count;
            return;
          }
          if (snap.maxId > lastMaxId) {
            // 主路径：有新 id → 取新行推送。
            const rows = await fetchNewerThanId(db, brand, moduleId, lastMaxId, locale);
            lastMaxId = snap.maxId;
            lastCount = snap.count;
            const fresh = rows.filter((r) => !seenIds.has(r.id));
            for (const r of fresh) seenIds.add(r.id);
            await pushUpdate(fresh);
          } else if (snap.count !== lastCount) {
            // 补路径：draft → published 不产生新 id，只变 COUNT；对前 5 条做 id 差分。
            lastCount = snap.count;
            const top = await fetchTop(db, brand, moduleId, LIVE_LIMIT, locale);
            const fresh = top.filter((r) => !seenIds.has(r.id));
            for (const r of fresh) seenIds.add(r.id);
            await pushUpdate(fresh);
          }
        } catch {
          // 单次轮询失败不炸流，下个 tick 再试。
        } finally {
          pollInFlight = false;
        }
      };

      // TTFB 加速（E3 潜伏缺陷）：start() 开头先发一次 heartbeat，并立即
      // 启动心跳定时器，再做重放/D1 初始化。修前首字节是 25 秒后的
      // heartbeat（D1 慢时 28–31 秒），静默窗口内中间环节掐连接即触发
      // onerror → “已暂停”；修后首字节 < 1 秒，心跳间隔恒 25 秒。
      // 客户端已有 heartbeat 处理，无需改动。
      send("heartbeat", { ts: new Date().toISOString() });
      timers.heartbeat = setInterval(() => {
        send("heartbeat", { ts: new Date().toISOString() });
      }, heartbeatMs);
      req.signal.addEventListener("abort", cleanup, { once: true });

      // 重连回放：since 之后的新行先推一次，再进入轮询（重连不丢不重）。
      try {
        if (since) {
          const replayed = await fetchNewerThanCursor(db, brand, moduleId, since, locale);
          const fresh = replayed.filter((r) => !seenIds.has(r.id));
          for (const r of fresh) seenIds.add(r.id);
          await pushUpdate(fresh);
        }
        // 连接初识 seen 集：客户端 SSR 已有的前 5 条，轮询差分不再重复推。
        const top = await fetchTop(db, brand, moduleId, LIVE_LIMIT, locale);
        for (const r of top) seenIds.add(r.id);
        const snap = await snapshot();
        if (snap) {
          initialized = true;
          lastMaxId = snap.maxId;
          lastCount = snap.count;
        }
      } catch {
        // 回放/初识失败不阻塞建流，轮询会接手。
      }

      timers.poll = setInterval(() => {
        void poll();
      }, pollMs);
      timers.ttl = setTimeout(() => {
        send("done", { reason: "timeout" });
        cleanup();
      }, ttlMs);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-store",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
