/**
 * 平台详情页右列实时层（Lane C；设计文档 §3.4、§4.4、§5.4）。
 * 包在 PlatformUpdatesSection 右列外层，接管右列列表的客户端行为；
 * 左列与静态结构不动。本组件不复用 BrandUpdatesFeed（它自带
 * <section mt-10> 与 brandTitle 标题，会与本区块列标题重复），
 * 而是与静态版同结构渲染（UpdateCard + 同款“查看全部”按钮）。
 *
 * 行为：
 * - EventSource 连 GET /api/evaluation/updates/stream?brand=…&module=…&since=…
 *   （since 为客户端已有的最新条目游标 `published_at|id`，服务端先回放
 *   since 之后的新行再进入轮询，重连不丢不重；客户端另按 id 去重兜底）。
 * - 重连指数退避 1s → 2s → 5s → 30s 上限；EventSource 出错或 3 次重连
 *   失败 → 状态变“已暂停” → 启动 30 秒 setInterval 调公开读全量对比；
 *   SSE 恢复（onopen）后停轮询。降级是前端本地状态，不写库。
 * - 新内容按 published_at DESC 插到列表顶部（已置顶 is_pinned 条目仍在
 *   最前，新条目排在置顶之后、时间流之首）；右列列表恒为 5 条，
 *   新条目进入时末尾最旧一条移出（只不展示，不删数据）。
 * - 本次会话内经推送到达、且发布时间仍在“刚刚”阈值内（<60 秒，
 *   与卡片相对时间同一 publishedAt 口径，isJustNowPublished）的条目
 *   加“刚刚”徽章（updates.timeJustNow）+ 浅蓝边框
 *   （border-sky-300/70）；滞后入库的条目（如发布 18 分钟后才推送
 *   到达）不打徽章，避免与“18 分钟前”并存矛盾（2026-12-15 首页
 *   同病实测后同法修）。徽章保留至多 5 分钟或直到下一次整页刷新
 *   （取先到者），且年龄跨过 60 秒阈值即同帧消失（渲染守卫），
 *   不与“x 分钟前”并存；过期项另由 60 秒 tick 清掉。
 * - 列表内所有条目相对时间每 60 秒重算一次（单个 setInterval 触发重渲染，
 *   复用 formatUpdateTime；不要每秒重算、不要每条各开定时器）。
 * - 右列标题行右侧显示连接状态（SSE 正常：绿点 + “实时更新中”；
 *   断开/降级轮询中：amber 点 + “已暂停”，文案用词典键，不硬编码中文）。
 * - 右列底部常驻“更新于 xx:xx”（updates.lastCollected，绝对时间
 *   MM-DD HH:mm）；lastRunStatus === "failed" 时仍显示上次成功时间并
 *   追加失败提示（updates.collectFailed），失败时保留上次内容、不清空
 *   列表、不显示错误大横幅；lastCollectedAt 为 null 时整行不渲染。
 * - 0 条时只显空态（标题 + 实时状态 + 空态文案），SSE/轮询照常跑，
 *   新推送一到即替换空态；不改任何连接逻辑（只呈现）。
 *
 * 诚实口径（设计文档 §3.4）：“10 秒内显示”指内容进入 D1 已发布态之后
 * 10 秒内出现在已打开的页面上；采集本身（agent 每日/每 30–60 分钟跑批
 * + 人工导入）不在这 10 秒内。
 *
 * 注意：EventSource 拿不到 HTTP 状态码，429 超限也只表现为 onerror；
 * 靠“3 次重连失败 → 轮询”兜底，不为区分 429 另做预检请求。
 */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UpdateItem } from "@/lib/evaluation-updates";
import UpdateCard from "./UpdateCard";
import { isJustNowPublished, type UpdatesLabels } from "./updates-labels";
import type { PlatformUpdatesLabels } from "./platform-updates-labels";

/** 右列一屏条数（与 BrandUpdatesFeed 的 BRAND_FEED_LIMIT = 5 一致）。 */
export const LIVE_FEED_LIMIT = 5;
/** “刚刚”徽章保留时长：5 分钟。 */
export const JUST_NOW_MS = 5 * 60_000;
/** 相对时间重算间隔：60 秒（单个定时器）。 */
const TICK_MS = 60_000;
/** 降级轮询间隔：30 秒。 */
const POLL_MS = 30_000;
/** 重连退避：1s → 2s → 5s → 30s 上限。 */
const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 30_000];
/** 连续失败满此次数 → 进 30 秒轮询（SSE 仍按退避继续后台重连）。 */
export const MAX_FAILURES_BEFORE_POLL = 3;

