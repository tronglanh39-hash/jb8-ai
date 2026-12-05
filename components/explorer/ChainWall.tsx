/**
 * P2-C E-4：链选择器 + 链墙（Client Component）。
 *
 * 对标：Blockchair 48 链卡片墙（每卡币价 / 最新块 / 平均费，无数据写 N/A）、
 * Aptos 网络选择器置顶、Snowtrace 交易页首行标链 + URL `?chainId=`。
 *
 * 设计要点（见 docs/BATCH2_P2C_20261130.md）：
 * - 只做展示 + 交互，不取数：全部数据由挂载页（Server Component）经 props
 *   传入，取数用现有查询函数（listEnabledChains20 / getChainPrice /
 *   getLatestHeight20），本文件不调任何适配器、不 fetch。
 * - 只接真实数据：`number | null`——null 表示无报价 / 取数失败，渲染
 *   labels.noData（“暂无”），绝不显示 $0；真实零值（0）正常渲染为 $0.00 / 0。
 * - 已启用链恒成卡（2026-12-04 方案 A）：挂载页只传已启用的链，本组件
 *   不再按数据有无过滤；全空的链卡仍渲染，各行按既有规则显示“暂无”/
 *   “不支持”，绝不整卡消失（此前 chainHasRealData 会滤掉全空卡，致
 *   Explorer 偶发 21 链只渲 20 卡，如 Polygon 高度 + 报价双空时消失）。
 *   已停用的链由挂载页用 listEnabledChains20 过滤后才传入，本组件
 *   不接收也不渲染它们。
 * - URL 含链参数、可分享 / 回退：选链是普通 `<a href="?chain=…">` 链接
 *  （`/${locale}/explorer?chain=${id}`），浏览器前进 / 后退 / 复制链接均有效；
 *   搜索框只是本地过滤，不改 URL、不触发导航。
 * - 文案全部走 labels prop（挂载页从词典取，含 ru）；组件内无硬编码用户文案。
 * - 移动端 390px：单列、无横向溢出；搜索框与触摸目标 ≥44px、正文 ≥16px。
 * - 2026-12-02 链墙 → 区块链看板：每卡一张看板（OKLink 指标口径，不抄样式；
 *   紫色品牌、现有组件风格）；新增市值 / 流通量行（只显示真实值，无数据
 *   不渲染该行、不估算、不编数）；总交易数 / TPS / 24h 链上笔数无数据源，
 *   不设字段、不渲染；24h 成交额保持交易所成交额口径，不改标成链上交易量；
 *   与 ETH 共用 coingeckoId 的链（Arbitrum / Optimism / Base）流通量行
 *   不渲染（值与 ETH 完全相同，会误导），市值行照常渲染、显示“不支持”
 *   （2026-12-03 视觉修复打包 lane ⑧：此前市值行整行不渲染，L2 卡 5 行、
 *   其余卡 6 行；现统一行数，不编数）。卡片仍是 `?chain=` 链接，
 *   本地筛选语义与网格列数（1 / sm:2 / lg:3）一律不变。
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import CoinIcon from "./CoinIcon";
import { formatStaleNote } from "@/lib/market-stale";

/** 链墙一卡的真实数据。全部可空：null = 无数据 / 取数失败，不渲染数值。 */
export interface ChainWallItem {
  /** ChainId20（字符串形式，便于 RSC 序列化）。 */
  id: string;
  name: string;
  symbol: string;
  /** 链上数据源展示名（如 "TronGrid"），取自 CHAIN_METAS.source。 */
  source: string;
  /** 原生币美元价；null = 无报价或报价失败（渲染“暂无”，不显示 $0）。 */
  priceUsd: number | null;
  /** 原生币 24h 涨跌幅（%）；null = 源未提供。 */
  priceChange24h: number | null;
  /** 本次报价实际命中的源（如 "CoinGecko"）；null = 无报价。 */
  priceSource: string | null;
  /** 最新区块高度；null = 取数失败（渲染“暂无”）。 */
  latestBlock: number | null;
  /** 平均费（美元）；null = 暂无平均费数据源 / 取数失败。 */
  avgFeeUsd: number | null;
  /**
   * 平均费的真实展示串（如 "0.043 Gwei"），有则优先于 avgFeeUsd 展示；
   * null = 无。只接受上游返回的真实串，本组件不拼装、不估算。
   */
  avgFeeDisplay: string | null;
  /**
   * 24h 成交额（美元，2026-12-01 浏览器改版 OKLink 密度取舍）：有则展示，
   * null = 引擎可提供、只是本次未返回（渲染 noData“暂无”，属取数缺口）。
   */
  volume24h: number | null;
  /**
   * 市值（美元，2026-12-01 浏览器改版 OKLink 密度取舍；2026-12-02 看板化）：
   * 挂载页待接线 CoinGecko /coins/markets 的 market_cap（与流通量同接口，
   * 零新增调用）；未接线前恒为 null，本组件渲染 notSupported“不支持”，
   * 绝不编数。共用 id 的链见 marketCapShared（该行不渲染）。
   */
  marketCapUsd: number | null;
  /**
   * 流通量（原生币个数，2026-12-02 看板化新增）：挂载页待接线 CoinGecko
   * /coins/markets 的 circulating_supply；null / 未传 = 未接线 / 无数据，
   * 该行不渲染（不显示“不支持”，与 HomeModules 概览卡缺指标不渲染同口径）。
   * 可选字段：挂载页接线前不传也不报错（向后兼容）。
   */
  circulatingSupply?: number | null;
  /**
   * 市值 / 流通量是否与另一条链共享同一报价 id（2026-12-02 看板化新增）：
   * Arbitrum / Optimism / Base 与 ETH 共用 coingeckoId 'ethereum'，市值与
   * 流通量会与 ETH 完全相同；为避免误导，流通量行不渲染、市值行显示
   * notSupported“不支持”（2026-12-03 视觉修复打包 lane ⑧：市值行整行
   * 不渲染会使 L2 卡少一行，统一 6 行；绝不取 ETH 的值顶替、不编数）。
   * 币价 / 成交额 / 最新块行不受影响（币价相同是既有行为，照常显示）。
   * 挂载页按 `meta.coingeckoId === 'ethereum' && meta.id !== 'eth'` 传入；
   * 未传按 false 处理（向后兼容）。
   */
  marketCapShared?: boolean;
}

