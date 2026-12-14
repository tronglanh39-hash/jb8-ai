/**
 * 资讯精选实时层（Featured News live feed）。
 * 复用平台动向实时架构（components/evaluation/PlatformUpdatesLive，
 * SSE / 轮询 / “刚刚”徽章 / 相对时间 / 实时状态），不另起一套。
 * 包在首页 OfficialSection 的实时流外层，只接管非置顶、非例外文章的
 * 列表；三篇 top-5 例外文章仍由服务端静态渲染，本组件不动。
 * 本组件不自成一节：无外层 mt-4 包裹、无独立子块 framing，状态行直接
 * 贴在直播网格上方，与上方静态网格同属 OfficialSection 同一节。
 *
 * 行为：
 * - 动态卡片整卡可点：kind === "update" 时整卡为外链 <a>，点开官方原文
 *   （item.sourceUrl，新标签页）；sourceUrl 为空时回退平台详情页。
 *   文章仍链 /articles/<slug>（站内 Link，仅标题可点）。
 * - EventSource 连 GET /api/home/featured/stream?locale=…&since=…
 *   （since 为客户端已有的最新条目游标 `date|key`，服务端先回放
 *   since 之后的新行再进入轮询，重连不丢不重；客户端另按 key 去重兜底）。
 * - 重连指数退避 1s → 2s → 5s → 30s 上限；EventSource 出错或 3 次重连
 *   失败 → 状态变“已暂停” → 启动 30 秒 setInterval 调公开读全量对比；
 *   SSE 恢复（onopen）后停轮询。降级是前端本地状态，不写库。
 * - 新内容按 date DESC 插到列表顶部；列表恒为 FEATURED_LIVE_LIMIT 条，
 *   新条目进入时末尾最旧一条移出（只不展示，不删数据）。
 * - 本次会话内经推送到达、且发布时间仍在“刚刚”阈值内（<60 秒，
 *   与卡片底部相对时间同一 publishedAt 口径，isJustNowPublished）
 *   的条目加“刚刚”徽章（updates.timeJustNow）+ 浅蓝边框
 *   （border-sky-300/70）；滞后入库的条目（如发布 18 分钟后才推送
 *   到达）不打徽章，避免与“18 分钟前”并存矛盾（2026-12-15 实测）。
 *   徽章保留至多 5 分钟或直到下一次整页刷新（取先到者），且年龄
 *   跨过 60 秒阈值即同帧消失（渲染守卫），不与“x 分钟前”并存。
 * - 列表内所有条目相对时间每 60 秒重算一次（单个 setInterval 触发重渲染，
 *   复用 formatUpdateTime；不要每秒重算、不要每条各开定时器）。
 * - 列表上方右侧显示连接状态（SSE 正常：绿点 + “实时更新中”；
 *   断开/降级轮询中：amber 点 + “已暂停”，文案由调用页传入词典键）。
 *   状态行直接贴在直播网格上方，不另起节式间距（与静态网格同一节）。
 * - 卡片样式与首页资讯精选一致（标题 / 摘要 / 配图 / 时间），配图
 *   为文章 featured_image 或动态 media_url，无图时不占位。
 *
 * 诚实口径：“10 秒内显示”指内容进入 D1 已发布态之后 10 秒内
 * 出现在已打开的页面上；发布本身（管理端发布、定时发布 cron）
 * 不在这 10 秒内。本流不设人工审核关卡：只读 published 行，
 * 发布即自动进入流；自动过滤见 lib/featured-feed.ts isFeaturedAd。
 *
 * 注意：EventSource 拿不到 HTTP 状态码，429 超限也只表现为 onerror；
 * 靠“3 次重连失败 → 轮询”兜底，不为区分 429 另做预检请求。
 */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FEATURED_LIVE_LIMIT,
  featuredCursorFor,
  featuredItemHref,
  mergeFeaturedItems,
  type FeaturedFeedItem,
} from "@/lib/featured-feed";
import {
  formatResearchDailyAsOf,
  formatUpdateTime,
  isJustNowPublished,
  type UpdatesLabels,
} from "../evaluation/updates-labels";

/** “刚刚”徽章保留时长：5 分钟。 */
export const FEATURED_JUST_NOW_MS = 5 * 60_000;
/** 相对时间重算间隔：60 秒（单个定时器）。 */
const TICK_MS = 60_000;
/** 降级轮询间隔：30 秒。 */
const POLL_MS = 30_000;
/** 重连退避：1s → 2s → 5s → 30s 上限。 */
const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 30_000];
/** 连续失败满此次数 → 进 30 秒轮询（SSE 仍按退避继续后台重连）。 */
export const FEATURED_MAX_FAILURES_BEFORE_POLL = 3;

type LiveStatus = "live" | "paused";

/** 重连退避：第 failures 次失败后的等待毫秒（failures 从 0 计）。 */
export function featuredNextReconnectDelayMs(failures: number): number {
  return RECONNECT_DELAYS_MS[Math.min(Math.max(failures, 0), RECONNECT_DELAYS_MS.length - 1)];
}