type LiveStatus = "live" | "paused";

/** 重连退避：第 failures 次失败后的等待毫秒（failures 从 0 计）。 */
export function nextReconnectDelayMs(failures: number): number {
  return RECONNECT_DELAYS_MS[Math.min(Math.max(failures, 0), RECONNECT_DELAYS_MS.length - 1)];
}

/** 是否该进降级轮询。 */
export function shouldStartPolling(failures: number): boolean {
  return failures >= MAX_FAILURES_BEFORE_POLL;
}

/** 客户端已有的最新条目游标（两段式 `published_at|id`，服务端兼容解析）。 */
export function liveCursorFor(items: UpdateItem[]): string {
  let newest: UpdateItem | null = null;
  for (const item of items) {
    if (
      !newest ||
      item.publishedAt > newest.publishedAt ||
      (item.publishedAt === newest.publishedAt && item.id > newest.id)
    ) {
      newest = item;
    }
  }
  return newest ? `${newest.publishedAt}|${newest.id}` : "";
}

/**
 * 合并新条目：按 id 去重；置顶在前、其余按 published_at DESC, id DESC；
 * 恒为 LIVE_FEED_LIMIT 条。返回合并后列表与本次新增的 id（标“刚刚”用）。
 * 纯函数，供测试。
 */
export function mergeLiveItems(
  prev: UpdateItem[],
  incoming: UpdateItem[],
  limit: number = LIVE_FEED_LIMIT,
): { items: UpdateItem[]; freshIds: number[] } {
  const seen = new Set(prev.map((i) => i.id));
  const freshIds: number[] = [];
  const merged = [...prev];
  for (const item of incoming) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    freshIds.push(item.id);
    merged.push(item);
  }
  const pinned = merged
    .filter((i) => i.isPinned)
    .sort((a, b) => (b.publishedAt === a.publishedAt ? b.id - a.id : b.publishedAt.localeCompare(a.publishedAt)));
  const rest = merged
    .filter((i) => !i.isPinned)
    .sort((a, b) => (b.publishedAt === a.publishedAt ? b.id - a.id : b.publishedAt.localeCompare(a.publishedAt)));
  return { items: [...pinned, ...rest].slice(0, limit), freshIds };
}

/**
 * 本次推送新到达条目中可打“刚刚”徽章的 id：只认发布时间在
 * “刚刚”阈值内者（与相对时间同一 publishedAt 口径，共享
 * updates-labels 的 isJustNowPublished）；滞后入库条目（如
 * 18 分钟前发布、刚推送到达）不打，避免徽章与卡片“18 分钟前”
 * 自相矛盾。纯函数，供测试。
 */
export function platformJustNowIds(
  items: UpdateItem[],
  freshIds: number[],
  nowMs: number = Date.now(),
): number[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return freshIds.filter((id) => {
    const item = byId.get(id);
    return item !== undefined && isJustNowPublished(item.publishedAt, nowMs);
  });
}

