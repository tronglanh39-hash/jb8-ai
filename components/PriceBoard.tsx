"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { priceSourceLabel } from "@/lib/chains/price";
import { formatStaleNote } from "@/lib/market-stale";
import MarketCoinCard from "@/components/market/MarketCoinCard";
import type { VolumeScope } from "@/lib/chains/price";

// 实时价格板（A 组，V3.7 §3.4 / V3.8 §6）：
//  - 默认 BTC、ETH、SOL、TRX、BNB、TON 六个卡片（价格、24h 涨跌、迷你走势线、24h 量）；
//  - 按后台市场配置间隔刷新 /api/market（默认 30 秒）；刷新失败保留上次价格并标注来源与更新时间；
//  - 数字滚动过渡 + 涨绿闪 / 跌红闪（纯 CSS，见 globals.css .price-flash-*）；
//  - 右上角“展开查看更多币种”（前 20，可搜索、按涨跌/市值排序）；
//  - 无报价的币种显示“暂无报价”，绝不编造价格；尊重 prefers-reduced-motion。
// B 组 2026-11-25：
//  - 成交量无数据时隐藏该字段（旧代码显示“—”，线上 6 币全是“—”）；
//  - 接受服务端首屏快照 initialData（首页 Server Component 直出真实行情），
//    首屏不再空白等客户端 fetch；无快照时仍走客户端加载 + 结构化骨架屏；
//  - 骨架屏按真实卡片结构排布（币种行/价格行/成交量+走势线行），不再是空白灰块。
// 2026-12-02 行情统一：卡片与数字格式改走共用组件
// components/market/MarketCoinCard（与浏览器 MarketGrid 同款，两处都带
// 币图标、同格式）；取数仍走 /api/market（与浏览器页同一快照函数，
// 见 lib/market.ts）。本文件的搜索/排序/收起/轮询/闪烁逻辑一律不动。
// 2026-12-04 “View more coins” 死控件修复（gap-scan 14:22 生产实测）：
// 点击展开前先拉 /api/market?all=1，只有拿到比收起态更多的币种才翻
// 文案为 “Show less”；取数失败（上游 1102/超时）或展开清单不比收起
// 多时保持收起、按钮不翻文案，失败走既有 failed 标注 + 重试，展开
// 清单无新增时显示 noMore 提示——点了没反应的死控件不再出现。

type Dict = Record<string, unknown>;

function t(dict: Dict | undefined, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  change24h: number | null;
  volume24h: number | null;
  /** 24h 成交额口径（2026-12-04 A2）：/api/market 透传，旧快照无此字段时为 undefined，卡片不标注。 */
  volumeScope?: VolumeScope | null;
  sparkline: number[];
}

interface MarketResponse {
  ok: boolean;
  /** 旧价复用标记（2026-12-05 stale 提示接线）：/api/market 原样透传快照 stale 字段；旧快照无此字段时为 undefined，按 false 处理。 */
  data?: { items: MarketCoin[]; source: string; updatedAt: string; stale?: boolean };
}

/** 服务端首屏快照（首页 Server Component 直出的真实行情，非假数据）。 */
export interface MarketInitialData {
  items: MarketCoin[];
  source: string;
  updatedAt: string;
  /** 旧价复用标记：首屏快照即为 stale 回退时为 true（见 lib/market.ts）。 */
  stale?: boolean;
}

/** 默认刷新间隔（毫秒）；后台未配市场刷新间隔时用它（G3 默认 30 秒）。 */
const DEFAULT_REFRESH_MS = 30_000;

/**
 * 展开判定（纯函数，可单测）：load 返回的币种数与收起态币种数比较——
 * 取数失败（-1）时保持收起（failed 标注由 load 设置）；拿到更多币种才
 * 展开；展开清单不比收起多时保持收起并提示“无更多币种”。
 */
export function resolveExpandResult(
  loadedCount: number,
  baseCount: number,
): "expand" | "stay-collapsed" | "no-more" {
  if (loadedCount < 0) return "stay-collapsed";
  if (loadedCount > baseCount) return "expand";
  return "no-more";
}