/** 是否该进降级轮询。 */
export function featuredShouldStartPolling(failures: number): boolean {
  return failures >= FEATURED_MAX_FAILURES_BEFORE_POLL;
}

/**
 * 本次推送新到达条目中可打“刚刚”徽章的 key：只认发布时间在
 * “刚刚”阈值内者（与相对时间同一 publishedAt 口径）；滞后入库
 * 条目（如 18 分钟前发布、刚推送到达）不打，避免徽章与卡片底部
 * “18 分钟前”自相矛盾。纯函数，供测试。
 */
export function featuredJustNowKeys(
  items: FeaturedFeedItem[],
  freshKeys: string[],
  nowMs: number = Date.now(),
): string[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  return freshKeys.filter((key) => {
    const item = byKey.get(key);
    return item !== undefined && isJustNowPublished(item.date, nowMs);
  });
}

export default function FeaturedLive({
  locale,
  labels,
  liveLabel,
  pausedLabel,
  featuredPrefix,
  categoryLabels,
  initialItems,
  channel,
}: {
  locale: string;
  /** updates.* 词典（相对时间 + 查看全部），与 formatUpdateTime 同源。 */
  labels: UpdatesLabels;
  /** home.featuredLive（实时更新中）。 */
  liveLabel: string;
  /** home.featuredPaused（已暂停）。 */
  pausedLabel: string;
  /** home.featuredPrefix（JB8.ai 专题）。 */
  featuredPrefix: string;
  /** 文章分类中文名（服务端用 articleCategoryLabel 组装）。 */
  categoryLabels: Record<string, string>;
  /** 实时流首屏（SSR 直出，最多 FEATURED_LIVE_LIMIT 条）。 */
  initialItems: FeaturedFeedItem[];
  /** 资讯频道 slug（可选）：给定时 SSE 与轮询只取该频道；不传时行为与原来一致。 */
  channel?: string;
}) {
  const [items, setItems] = useState<FeaturedFeedItem[]>(() =>
    initialItems.slice(0, FEATURED_LIVE_LIMIT),
  );
  /** “刚刚”徽章：key → 过期时间戳（ms）。 */
  const [justNow, setJustNow] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<LiveStatus>("live");
  // 60 秒 tick：只触发重渲染（每次渲染用 Date.now() 重算相对时间）
  // 并清掉过期的“刚刚”徽章；tick 本身不读值。
  const [, setTick] = useState(0);
  // 水合门控（React #418 次要项修复，2026-12-05）：相对时间文案渲染期
  // 默认 nowMs = Date.now()，服务端渲染时刻与客户端水合时刻相差数百
  // 毫秒至数秒，恰跨 60 秒 / 60 分钟 / 24 小时 / 7 天阈值时两端文案
  // 不同。mounted 前不渲染相对时间（两端同为空），rAF 后再渲染
  // （HeroVisual 同款模式；60 秒 tick 照常重算）。
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const itemsRef = useRef(items);
  const esRef = useRef<EventSource | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failuresRef = useRef(0);
  const mountedRef = useRef(true);
  // connect 自引用（done/onerror 里重连）走 ref，避免回调里在声明前访问它。
  const connectRef = useRef<() => void>(() => {});

  // items 最新值供 EventSource 回调（since 游标）读；不在渲染期写 ref。
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const applyIncoming = useCallback((incoming: FeaturedFeedItem[]) => {
    if (incoming.length === 0) return;
    const now = Date.now();
    setItems((prev) => {
      const { items: next, freshKeys } = mergeFeaturedItems(prev, incoming);
      // 只给发布时间在“刚刚”阈值内的新条目打徽章（publishedAt 口径，
      // 与相对时间一致）；滞后入库条目不打，防“18 分钟前”+“刚刚”并存。
      const badgeKeys = featuredJustNowKeys(next, freshKeys, now);
      if (badgeKeys.length > 0) {
        const expires: Record<string, number> = {};
        for (const key of badgeKeys) expires[key] = now + FEATURED_JUST_NOW_MS;
        setJustNow((prevJustNow) => ({ ...prevJustNow, ...expires }));
      }
      return next;
    });
  }, []);

  const fetchPollPage = useCallback(async () => {
    try {
      const q = new URLSearchParams({ locale, limit: String(FEATURED_LIVE_LIMIT) });
      if (channel) q.set("channel", channel);
      const res = await fetch(`/api/home/featured?${q.toString()}`);
      const body = (await res.json()) as {
        ok: boolean;
        data?: { items: FeaturedFeedItem[] };
      };
      if (!res.ok || !body.ok || !body.data) return;
      applyIncoming(body.data.items);
    } catch {
      // 轮询失败不清空列表，下个 30 秒周期再试。
    }
  }, [locale, channel, applyIncoming]);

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
    const q = new URLSearchParams({ locale });
    if (channel) q.set("channel", channel);
    const since = featuredCursorFor(itemsRef.current);
    if (since) q.set("since", since);
    const es = new EventSource(`/api/home/featured/stream?${q.toString()}`);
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
          items?: FeaturedFeedItem[];
        };
        applyIncoming(Array.isArray(data.items) ? data.items : []);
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
      if (featuredShouldStartPolling(failuresRef.current)) startPolling();
      // 轮询接管后仍按退避继续后台重连 SSE；恢复后 onopen 停轮询。
      reconnectTimerRef.current = setTimeout(
        () => connectRef.current(),
        featuredNextReconnectDelayMs(failuresRef.current - 1),
      );
    };
  }, [locale, channel, applyIncoming, startPolling, stopPolling]);

  // connect 自引用走 ref：每次重建后同步最新闭包。
  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  // SSE 生命周期 + 60 秒 tick（相对时间重算 + “刚刚”过期清理）。
  useEffect(() => {
    mountedRef.current = true;
    connect();
    const tickTimer = setInterval(() => {
      setTick((t) => t + 1);
      const now = Date.now();
      setJustNow((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [key, exp] of Object.entries(prev)) {
          if (exp > now) next[key] = exp;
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
    // connect 依赖 locale/channel：语言或频道切换才重建连接。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, channel]);

  // “刚刚”徽章：justNow state 有该 key 且发布时间仍在“刚刚”阈值内
  // （与相对时间同一 publishedAt 口径）；年龄跨过 60 秒后徽章与边框
  // 同帧消失，不与“x 分钟前”并存（state 过期项另由 60 秒 tick 清掉）。
  // justNow 只在客户端推送后写入，SSR 恒为空，无水合差异。
  const isJustNow = (item: FeaturedFeedItem): boolean =>
    justNow[item.key] !== undefined && isJustNowPublished(item.date);

  const cardEyebrow = useCallback(
    (item: FeaturedFeedItem): string | null => {
      if (item.kind === "update") return item.platformName ?? null;
      if (item.kind !== "article") return null;
      const label = categoryLabels[item.category];
      return label ? `${featuredPrefix} · ${label}` : featuredPrefix;
    },
    [categoryLabels, featuredPrefix],
  );

  if (items.length === 0) return null;

  return (
    <>
      <div className="mb-3 flex items-center justify-end">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${status === "live" ? "bg-emerald-400" : "bg-amber-400"}`}
          />
          {status === "live" ? liveLabel : pausedLabel}
        </span>
      </div>
      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((item) => {
          const fresh = isJustNow(item);
          const eyebrow = cardEyebrow(item);
          const href = featuredItemHref(item, locale);
          // 研报日报：徽章 + 覆盖日（发布日 − 1 天），说明标题/摘要里的
          // 24h 涨跌数字是昨日收盘口径，不是实时快讯。
          const dailyAsOf = item.isResearchDaily
            ? formatResearchDailyAsOf(item.date, locale, labels)
            : "";
          // 动态整卡外链官方原文（sourceUrl 为空时回退平台详情页）；
          // 文章/帖子保持站内链接、仅标题可点。
          const isExternalUpdate = item.kind === "update";
          const externalHref =
            item.sourceUrl && item.sourceUrl.trim() !== ""
              ? item.sourceUrl.trim()
              : href;
          const card = (
            <article
              className={`card${isExternalUpdate ? " group" : ""} transition hover:border-[#7cc4ff]/40 ${fresh ? "border-sky-300/70" : ""}`}
            >
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  className="mb-3 aspect-[16/9] w-full rounded-xl object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : null}
              {eyebrow || item.isResearchDaily ? (
                <p className="text-xs font-semibold text-violet-300">
                  {eyebrow}
                  {item.isResearchDaily ? (
                    <span className="ml-2 inline-flex items-center rounded-full border border-sky-400/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                      {labels.researchDaily}
                    </span>
                  ) : null}
                </p>
              ) : null}
              <h3
                className={`mt-1 text-lg font-semibold text-slate-100${isExternalUpdate ? " group-hover:text-[#7cc4ff]" : ""}`}
              >
                {isExternalUpdate ? (
                  item.title
                ) : (
                  <Link href={href} className="hover:text-[#7cc4ff]">
                    {item.title}
                  </Link>
                )}
              </h3>
              {item.summary ? (
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                  {item.summary}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-slate-400">
                {mounted ? formatUpdateTime(item.date, locale, labels) : ""}
                {dailyAsOf ? ` · ${dailyAsOf}` : null}
              </p>
            </article>
          );
          return (
            <div key={item.key} className="relative min-w-0">
              {fresh ? (
                <span className="absolute -top-2 left-3 z-10 inline-flex items-center rounded-full bg-sky-500/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {labels.timeJustNow}
                </span>
              ) : null}
              {isExternalUpdate ? (
                <a
                  href={externalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  {card}
                </a>
              ) : (
                card
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