/** “更新于”绝对时间：MM-DD HH:mm（用户本地时区；非法值原样返回）。 */
export function formatLastCollected(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function PlatformUpdatesLive({
  brand,
  locale,
  labels,
  updatesLabels,
  initialItems,
  viewAllHref,
}: {
  brand: string;
  locale: string;
  /** updates.* 词典（相对时间 + 查看原文 + “刚刚”文案），与 UpdateCard 同源。 */
  labels: UpdatesLabels;
  /** platform.updates.* 词典组。 */
  updatesLabels: PlatformUpdatesLabels;
  /** 右列首屏（SSR 直出，最多 5 条）。 */
  initialItems: UpdateItem[];
  /** 右列“查看全部”跳 hub；无评测品牌时为 null。 */
  viewAllHref: string | null;
}) {
  const [items, setItems] = useState<UpdateItem[]>(() => initialItems.slice(0, LIVE_FEED_LIMIT));
  /** “刚刚”徽章：id → 过期时间戳（ms）。 */
  const [justNow, setJustNow] = useState<Record<number, number>>({});
  const [status, setStatus] = useState<LiveStatus>("live");
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [lastRunStatus, setLastRunStatus] = useState<"success" | "failed" | null>(null);
  // 60 秒 tick：只触发重渲染（UpdateCard 每次渲染用 Date.now() 重算相对时间）
  // 并清掉过期的“刚刚”徽章；tick 本身不读值。
  const [, setTick] = useState(0);

  const itemsRef = useRef(items);
  const esRef = useRef<EventSource | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failuresRef = useRef(0);
  const mountedRef = useRef(true);
  // connect 自引用（done/onerror 里重连）走 ref，避免回调里在声明前访问它。
  const connectRef = useRef<() => void>(() => {});

  // module 从“查看全部”链接取（/{locale}/evaluation?module=…&tab=updates&brand=…）；
  // 取不到时不传 module，只按 brand 过滤（brand 已唯一确定品牌）。
  const evalModule = useMemo(() => {
    if (!viewAllHref) return null;
    try {
      return new URL(viewAllHref, "http://localhost").searchParams.get("module");
    } catch {
      return null;
    }
  }, [viewAllHref]);

  // items 最新值供 EventSource 回调（since 游标）读；不在渲染期写 ref。
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const applyIncoming = useCallback((incoming: UpdateItem[], collectedAt?: string | null) => {
    if (incoming.length === 0 && collectedAt === undefined) return;
    const now = Date.now();
    setItems((prev) => {
      const { items: next, freshIds } = mergeLiveItems(prev, incoming);
      // 只给发布时间在“刚刚”阈值内的新条目打徽章（publishedAt 口径，
      // 与相对时间一致）；滞后入库条目不打，防“18 分钟前”+“刚刚”并存。
      const badgeIds = platformJustNowIds(next, freshIds, now);
      if (badgeIds.length > 0) {
        const expires: Record<number, number> = {};
        for (const id of badgeIds) expires[id] = now + JUST_NOW_MS;
        setJustNow((prevJustNow) => ({ ...prevJustNow, ...expires }));
      }
      return next;
    });
    if (collectedAt !== undefined) setLastCollectedAt(collectedAt);
  }, []);

  const fetchPollPage = useCallback(async () => {
    try {
      const q = new URLSearchParams({ brand, limit: String(LIVE_FEED_LIMIT) });
      q.set("locale", locale);
      const res = await fetch(`/api/evaluation/updates?${q.toString()}`);
      const body = (await res.json()) as {
        ok: boolean;
        data?: {
          items: UpdateItem[];
          lastCollectedAt?: string | null;
          lastRunStatus?: "success" | "failed" | null;
        };
      };
      if (!res.ok || !body.ok || !body.data) return;
      applyIncoming(body.data.items, body.data.lastCollectedAt ?? null);
      if (body.data.lastRunStatus !== undefined) setLastRunStatus(body.data.lastRunStatus);
    } catch {
      // 轮询失败不清空列表，下个 30 秒周期再试。
    }
  }, [brand, locale, applyIncoming]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current !== null) return;
    // 接管时立即拉一次全量对比，不等第一个 30 秒周期。
    void fetchPollPage();
    pollTimerRef.current = setInterval(() => {
      void fetchPollPage();
    }, POLL_MS);
  }, [fetchPollPage]);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;
    if (esRef.current) esRef.current.close();
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const q = new URLSearchParams({ brand });
    if (evalModule) q.set("module", evalModule);
    q.set("locale", locale);
    const since = liveCursorFor(itemsRef.current);
    if (since) q.set("since", since);
    const es = new EventSource(`/api/evaluation/updates/stream?${q.toString()}`);
    esRef.current = es;
    es.onopen = () => {
      failuresRef.current = 0;
      setStatus("live");
      stopPolling();
    };
    es.addEventListener("update", (e) => {
      failuresRef.current = 0;
      setStatus("live");
      stopPolling();
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          items?: UpdateItem[];
          lastCollectedAt?: string | null;
        };
        applyIncoming(Array.isArray(data.items) ? data.items : [], data.lastCollectedAt ?? null);
      } catch {
        // 单条坏事件不影响连接。
      }
    });
    es.addEventListener("heartbeat", () => {
      failuresRef.current = 0;
      setStatus("live");
    });
    es.addEventListener("done", () => {
      // 服务端 55 秒主动断开：立即重连（不计失败，不进轮询）。
      es.close();
      if (!mountedRef.current) return;
      reconnectTimerRef.current = setTimeout(() => connectRef.current(), 0);
    });
    es.onerror = () => {
      es.close();
      if (!mountedRef.current) return;
      failuresRef.current += 1;
      setStatus("paused");
      if (shouldStartPolling(failuresRef.current)) startPolling();
      // 轮询接管后仍按退避继续后台重连 SSE；恢复后 onopen 停轮询。
      reconnectTimerRef.current = setTimeout(
        () => connectRef.current(),
        nextReconnectDelayMs(failuresRef.current - 1),
      );
    };
  }, [brand, evalModule, locale, applyIncoming, startPolling, stopPolling]);

  // connect 自引用走 ref：每次重建后同步最新闭包。
  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  // 首屏采集状态：公开读附带的 lastCollectedAt / lastRunStatus（SSR 不带，
  // 客户端挂载后拉一次；只取状态字段，不替换 SSR 已有的列表）。
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const q = new URLSearchParams({ brand, limit: String(LIVE_FEED_LIMIT) });
        const res = await fetch(`/api/evaluation/updates?${q.toString()}`);
        const body = (await res.json()) as {
          ok: boolean;
          data?: { lastCollectedAt?: string | null; lastRunStatus?: "success" | "failed" | null };
        };
        if (!cancelled && res.ok && body.ok && body.data) {
          setLastCollectedAt(body.data.lastCollectedAt ?? null);
          setLastRunStatus(body.data.lastRunStatus ?? null);
        }
      } catch {
        // 状态拉不到不影响列表展示。
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brand]);

  // SSE 生命周期 + 60 秒 tick（相对时间重算 + “刚刚”过期清理）。
  useEffect(() => {
    mountedRef.current = true;
    connect();
    const tickTimer = setInterval(() => {
      setTick((t) => t + 1);
      const now = Date.now();
      setJustNow((prev) => {
        let changed = false;
        const next: Record<number, number> = {};
        for (const [id, exp] of Object.entries(prev)) {
          if (exp > now) next[Number(id)] = exp;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, TICK_MS);
    return () => {
      mountedRef.current = false;
      clearInterval(tickTimer);
      stopPolling();
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      if (esRef.current) esRef.current.close();
      esRef.current = null;
    };
    // connect 依赖 brand/evalModule：品牌切换才重建连接。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brand, evalModule]);

  // “刚刚”徽章：justNow state 有该 id 且发布时间仍在“刚刚”阈值内
  // （与相对时间同一 publishedAt 口径）；年龄跨过 60 秒后徽章与边框
  // 同帧消失，不与“x 分钟前”并存（state 过期项另由 60 秒 tick 清掉）。
  // justNow 只在客户端推送后写入，SSR 恒为空，无水合差异。
  const isJustNow = (item: UpdateItem): boolean =>
    justNow[item.id] !== undefined && isJustNowPublished(item.publishedAt);

  const lastCollectedText =
    lastCollectedAt !== null
      ? updatesLabels.lastCollected.replace("{time}", formatLastCollected(lastCollectedAt))
      : null;

  return (
    <div>
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-semibold text-slate-100">{updatesLabels.latestUpdates}</h3>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${status === "live" ? "bg-emerald-400" : "bg-amber-400"}`}
          />
          {status === "live" ? updatesLabels.live : updatesLabels.paused}
        </span>
      </div>
      {items.length === 0 ? (
        <div
          data-testid="platform-updates-empty"
          className="mt-4 rounded-2xl border border-white/10 px-4 py-6 text-center"
        >
          <p className="text-sm font-medium text-slate-200">{updatesLabels.empty}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{updatesLabels.emptyHint}</p>
        </div>
      ) : null}
      <div className="mt-4 flex flex-col gap-4">
        {items.map((item) => {
          const fresh = isJustNow(item);
          return (
            <div key={item.id} className="relative min-w-0">
              {fresh ? (
                <span className="absolute -top-2 left-3 z-10 inline-flex items-center rounded-full bg-sky-500/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {labels.timeJustNow}
                </span>
              ) : null}
              <div className={fresh ? "[&>article]:border-sky-300/70" : undefined}>
                <UpdateCard key={item.id} item={item} locale={locale} labels={labels} compact />
              </div>
            </div>
          );
        })}
      </div>
      {viewAllHref ? (
        <div className="mt-4 flex justify-center">
          <Link
            href={viewAllHref}
            className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-200 hover:border-white/30"
          >
            {labels.viewAll}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
          </Link>
        </div>
      ) : null}
      {lastCollectedText !== null ? (
        <p className="mt-3 text-center text-xs text-slate-400">
          {lastCollectedText}
          {lastRunStatus === "failed" ? ` ${updatesLabels.collectFailed}` : ""}
        </p>
      ) : null}
    </div>
  );
}