export interface ChainWallLabels {
  /** 区块标题，如 "Supported chains"。 */
  title: string;
  /** 搜索框的无障碍标签，如 "Search chains"。 */
  searchLabel: string;
  /** 搜索框 placeholder，如 "Search by chain name or symbol"。 */
  searchPlaceholder: string;
  /** 清除搜索按钮文案，如 "Clear"。 */
  clearSearch: string;
  /** 搜索无结果，如 "No chains match your search"。 */
  noMatch: string;
  /** 传入 chains 为空时，如 "No chains available"。 */
  noChains: string;
  /** “全部链”链接（清除 ?chain=），如 "All chains"。 */
  allChains: string;
  /** 当前选中链的标记，如 "Selected"。 */
  selected: string;
  /** 币价，如 "Price"。 */
  price: string;
  /** 最新块，如 "Latest block"。 */
  latestBlock: string;
  /** 平均费，如 "Average fee"。 */
  avgFee: string;
  /** 24h 成交额，如 "24h volume"（2026-12-01 浏览器改版新增行）。 */
  volume24h: string;
  /** 市值，如 "Market cap"（2026-12-01 浏览器改版新增行）。 */
  marketCap: string;
  /** 流通量，如 "Circulating supply"（2026-12-02 看板化新增行）。
   *  可选：挂载页未传时组件用英文默认值兜底（向后兼容；挂载页应经词典传入）。 */
  circulatingSupply?: string;
  /** 该字段无数据源，如 "Not supported"（市值 / Gas 行用，区别于取数缺口的 noData）。 */
  notSupported: string;
  /** 无数据 / 取数失败，如 "Not available"（对应词典 explorer.noData）。 */
  noData: string;
  /** 数据来源，如 "Data source"。 */
  dataSource: string;
  /** 报价来源，如 "Price source"。 */
  priceSource: string;
  /** 链卡片链接的无障碍说明，如 "View chain"。 */
  viewChain: string;
  /**
   * 旧价提示模板（2026-12-05 stale 提示接线），含 {time} 占位，如
   * "行情延迟 · 数据截至 {time}"；未传时用英文默认值兜底（向后兼容）。
   */
  stale?: string;
  /**
   * 高度旧值提示模板（2026-12-05 高度 stale 回退），含 {time} 占位，如
   * "高度延迟 · 数据截至 {time}"；未传时用英文默认值兜底（向后兼容）。
   */
  heightStale?: string;
}

