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
 * - 无数据的链卡不渲染：三项（币价 / 最新块 / 平均费）全为 null 的链不出现；
 *   未接通 / 已停用的链由挂载页用 listEnabledChains20 过滤后才传入，本组件
 *   不接收也不渲染它们。
 * - URL 含链参数、可分享 / 回退：选链是普通 `<a href="?chain=…">` 链接
 *  （`/${locale}/explorer?chain=${id}`），浏览器前进 / 后退 / 复制链接均有效；
 *   搜索框只是本地过滤，不改 URL、不触发导航。
 * - 文案全部走 labels prop（挂载页从词典取，含 ru）；组件内无硬编码用户文案。
 * - 移动端 390px：单列、无横向溢出；搜索框与触摸目标 ≥44px、正文 ≥16px。
 */
"use client";

import { useMemo, useState } from "react";
import CoinIcon from "./CoinIcon";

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
   * 市值（美元，2026-12-01 浏览器改版 OKLink 密度取舍）：现有报价引擎
   * 不提供市值，挂载页恒传 null，本组件渲染 notSupported“不支持”，绝不编数。
   */
  marketCapUsd: number | null;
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
}

export interface ChainWallProps {
  locale: string;
  /** 只传已启用的链（挂载页用 listEnabledChains20 过滤）；本组件再滤掉无数据卡。 */
  chains: ChainWallItem[];
  /** 当前 ?chain= 参数命中的链 id；无或不匹配时为 null。 */
  selectedChain: string | null;
  labels: ChainWallLabels;
  /** 浏览器页基础路径（不含 locale），默认 "/explorer"。 */
  basePath?: string;
}

/**
 * 该链是否有至少一项真实数据。任一字段为真实数字（含 0）或真实展示串
 * 即算有数据；全为 null 时卡片不渲染（不编数、不占位）。市值 / Gas 恒为
 * null 时不计入（它们无数据源，见新增字段注释）。
 */
export function chainHasRealData(item: ChainWallItem): boolean {
  return (
    item.priceUsd !== null ||
    item.latestBlock !== null ||
    item.avgFeeUsd !== null ||
    (item.avgFeeDisplay !== null && item.avgFeeDisplay !== "") ||
    item.volume24h !== null ||
    item.marketCapUsd !== null
  );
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

function formatChange(change24h: number): string {
  const sign = change24h > 0 ? "+" : "";
  return `${sign}${change24h.toFixed(2)}%`;
}

export function ChainWall({ locale, chains, selectedChain, labels, basePath = "/explorer" }: ChainWallProps) {
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () => filterChains(chains.filter(chainHasRealData), query),
    [chains, query],
  );
  const selected = chains.find((item) => item.id === selectedChain) ?? null;
  const homeHref = `/${locale}${basePath}`;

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
                  <dl className="mt-4 flex-1 space-y-2 border-t border-white/10 pt-4 text-base">
                    <div className="flex min-w-0 items-baseline justify-between gap-2">
                      <dt className="shrink-0 text-slate-400">{labels.price}</dt>
                      <dd className="min-w-0 text-right font-medium break-words text-slate-100">
                        {item.priceUsd !== null ? (
                          <>
                            {formatUsd(item.priceUsd)}
                            {item.priceChange24h !== null && (
                              <span
                                className={`ml-2 text-sm ${item.priceChange24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                              >
                                {formatChange(item.priceChange24h)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">{labels.noData}</span>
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
                      <dt className="shrink-0 text-slate-400">{labels.marketCap}</dt>
                      <dd className="min-w-0 text-right font-medium break-words text-slate-100">
                        {item.marketCapUsd !== null ? (
                          formatCompactUsd(item.marketCapUsd)
                        ) : (
                          <span className="text-slate-400">{labels.notSupported}</span>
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
