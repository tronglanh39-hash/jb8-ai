"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { priceSourceLabel } from "@/lib/chains/price";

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
  sparkline: number[];
}

interface MarketResponse {
  ok: boolean;
  data?: { items: MarketCoin[]; source: string; updatedAt: string };
}

/** 服务端首屏快照（首页 Server Component 直出的真实行情，非假数据）。 */
export interface MarketInitialData {
  items: MarketCoin[];
  source: string;
  updatedAt: string;
}

/** 默认刷新间隔（毫秒）；后台未配市场刷新间隔时用它（G3 默认 30 秒）。 */
const DEFAULT_REFRESH_MS = 30_000;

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

function formatPrice(value: number, locale: string): string {
  const fmt = (min: number, max: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
  if (value >= 1000) return fmt(2, 2);
  if (value >= 1) return fmt(2, 4);
  return fmt(4, 6);
}

function formatVolume(value: number, locale: string): string {
  const num = (v: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  if (value >= 1e9) return `$${num(value / 1e9)}B`;
  if (value >= 1e6) return `$${num(value / 1e6)}M`;
  if (value >= 1e3) return `$${num(value / 1e3)}K`;
  return `$${num(value)}`;
}

function formatChange(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function Sparkline({ values, up }: { values: number[]; up: boolean | null }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 96;
  const h = 28;
  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / range) * (h - 6)).toFixed(1)}`)
    .join(" ");
  const color = up === null ? "#94a3b8" : up ? "#34d399" : "#f87171";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function PriceBoard({ dict, initialData, locale = "en", refreshMs = DEFAULT_REFRESH_MS }: { dict?: Dict; initialData?: MarketInitialData; locale?: string; /** 刷新间隔（毫秒，后台市场配置 market_refresh_seconds，默认 30 秒）。 */ refreshMs?: number }) {
  const [coins, setCoins] = useState<MarketCoin[]>(initialData?.items ?? []);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"default" | "gainers" | "losers">("default");
  const [source, setSource] = useState<string>(initialData?.source ?? "coingecko");
  const [updatedAt, setUpdatedAt] = useState<string>(initialData?.updatedAt ?? "");
  const [failed, setFailed] = useState(false);
  // 有服务端快照时首屏直接展示真实行情，不经过 loading；无快照时显示骨架屏。
  const [loading, setLoading] = useState(!initialData);
  const prevPrices = useRef<Map<string, number>>(new Map());
  const [flash, setFlash] = useState<Record<string, "up" | "down">>({});
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const noQuote = t(dict, "market.noQuote", "No quote");

  const load = useCallback(async (all: boolean) => {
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
      setSource(payload.data.source);
      setUpdatedAt(payload.data.updatedAt);
      setFailed(false);
    } catch {
      // 刷新失败保留上次价格（coins 不动），仅标注失败；首屏失败则显示空状态。
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const retry = useCallback(() => {
    setFailed(false);
    setLoading(true);
    void load(expanded);
  }, [expanded, load]);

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
          {updatedAt ? (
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
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-white/40 hover:bg-white/5 active:scale-[0.98]"
          >
            {expanded ? t(dict, "market.collapse", "Show less") : t(dict, "market.expand", "View more coins")}
          </button>
        </div>
      </div>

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
              {visible.map((coin) => {
                const up = coin.change24h === null ? null : coin.change24h >= 0;
                const flashDir = flash[coin.id];
                return (
                  <article
                    key={coin.id}
                    className={`card flex min-w-0 flex-col gap-1 p-4 transition hover:border-[#7cc4ff]/40 ${
                      flashDir === "up" ? "price-flash-up" : flashDir === "down" ? "price-flash-down" : ""
                    }`}
                  >
                    {/* 2026-11-30 修复轮 2（手机适配）：币种名改到第二行整行显示。
                        此前名字挤在第一行（代号 + 名字 + 涨跌幅），390px 两列
                        卡片内容宽仅约 141px，"Ethereum" 被截成 "Ether..."。
                        第一行只留代号 + 涨跌幅（一定放得下），名字独占第二行、
                        全卡宽可用，truncate 只作极长名的安全网；各卡片统一
                        多一行，价格行基线仍对齐。 */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {coin.symbol}
                      </span>
                      {coin.change24h !== null ? (
                        <span className={`shrink-0 text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
                          {formatChange(coin.change24h)}
                        </span>
                      ) : null}
                    </div>
                    <p className="min-w-0 truncate text-xs font-normal text-slate-400">{coin.name}</p>
                    <p className="min-w-0 truncate text-lg font-bold tabular-nums text-slate-100" dir="ltr">
                      {coin.price !== null ? `$${formatPrice(coin.price, locale)}` : noQuote}
                    </p>
                    <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
                      {/* 无成交量数据时隐藏该字段，不显示“—”（B 组 2026-11-25）。 */}
                      {coin.volume24h !== null ? (
                        <span className="min-w-0 text-xs leading-tight text-slate-400">
                          <span className="block text-[10px]">{t(dict, "market.volume24h", "24h volume")}</span>
                          <span className="block whitespace-nowrap tabular-nums">{formatVolume(coin.volume24h, locale)}</span>
                        </span>
                      ) : null}
                      <span className="ms-auto shrink-0">
                        <Sparkline values={coin.sparkline} up={up} />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {failed ? (
            <p role="status" className="mt-2 text-xs text-amber-300/90">
              {t(dict, "market.failed", "Refresh failed — showing last prices.")}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