export interface ChainWallProps {
  locale: string;
  /** 只传已启用的链（挂载页用 listEnabledChains20 过滤）；本组件不按数据过滤，全部渲染（无数据行显示暂无 / 不支持）。 */
  chains: ChainWallItem[];
  /** 当前 ?chain= 参数命中的链 id；无或不匹配时为 null。 */
  selectedChain: string | null;
  labels: ChainWallLabels;
  /** 浏览器页基础路径（不含 locale），默认 "/explorer"。 */
  basePath?: string;
  /** 旧价复用标记（2026-12-05 stale 提示接线）：为真时各卡币价是 5 分钟内的上次好快照，标题下提示“行情延迟”。 */
  stale?: boolean;
  /** 快照时间（stale 时为原快照时间），进提示文案的 {time}。 */
  updatedAt?: string;
  /** 高度 stale 回退标记（2026-12-05）：为真时任一链的最新块是 5 分钟内的上次好高度，标题下提示“高度延迟”。 */
  heightsStale?: boolean;
  /** 最旧合并高度值的取数时间（heightsStale 时为原取数时间），进提示文案的 {time}。 */
  heightsFetchedAt?: string;
}

/** 按链名 / 符号 / id 子串过滤（大小写不敏感，前后空白忽略）。 */
export function filterChains(items: ChainWallItem[], query: string): ChainWallItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) =>
    [item.name, item.symbol, item.id].some((field) => field.toLowerCase().includes(q)),
  );
}

/** 美元价：真实零值渲染 $0.00；null 由调用方先行处理为 noData，永不进此函数。 */
export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value !== 0 && Math.abs(value) < 1 ? 6 : 2,
  }).format(value);
}

/** 紧凑美元（成交额 / 市值行，如 $202.47B）；null 由调用方先行处理，永不进此函数。 */
function formatCompactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

/** 紧凑数量（流通量行，如 120.44M；币种符号由调用方另拼）。 */
function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatChange(change24h: number): string {
  const sign = change24h > 0 ? "+" : "";
  return `${sign}${change24h.toFixed(2)}%`;
}