/** 结构化骨架屏：按真实卡片排布，加载中也不留空白灰块。 */
export function PriceBoardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading prices…"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} aria-hidden="true" className="card flex min-w-0 animate-pulse flex-col gap-1 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-12 rounded bg-white/[0.08]" />
            <div className="h-3 w-10 rounded bg-white/[0.08]" />
          </div>
          <div className="mt-1 h-6 w-24 rounded bg-white/[0.08]" />
          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            <div className="h-3 w-16 rounded bg-white/[0.08]" />
            <div className="h-7 w-24 rounded bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PriceBoard({ dict, initialData, locale = "en", refreshMs = DEFAULT_REFRESH_MS }: { dict?: Dict; initialData?: MarketInitialData; locale?: string; /** 刷新间隔（毫秒，后台市场配置 market_refresh_seconds，默认 30 秒）。 */ refreshMs?: number }) {
  const [coins, setCoins] = useState<MarketCoin[]>(initialData?.items ?? []);
  const [expanded, setExpanded] = useState(false);
  // 展开中的点击保护：取数未完成前按钮禁用，避免重复拉取。
  const [expanding, setExpanding] = useState(false);
  // 收起态币种数（展开判定的比较基准；首屏快照有值时直接取，无快照时由
  // 首次 load(false) 回填）。展开清单只有比它多才算真展开。
  const [baseCount, setBaseCount] = useState(initialData?.items.length ?? 0);
  // 展开清单不比收起多时显示的提示（取数失败时不显示，失败走 failed 标注）。
  const [noMore, setNoMore] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"default" | "gainers" | "losers">("default");
  const [source, setSource] = useState<string>(initialData?.source ?? "coingecko");
  const [updatedAt, setUpdatedAt] = useState<string>(initialData?.updatedAt ?? "");
  // 旧价复用标记（2026-12-05 stale 提示接线）：首屏快照与每次轮询均同步；
  // stale 时在标题下显示“行情延迟 · 数据截至 HH:MM”，stale:false 时不显示。
  const [stale, setStale] = useState(initialData?.stale ?? false);
  const [failed, setFailed] = useState(false);
  // 水合门控（React #418 修复，2026-12-05）：时间文本（Updated 行 +
  // stale 提示）用 toLocaleTimeString 格式化，服务端 UTC 与浏览器本地
  // 时区渲染结果不同，首帧直接渲染必水合失败。mounted 前两端都输出
  // 同一份空，rAF 后才渲染本地时间（HeroVisual 同款模式；rAF 触发避
  // 免 effect 内同步 setState  lint 规则）。
  const [mounted, setMounted] = useState(false);
  // 有服务端快照时首屏直接展示真实行情，不经过 loading；无快照时显示骨架屏。
  const [loading, setLoading] = useState(!initialData);
  const prevPrices = useRef<Map<string, number>>(new Map());
  const [flash, setFlash] = useState<Record<string, "up" | "down">>({});
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const noQuote = t(dict, "market.noQuote", "No quote");

  // 返回本次拿到的币种数；失败返回 -1（coins 不动，仅标注失败）。
  // 收起态拉取（all=false）时同步刷新比较基准 baseCount。
  const load = useCallback(async (all: boolean): Promise<number> => {
    try {
      // P0-4：10 秒总超时；失败时 setFailed(true) + setLoading(false)，
      // 首屏失败走空状态 + 重试，轮询失败保留旧价 + 失败标注。
      const res = await fetch(`/api/market${all ? "?all=1" : ""}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const payload = (await res.json()) as MarketResponse;
      if (!payload.ok || !payload.data) throw new Error("bad market response");
      const items = payload.data.items;
      // 与上次价格比较：涨绿闪 / 跌红闪（只对价格实际变化的币种闪一次）。
      const nextFlash: Record<string, "up" | "down"> = {};
      for (const coin of items) {
        const prev = prevPrices.current.get(coin.id);
        if (coin.price !== null && prev !== undefined && coin.price !== prev) {
          nextFlash[coin.id] = coin.price > prev ? "up" : "down";
        }
        if (coin.price !== null) prevPrices.current.set(coin.id, coin.price);
      }
      if (Object.keys(nextFlash).length > 0) {
        setFlash(nextFlash);
        window.setTimeout(() => setFlash({}), 1200);
      }
      setCoins(items);
      if (!all) setBaseCount(items.length);
      setSource(payload.data.source);
      setUpdatedAt(payload.data.updatedAt);
      setStale(payload.data.stale ?? false);
      setFailed(false);
      setNoMore(false);
      return items.length;
    } catch {
      // 刷新失败保留上次价格（coins 不动），仅标注失败；首屏失败则显示空状态。
      setFailed(true);
      return -1;
    } finally {
      setLoading(false);
    }
  }, []);

  const retry = useCallback(() => {
    setFailed(false);
    setLoading(true);
    void load(expanded);
  }, [expanded, load]);

  // 展开/收起切换（2026-12-04 死控件修复）：收起是本地动作直接执行；
  // 展开先取数，按 resolveExpandResult 判定——只有真拿到更多币种才
  // setExpanded(true) 翻文案；失败或无新增时保持收起，按钮不翻文案。
  const handleToggle = useCallback(async () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (expanding || loading) return;
    setExpanding(true);
    try {
      const n = await load(true);
      const result = resolveExpandResult(n, baseCount);
      if (result === "expand") {
        setExpanded(true);
      } else if (result === "no-more") {
        setNoMore(true);
      }
      // stay-collapsed：取数失败，failed 标注已由 load 设置，不另提示。
    } finally {
      setExpanding(false);
    }
  }, [expanded, expanding, loading, load, baseCount]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 挂载时必须拉取一次行情；load() 内的 setState 都在 await fetch 之后，不会同步级联渲染。
    void load(expanded);
    timerRef.current = setInterval(() => void load(expanded), refreshMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [expanded, load, refreshMs]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = coins;
    if (q) {
      list = list.filter(
        (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
      );
    }
    if (sort === "gainers") {
      list = [...list].sort((a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity));
    } else if (sort === "losers") {
      list = [...list].sort((a, b) => (a.change24h ?? Infinity) - (b.change24h ?? Infinity));
    }
    return list;
  }, [coins, query, sort]);

  // 旧价提示文案（2026-12-05 stale 提示接线）：stale 时为“行情延迟 ·
  // 数据截至 HH:MM”，其余情况为 null 不渲染；模板走词典 market.stale。
  // #418 修复：mounted 前不调用 formatStaleNote（其 toLocaleTimeString
  // 两端时区不同），首帧两端同为 null。
  const staleNote = mounted
    ? formatStaleNote(
        stale,
        t(dict, "market.stale", "Delayed quotes · data as of {time}"),
        updatedAt,
        locale,
      )
    : null;

  return (
    <section aria-label={t(dict, "home.prices", "Live Prices")} className="w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold text-slate-100">
          {t(dict, "home.prices", "Live Prices")}
          {t(dict, "home.prices", "Live Prices") !== "Live Prices" ? (
            <span className="ms-2 align-middle text-sm font-normal text-slate-400" lang="en">
              Live Prices
            </span>
          ) : null}
        </h2>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          {updatedAt && mounted ? (
            <span>
              {t(dict, "market.updatedAt", "Updated")} {new Date(updatedAt).toLocaleTimeString(locale)}
              {(() => {
                // 来源：mixed → 词典 market.sourceMixed（中文“混合来源”），单源 → 品牌名，
                // none → 隐藏整段；UI 不再原样输出 mixed。
                const label = priceSourceLabel(source, t(dict, "market.sourceMixed", "Multiple sources"));
                return label ? ` · ${t(dict, "market.source", "Source")}: ${label}` : "";
              })()}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void handleToggle()}
            aria-expanded={expanded}
            aria-busy={expanding || undefined}
            disabled={loading || expanding}
            className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-white/40 hover:bg-white/5 active:scale-[0.98] disabled:opacity-60"
          >
            {expanding
              ? t(dict, "market.expanding", "Loading…")
              : expanded
                ? t(dict, "market.collapse", "Show less")
                : t(dict, "market.expand", "View more coins")}
          </button>
        </div>
      </div>

      {staleNote ? (
        <p role="status" className="mb-3 text-xs text-amber-300/90">
          {staleNote}
        </p>
      ) : null}

      {loading ? (
        <PriceBoardSkeleton />
      ) : coins.length === 0 ? (
        // P0-4：无币种时不再拼 noQuote + 加载文案（加载文案与失败混用）；
        // 改为 noQuote + 失败提示 + 重试按钮。
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p className="text-sm text-slate-400">{noQuote}</p>
          {failed ? (
            <>
              <p role="status" className="mt-2 text-xs text-amber-300/90">
                {t(dict, "market.failed", "Refresh failed — showing last prices.")}
              </p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/40 hover:bg-white/5 active:scale-[0.98]"
              >
                {t(dict, "market.retry", "Retry")}
              </button>
            </>
          ) : null}
        </div>
      ) : (
        <>
          {expanded ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label htmlFor="jb8-market-search" className="sr-only">
                {t(dict, "market.searchPlaceholder", "Search coins…")}
              </label>
              <input
                id="jb8-market-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(dict, "market.searchPlaceholder", "Search coins…")}
                className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <label htmlFor="jb8-market-sort" className="sr-only">
                {t(dict, "market.sortLabel", "Sort")}
              </label>
              <select
                id="jb8-market-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as "default" | "gainers" | "losers")}
                className="shrink-0 rounded-full border border-white/15 bg-[#0e1730] px-3 py-2 text-sm text-slate-200"
              >
                <option value="default">{t(dict, "market.sortDefault", "Default (market cap)")}</option>
                <option value="gainers">{t(dict, "market.sortGainers", "Top gainers")}</option>
                <option value="losers">{t(dict, "market.sortLosers", "Top losers")}</option>
              </select>
            </div>
          ) : null}
          {visible.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm text-slate-400">{noQuote}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {visible.map((coin) => (
                <MarketCoinCard
                  key={coin.id}
                  coin={coin}
                  locale={locale}
                  noQuote={noQuote}
                  volumeLabel={t(dict, "market.volume24h", "24h volume")}
                  flash={flash[coin.id]}
                  interactive
                />
              ))}
            </div>
          )}
          {failed ? (
            <p role="status" className="mt-2 text-xs text-amber-300/90">
              {t(dict, "market.failed", "Refresh failed — showing last prices.")}
            </p>
          ) : null}
          {noMore && !expanded ? (
            <p role="status" className="mt-2 text-xs text-slate-400">
              {t(dict, "market.noMoreCoins", "No more coins available right now.")}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
