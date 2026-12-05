/**
 * GET /api/home/featured/stream — 资讯精选实时流推送（SSE 短连接，v1）。
 * 复用平台动向 SSE 推送架构（app/api/evaluation/updates/stream/route.ts，
 * §3.4 同款写法与限流思路），不另起一套：
 *   GET ?locale=<locale>&since=<游标 date|key>
 *   → 200 text/event-stream（force-dynamic，runtime = "nodejs"）。
 *   事件：update（data: {"items":[FeaturedFeedItem…], "lastPublishedAt":"…"}，
 *     有新已发布资讯时推）、heartbeat（每 25 秒一次）、done（服务端
 *     55 秒主动断开，data: {"reason":"timeout"}，客户端立即重连）。
 *
 * 服务端：连接建立后每 5 秒查一次 D1 水位 MAX（已发布文章 MAX(publish_at) +
 * 已发布官方平台动态 MAX(published_at)，走索引寻首条，约 1–3 行）；
 * COUNT 每 6 轮询（约 30 秒，见 COUNT_EVERY_POLLS）刷新一次；
 * 水位变化 → 取当前实时流与已推 key 集做差分再推送）。重连带 since 时先回放 since 之后的新行
 * 再进入轮询，重连不丢不重（客户端按 key 去重兜底）。
 * 另补一条：draft → published 的发布动作只改变 COUNT（不产生新 id）；
 * COUNT 变化而 MAX 不变时同样取当前流做 key 差分再推送，避免
 * “后台点了发布、页面却等不到推送”的漏推；COUNT 每 30 秒才刷新，
 * 故该类发布最迟 30 秒发现（新行仍 5 秒内，见下方诚实口径）。
 *
 * 限流：每 IP 同时最多 3 条 stream 连接 + 全局连接数软上限 100；
 * 超限返回 429 JSON，客户端直接进轮询模式（EventSource 拿不到状态码，
 * 靠“3 次重连失败 → 轮询”兜底，见 FeaturedLive）。
 *
 * 诚实口径：“10 秒内显示”指内容进入 D1 已发布态之后 10 秒内
 * 出现在已打开的页面上（新行靠 MAX 变化 5 秒内发现）；采集/发布本身（管理端发布、定时发布 cron）
 * 不在这 10 秒内。例外：draft→published 翻转与回填旧闻只变 COUNT，
 * 最迟 30 秒发现（2026-12-05 D1 读量压降的代价，见 COUNT_EVERY_POLLS）。
 * 本路由只对“已入库已发布”负责。
 * 本流不设人工审核关卡：只读 published 行，发布即自动进入流；
 * 自动过滤（去重 + 广告过滤）见 lib/featured-feed.ts isFeaturedAd。
 *
 * 计时与限流数字可用环境变量覆盖，仅供测试用（生产不设即默认值）：
 * FEATURED_STREAM_POLL_MS / FEATURED_STREAM_TTL_MS /
 * FEATURED_STREAM_HEARTBEAT_MS / FEATURED_STREAM_MAX_PER_IP /
 * FEATURED_STREAM_GLOBAL_MAX。
 */