export function ChainWall({ locale, chains, selectedChain, labels, basePath = "/explorer", stale = false, updatedAt, heightsStale = false, heightsFetchedAt }: ChainWallProps) {
  const [query, setQuery] = useState("");
  // 水合门控（React #418 latent 修复，2026-12-05）：两条 stale 提示文案
  // 经 formatStaleNote 渲染期调 toLocaleTimeString，服务端 UTC 与浏览器
  // 本地时区不一致；mounted 前两端同为 null，rAF 后才渲染本地时间
  // （HeroVisual 同款模式）。
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  // 2026-12-04 方案 A：已启用链恒成卡，不再按数据有无过滤；只做本地搜索过滤。
  const visible = useMemo(() => filterChains(chains, query), [chains, query]);
  const selected = chains.find((item) => item.id === selectedChain) ?? null;
  const homeHref = `/${locale}${basePath}`;
  // 旧价提示文案（2026-12-05 stale 提示接线）：stale 时为“行情延迟 ·
  // 数据截至 HH:MM”，其余情况为 null 不渲染；模板走 labels.stale（词典 market.stale）。
  const staleNote = mounted
    ? formatStaleNote(
        stale,
        labels.stale ?? "Delayed quotes · data as of {time}",
        updatedAt,
        locale,
      )
    : null;
  // 高度提示文案（2026-12-05 高度 stale 回退）：heightsStale 时为“高度延迟 ·
  // 数据截至 HH:MM”，与价格提示同位置、下一行；模板走 labels.heightStale（词典 explorer.heightStale）。
  const heightStaleNote = mounted
    ? formatStaleNote(
        heightsStale,
        labels.heightStale ?? "Delayed block heights · data as of {time}",
        heightsFetchedAt,
        locale,
      )
    : null;

  return (
    <section aria-label={labels.title} className="mt-6 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-100">{labels.title}</h2>
        {selected !== null && (
          <a
            href={homeHref}
            className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 py-2 text-base text-slate-200 transition hover:border-white/30 hover:bg-white/5"
          >
            {labels.allChains}
          </a>
        )}
      </div>
      {staleNote ? (
        <p role="status" className="mt-1 text-xs text-amber-300/90">
          {staleNote}
        </p>
      ) : null}
      {heightStaleNote ? (
        <p role="status" className="mt-1 text-xs text-amber-300/90">
          {heightStaleNote}
        </p>
      ) : null}

      <div className="relative mt-4 min-w-0">
        <label htmlFor="jb8-chainwall-search" className="sr-only">
          {labels.searchLabel}
        </label>
        <input
          id="jb8-chainwall-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={labels.searchPlaceholder}
          autoComplete="off"
          className="min-h-11 w-full min-w-0 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-base text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
        />
        {query !== "" && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={labels.clearSearch}
            className="absolute top-1/2 right-2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full text-base text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        )}
      </div>

      {chains.length === 0 ? (
        <p className="mt-4 text-base text-slate-400">{labels.noChains}</p>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-base text-slate-400">{labels.noMatch}</p>
      ) : (
        <ul className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => {
            const isSelected = item.id === selectedChain;
            const href = `/${locale}${basePath}?chain=${encodeURIComponent(item.id)}`;
            // 未传按默认值处理（向后兼容挂载页接线前的旧 props）。
            const sharedMarket = item.marketCapShared ?? false;
            const circulating = item.circulatingSupply ?? null;
            const circulatingLabel = labels.circulatingSupply ?? "Circulating supply";
            return (
              <li key={item.id} className="min-w-0">
                <a
                  href={href}
                  aria-label={`${labels.viewChain}: ${item.name} (${item.symbol})${isSelected ? ` — ${labels.selected}` : ""}`}
                  aria-current={isSelected ? "true" : undefined}
                  className={`card flex h-full flex-col transition hover:border-white/30 ${
                    isSelected ? "border-violet-400/60 bg-violet-500/10" : ""
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <CoinIcon symbol={item.symbol} size={28} />
                    <span className="min-w-0 flex-1 truncate text-lg font-semibold text-slate-100">
                      {item.name}{" "}
                      <span className="text-sm font-normal text-slate-400">({item.symbol})</span>
                    </span>
                    {isSelected && (
                      <span className="shrink-0 rounded-full bg-violet-500/20 px-2 py-0.5 text-xs font-medium text-violet-200">
                        {labels.selected}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 text-xs text-slate-400">
                    {labels.dataSource}: {item.source}
                  </span>
                  {/* 看板指标（OKLink 口径的行顺序；只显示真实值）：
                      币价（主指标）→ 报价来源 → 市值 → 流通量 → 24h 成交额
                      （交易所成交额口径，不改标成链上交易量）→ 最新块 → 平均费。
                      总交易数 / TPS / 24h 链上笔数无数据源，不设行、不估算。 */}
                  <dl className="mt-4 flex-1 space-y-2 border-t border-violet-400/25 pt-4 text-base">
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.price}</dt>
                      <dd className="min-w-0 text-right text-lg font-semibold break-words text-slate-100">
                        {item.priceUsd !== null ? (
                          <>
                            {formatUsd(item.priceUsd)}
                            {item.priceChange24h !== null && (
                              <span
                                className={`ml-2 text-sm font-medium ${item.priceChange24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                              >
                                {formatChange(item.priceChange24h)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-base font-medium text-slate-400">{labels.noData}</span>
                        )}
                      </dd>
                    </div>
                    {item.priceSource !== null && (
                      <div className="flex min-w-0 items-baseline justify-between gap-2">
                        <dt className="shrink-0 text-sm text-slate-400">{labels.priceSource}</dt>
                        <dd className="min-w-0 truncate text-sm text-slate-400">{item.priceSource}</dd>
                      </div>
                    )}
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.marketCap}</dt>
                      <dd className="min-w-0 text-right font-medium break-words text-slate-100">
                        {sharedMarket ? (
                          <span className="text-slate-400">{labels.notSupported}</span>
                        ) : item.marketCapUsd !== null ? (
                          formatCompactUsd(item.marketCapUsd)
                        ) : (
                          <span className="text-slate-400">{labels.notSupported}</span>
                        )}
                      </dd>
                    </div>
                    {!sharedMarket && circulating !== null && (
                      <div className="flex min-w-0 items-baseline justify-between gap-2">
                        <dt className="shrink-0 text-slate-400">{circulatingLabel}</dt>
                        <dd className="min-w-0 text-right font-medium break-words text-slate-100">
                          {formatCompactNumber(circulating)} {item.symbol}
                        </dd>
                      </div>
                    )}
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.volume24h}</dt>
                      <dd className="min-w-0 text-right font-medium break-words text-slate-100">
                        {item.volume24h !== null ? (
                          formatCompactUsd(item.volume24h)
                        ) : (
                          <span className="text-slate-400">{labels.noData}</span>
                        )}
                      </dd>
                    </div>
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.latestBlock}</dt>
                      <dd className="min-w-0 text-right font-mono break-words text-slate-100">
                        {item.latestBlock !== null ? `#${item.latestBlock.toLocaleString("en-US")}` : <span className="font-sans text-slate-400">{labels.noData}</span>}
                      </dd>
                    </div>
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.avgFee}</dt>
                      <dd className="min-w-0 text-right break-words text-slate-100">
                        {item.avgFeeDisplay !== null && item.avgFeeDisplay !== "" ? (
                          item.avgFeeDisplay
                        ) : item.avgFeeUsd !== null ? (
                          formatUsd(item.avgFeeUsd)
                        ) : (
                          <span className="text-slate-400">{labels.notSupported}</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