import { NextResponse } from "next/server";
import { getDbOrNull } from "@/lib/evaluation";
import {
  FEATURED_LIVE_LIMIT,
  STATIC_FEATURED_ARTICLE_SLUGS,
  getLiveFeaturedItems,
  isNewerThanFeaturedCursor,
  parseFeaturedCursor,
  type FeaturedFeedItem,
} from "@/lib/featured-feed";
import { channelToUpdateModule, getPublicArticleCategorySlugs } from "@/lib/cms-categories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 服务端轮询 D1 的间隔：新已发布资讯最迟该间隔后被发现（默认 5 秒）。 */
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
export function resetFeaturedStreamLimitsForTests(): void {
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

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const locale = (sp.get("locale") ?? "zh-CN").trim() || "zh-CN";
  const since = parseFeaturedCursor(sp.get("since"));

  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }
  // channel：可选（资讯频道 slug；非法值 400）。不传时水位与推送行为与原来一致。
  const channel = (sp.get("channel") ?? "").trim();
  if (channel) {
    const allowed = await getPublicArticleCategorySlugs(db);
    if (!allowed.includes(channel)) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION", message: "channel 非法" } },
        { status: 400 },
      );
    }
  }
  const channelOpts = channel ? { channel } : {};
  const updateModule = channel ? channelToUpdateModule(channel) : undefined;

  const pollMs = envNum("FEATURED_STREAM_POLL_MS", POLL_MS_DEFAULT);
  const ttlMs = envNum("FEATURED_STREAM_TTL_MS", STREAM_TTL_MS_DEFAULT);
  const heartbeatMs = envNum("FEATURED_STREAM_HEARTBEAT_MS", HEARTBEAT_MS_DEFAULT);
  const maxPerIp = envNum("FEATURED_STREAM_MAX_PER_IP", MAX_PER_IP_DEFAULT);
  const globalMax = envNum("FEATURED_STREAM_GLOBAL_MAX", GLOBAL_MAX_DEFAULT);

  const ip = clientIp(req);
  const perIp = liveByIp.get(ip) ?? new Set<symbol>();
  if (perIp.size >= maxPerIp || liveTotal >= globalMax) {
    return NextResponse.json(
      { ok: false, error: { code: "RATE_LIMITED", message: "实时连接数已满，请稍后重试或使用轮询。" } },
      { status: 429 },
    );
  }
  const token = Symbol("featured-stream");
  perIp.add(token);
  liveByIp.set(ip, perIp);
  liveTotal += 1;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      let closed = false;
      let initialized = false;
      let lastMaxDate = "";
      let lastCount = 0;
      let pollInFlight = false;
      // 已推给客户端的 key 集：回放/轮询/差分三路都以它去重，防重复推送。
      const seenKeys = new Set<string>();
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

      /**
       * 轻量水位：已发布文章 MAX(publish_at)/COUNT + 官方帖
       * MAX(created_at)/COUNT（静态例外与置顶帖已排除在水位外）+
       * 已发布官方平台动态 MAX(published_at)/COUNT（全语种；动态按语种
       * 取译文、缺译文回退原文，见 lib/featured-feed.ts；
       * 动态水位查询自带 try/catch，缺表时当 0，不拖垮另两路）。
       * channel 给定时水位同口径过滤：文章按 category、动态按 module。
       * 2026-12-05 趣社区下架阶段 1：官方帖水位一路已下线
       *（community_posts 不再是实时流来源）。
       *
       * D1 读量压降（2026-12-05，D1 当日读量 90.9% 告警）：
       * COUNT(*) 每轮询扫全量已发布行（文章约 195 行 + 动态约 257 行，
       * 每连接每分钟约 4,600 行），是当日第二烧的查询。
       * 改为 MAX 每轮询（走 idx 寻首条，约 1–3 行）+ COUNT 每 6 轮询
       * 刷新一次（约 30 秒）：新行（MAX 变化）仍 5 秒内发现；
       * draft→published 翻转与回填旧闻（只变 COUNT）最迟 30 秒发现。
       * COUNT 刷新间隔由 COUNT_EVERY_POLLS 控制，可随时调回 1。
       */
      let pollCount = 0;
      let cachedCount: number | null = null;
      const COUNT_EVERY_POLLS = 6;
      const snapshot = async (): Promise<{
        maxDate: string;
        count: number;
      } | null> => {
        try {
          const placeholders = STATIC_FEATURED_ARTICLE_SLUGS.map(() => "?").join(",");
          pollCount += 1;
          const needCount = cachedCount === null || pollCount % COUNT_EVERY_POLLS === 0;
          const updatesWaterLevel = (async (): Promise<{
            maxDate: string;
            count: number | null;
          }> => {
            if (channel && !updateModule) {
              return { maxDate: "", count: needCount ? 0 : null };
            }
            try {
              const row = await db
                .prepare(
                  needCount
                    ? `SELECT MAX(published_at) AS maxDate, COUNT(*) AS count FROM evaluation_updates
                   WHERE status = 'published' AND kind = 'official'${updateModule ? " AND module = ?" : ""}`
                    : `SELECT MAX(published_at) AS maxDate FROM evaluation_updates
                   WHERE status = 'published' AND kind = 'official'${updateModule ? " AND module = ?" : ""}`,
                )
                .bind(...(updateModule ? [updateModule] : []))
                .first<{ maxDate: string | null; count?: number }>();
              return { maxDate: row?.maxDate ?? "", count: needCount ? (row?.count ?? 0) : null };
            } catch {
              return { maxDate: "", count: needCount ? 0 : null };
            }
          })();
          const [aRow, uRow] = await Promise.all([
            db
              .prepare(
                needCount
                  ? `SELECT MAX(publish_at) AS maxDate, COUNT(*) AS count FROM cms_articles
                 WHERE status = 'published' AND deleted_at IS NULL AND category != 'legal'
                 AND slug NOT IN (${placeholders})${channel ? " AND category = ?" : ""}`
                  : `SELECT MAX(publish_at) AS maxDate FROM cms_articles
                 WHERE status = 'published' AND deleted_at IS NULL AND category != 'legal'
                 AND slug NOT IN (${placeholders})${channel ? " AND category = ?" : ""}`,
              )
              .bind(...STATIC_FEATURED_ARTICLE_SLUGS, ...(channel ? [channel] : []))
              .first<{ maxDate: string | null; count?: number }>(),
            updatesWaterLevel,
          ]);
          const maxDate = [aRow?.maxDate ?? "", uRow.maxDate]
            .sort()
            .reverse()[0] ?? "";
          if (needCount) {
            cachedCount = (aRow?.count ?? 0) + (uRow.count ?? 0);
          }
          const count = cachedCount ?? 0;
          return { maxDate, count };
        } catch {
          // 缺表时静默当作无数据，不炸掉整条流。
          return { maxDate: "", count: 0 };
        }
      };

      const pushUpdate = async (items: FeaturedFeedItem[]): Promise<void> => {
        if (items.length === 0 || closed) return;
        const lastPublishedAt = items.length > 0 ? items[0].date : null;
        send("update", { items, lastPublishedAt });
      };

      const poll = async (): Promise<void> => {
        if (closed || pollInFlight) return;
        pollInFlight = true;
        try {
          const snap = await snapshot();
          if (!snap) return;
          if (!initialized) {
            initialized = true;
            lastMaxDate = snap.maxDate;
            lastCount = snap.count;
            return;
          }
          if (snap.maxDate > lastMaxDate || snap.count !== lastCount) {
            // 水位变化 → 取当前实时流，与已推 key 集做差分再推送。
            lastMaxDate = snap.maxDate;
            lastCount = snap.count;
            const current = await getLiveFeaturedItems(db, locale, FEATURED_LIVE_LIMIT, channelOpts);
            const fresh = current.filter((item) => !seenKeys.has(item.key));
            for (const item of fresh) seenKeys.add(item.key);
            await pushUpdate(fresh.slice(0, MAX_BATCH));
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
          const current = await getLiveFeaturedItems(db, locale, FEATURED_LIVE_LIMIT + MAX_BATCH, channelOpts);
          const fresh = current
            .filter((item) => isNewerThanFeaturedCursor(item, since))
            .filter((item) => !seenKeys.has(item.key));
          for (const item of fresh) seenKeys.add(item.key);
          await pushUpdate(fresh.slice(0, MAX_BATCH));
        }
        // 连接初识 seen 集：客户端 SSR 已有的条目，轮询差分不再重复推。
        const top = await getLiveFeaturedItems(db, locale, FEATURED_LIVE_LIMIT, channelOpts);
        for (const item of top) seenKeys.add(item.key);
        const snap = await snapshot();
        if (snap) {
          initialized = true;
          lastMaxDate = snap.maxDate;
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
