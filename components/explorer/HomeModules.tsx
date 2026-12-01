/**
 * P2-C E-5：浏览器首页模块（Server Component，无交互，不取数）。
 *
 * 对标：Etherscan 首页（概览卡 + 最新区块 / 最新交易双栏各 6 条）、
 * Tronscan 首页（区块流 + TVL 表 + 热门代币表）。
 *
 * 设计要点（见 docs/BATCH2_P2C_20261130.md）：
 * - 只做展示，不取数：全部数据由挂载页（Server Component）经 props 传入，
 *   取数用现有查询函数（getChainPrice / getLatestHeight20 / queryChain20
 *   的 block 查询）；本文件不调任何适配器、不 fetch。
 * - 只接真实数据：所有数值字段均为 `number | string | null`——null 表示
 *   无数据 / 取数失败，该卡片或该行不渲染，绝不编数；真实零值（0 / "0"）
 *   正常渲染。失败态与真实零值以 null 与 0 区分，失败绝不显示 $0。
 * - 无数据的模块不渲染：概览卡只渲染有真实值的项；最新区块 / 交易 /
 *   热门代币任一列表为空且未失败时，整个模块隐藏；取数失败时（failed=true）
 *   显示 labels.loadFailed 失败提示 + 重试链接，不显示空表、不显示 $0。
 * - 文案全部走 labels prop（挂载页从词典取，含 ru）；组件内无硬编码用户文案。
 * - 移动端 390px：单列、无横向溢出；哈希 / 地址中间截断 + break-all，
 *   正文 ≥16px、行触摸目标 ≥44px。
 */
import Link from "next/link";

/** 首屏概览卡：每项可空；null = 无数据 / 失败，该卡不渲染。 */
export interface ExplorerOverview {
  chainName: string;
  chainSymbol: string;
  /** 原生币美元价；null = 无报价。 */
  priceUsd: number | null;
  /** 原生币 24h 涨跌幅（%）；null = 源未提供。 */
  priceChange24h: number | null;
  /** 本次报价实际命中的源（如 "CoinGecko"）；null = 无报价。 */
  priceSource: string | null;
  /** 市值（美元）；null = 暂无市值数据源（现有报价引擎不提供市值）。 */
  marketCapUsd: number | null;
  /** TPS；null = 暂无 TPS 数据源。 */
  tps: number | null;
  /** Gas 真实展示串（如 "0.043 Gwei"）；null = 暂无 Gas 数据源。 */
  gasDisplay: string | null;
  /** 最新区块高度；null = 取数失败。 */
  latestBlock: number | null;
  /** 整组概览取数失败时为 true：显示失败提示，不渲染任何 $0 卡片。 */
  failed: boolean;
}

export interface LatestBlockItem {
  height: number;
  hash: string | null;
  /** 挂载页预格式化的相对时间（如 "12 secs ago"）；null = 未提供。 */
  age: string | null;
  /** ISO 时间戳（供 <time dateTime>）；null = 未提供。 */
  timestamp: string | null;
  /** 交易数；null = 上游未提供（该行不显示笔数，不写 0）。 */
  txCount: number | null;
  /** 出块方 / 验证者；null = 未提供。 */
  producer: string | null;
  /** 数据来源展示名（如 "Ethereum public RPC"）。 */
  source: string;
}

export interface LatestTxItem {
  hash: string;
  /** 挂载页预格式化的相对时间；null = 未提供。 */
  age: string | null;
  /** ISO 时间戳；null = 未提供。 */
  timestamp: string | null;
  from: string | null;
  to: string | null;
  /** 金额真实展示串（如 "0.0707 ETH"）；null = 未提供。 */
  amountDisplay: string | null;
  /** 成功 / 失败 / 待确认；null = 未知（不渲染状态徽章）。 */
  status: "success" | "failed" | "pending" | null;
  /** 数据来源展示名。 */
  source: string;
}

export interface HotTokenItem {
  symbol: string;
  name: string | null;
  /** 合约 / mint 地址；有则行可点进代币详情，无则只展示、不给空链接。 */
  contractAddress: string | null;
  /** 美元价；null = 无报价。 */
  priceUsd: number | null;
  /** 24h 涨跌幅（%）；null = 源未提供。 */
  change24h: number | null;
  /** 24h 成交额（美元）；null = 源未提供。 */
  volume24h: number | null;
  /** 本次报价实际命中的源；null = 无报价。 */
  priceSource: string | null;
}

export interface HomeModulesLabels {
  /** 概览区标题，如 "Overview"。 */
  overviewTitle: string;
  /** 币价，如 "Price"。 */
  price: string;
  /** 市值，如 "Market cap"。 */
  marketCap: string;
  /** TPS，如 "TPS"。 */
  tps: string;
  /** Gas，如 "Gas price"。 */
  gas: string;
  /** 最新块，如 "Latest block"。 */
  latestBlock: string;
  /** 最新区块栏标题，如 "Latest blocks"。 */
  latestBlocks: string;
  /** 最新交易栏标题，如 "Latest transactions"。 */
  latestTxs: string;
  /** 热门代币区标题，如 "Popular tokens"。 */
  hotTokens: string;
  /** 无数据 / 取数失败，如 "Not available"（对应词典 explorer.noData）。 */
  noData: string;
  /** 模块取数失败提示，如 "Couldn't load this section. The data source may be down." */
  loadFailed: string;
  /** 区块栏部分加载提示，如 "Some data didn't finish loading. Refresh to retry."（1–5 条时显示）。 */
  loadPartial: string;
  /** 重试，如 "Retry"。 */
  retry: string;
  /** 查看全部，如 "View all"。 */
  viewAll: string;
  /** 交易数，如 "Transactions"。 */
  txCount: string;
  /** 出块方，如 "Producer"。 */
  producer: string;
  /** 发送方，如 "From"。 */
  from: string;
  /** 接收方，如 "To"。 */
  to: string;
  /** 金额，如 "Amount"。 */
  amount: string;
  /** 24h 成交额，如 "24h volume"。 */
  volume24h: string;
  /** 24h 涨跌幅，如 "24h change"。 */
  change24h: string;
  /** 数据来源，如 "Data source"。 */
  priceSource: string;
  /** 状态成功，如 "Success"。 */
  statusSuccess: string;
  /** 状态失败，如 "Failed"。 */
  statusFailed: string;
  /** 状态待确认，如 "Pending"。 */
  statusPending: string;
}

export interface HomeModulesProps {
  locale: string;
  /** 当前 ?chain= 命中的链 id（用于详情链接与重试链接）。 */
  chainId: string;
  /** 概览数据；null = 本链无概览数据，整区隐藏。 */
  overview: ExplorerOverview | null;
  /** 最新区块（挂载页取至多 6 条真实数据；空数组 = 无数据，整栏隐藏）。 */
  latestBlocks: LatestBlockItem[];
  /** 最新区块取数失败时为 true：显示失败提示，不显示空表。 */
  blocksFailed: boolean;
  /** 最新区块部分加载时为 true（1–5 条）：列表下方显示部分提示小字 + 重试链接。 */
  blocksPartial: boolean;
  /** 最新交易（至多 6 条真实数据；空数组 = 无数据，整栏隐藏）。 */
  latestTxs: LatestTxItem[];
  /** 最新交易取数失败时为 true。 */
  txsFailed: boolean;
  /** 热门代币（真实数据；空数组 = 无数据，整区隐藏）。 */
  hotTokens: HotTokenItem[];
  /** 热门代币取数失败时为 true。 */
  tokensFailed: boolean;
  labels: HomeModulesLabels;
  /** 浏览器页基础路径（不含 locale），默认 "/explorer"。 */
  basePath?: string;
}

const MAX_ROWS = 6;

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value !== 0 && Math.abs(value) < 1 ? 6 : 2,
  }).format(value);
}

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

/** 地址 / 哈希中间截断（保留首尾，中间省略）；短值原样返回。 */
export function truncateMiddle(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function statusLabel(status: NonNullable<LatestTxItem["status"]>, labels: HomeModulesLabels): string {
  if (status === "success") return labels.statusSuccess;
  if (status === "failed") return labels.statusFailed;
  return labels.statusPending;
}

export function HomeModules({
  locale,
  chainId,
  overview,
  latestBlocks,
  blocksFailed,
  blocksPartial,
  latestTxs,
  txsFailed,
  hotTokens,
  tokensFailed,
  labels,
  basePath = "/explorer",
}: HomeModulesProps) {
  const blocks = latestBlocks.slice(0, MAX_ROWS);
  const txs = latestTxs.slice(0, MAX_ROWS);
  const tokens = hotTokens.slice(0, MAX_ROWS);
  const resultBase = `/${locale}${basePath}/result`;
  const retryHref = `/${locale}${basePath}?chain=${encodeURIComponent(chainId)}`;

  const overviewCards: { key: string; label: string; value: string; sub?: string }[] = [];
  if (overview !== null && !overview.failed) {
    if (overview.priceUsd !== null) {
      overviewCards.push({
        key: "price",
        label: `${labels.price} (${overview.chainSymbol})`,
        value: formatUsd(overview.priceUsd),
        sub:
          overview.priceChange24h !== null
            ? formatChange(overview.priceChange24h)
            : overview.priceSource !== null
              ? `${labels.priceSource}: ${overview.priceSource}`
              : undefined,
      });
    }
    if (overview.marketCapUsd !== null) {
      overviewCards.push({ key: "marketCap", label: labels.marketCap, value: formatCompactUsd(overview.marketCapUsd) });
    }
    if (overview.tps !== null) {
      overviewCards.push({ key: "tps", label: labels.tps, value: overview.tps.toLocaleString("en-US") });
    }
    if (overview.gasDisplay !== null && overview.gasDisplay !== "") {
      overviewCards.push({ key: "gas", label: labels.gas, value: overview.gasDisplay });
    }
    if (overview.latestBlock !== null) {
      overviewCards.push({ key: "latestBlock", label: labels.latestBlock, value: `#${overview.latestBlock.toLocaleString("en-US")}` });
    }
  }

  const showOverview = overview !== null;
  const showBlocks = blocks.length > 0 || blocksFailed;
  const showTxs = txs.length > 0 || txsFailed;
  const showTokens = tokens.length > 0 || tokensFailed;
  if (!showOverview && !showBlocks && !showTxs && !showTokens) return null;
  const ov = overview;

  return (
    <div className="mt-10 min-w-0 space-y-10">
      {showOverview && ov !== null && (
        <section aria-label={labels.overviewTitle} className="min-w-0">
          <h2 className="text-xl font-semibold text-slate-100">
            {labels.overviewTitle} — {ov.chainName} ({ov.chainSymbol})
          </h2>
          {ov.failed ? (
            <p className="mt-4 text-base text-slate-400">
              {labels.loadFailed}{" "}
              <a href={retryHref} className="text-sky-300 hover:underline">
                {labels.retry}
              </a>
            </p>
          ) : overviewCards.length === 0 ? (
            <p className="mt-4 text-base text-slate-400">{labels.noData}</p>
          ) : (
            <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {overviewCards.map((card) => (
                <div key={card.key} className="card min-w-0">
                  <dt className="text-sm text-slate-400">{card.label}</dt>
                  <dd className="mt-1 min-w-0 text-lg font-semibold break-words text-slate-100">{card.value}</dd>
                  {card.sub !== undefined && <dd className="mt-1 min-w-0 truncate text-sm text-slate-400">{card.sub}</dd>}
                </div>
              ))}
            </dl>
          )}
        </section>
      )}

      {(showBlocks || showTxs) && (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {showBlocks && (
            <section aria-label={labels.latestBlocks} className="card min-w-0">
              <h2 className="text-lg font-semibold text-slate-100">{labels.latestBlocks}</h2>
              {blocksFailed ? (
                <p className="mt-4 text-base text-slate-400">
                  {labels.loadFailed}{" "}
                  <a href={retryHref} className="text-sky-300 hover:underline">
                    {labels.retry}
                  </a>
                </p>
              ) : (
                <>
                  <ul className="mt-4 space-y-3">
                    {blocks.map((block) => (
                      <li key={block.height} className="min-w-0 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                        <Link
                          href={`${resultBase}?q=${block.height}&chain=${encodeURIComponent(chainId)}&type=block`}
                          className="flex min-h-11 min-w-0 flex-col gap-0.5 rounded-lg text-base hover:bg-white/5"
                        >
                          <span className="flex min-w-0 items-baseline justify-between gap-2">
                            <span className="font-mono font-semibold break-words text-sky-300">#{block.height.toLocaleString("en-US")}</span>
                            {block.age !== null && <span className="shrink-0 text-sm text-slate-400">{block.age}</span>}
                          </span>
                          <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm text-slate-400">
                            {block.txCount !== null && (
                              <span>
                                {labels.txCount}: {block.txCount.toLocaleString("en-US")}
                              </span>
                            )}
                            {block.producer !== null && (
                              <span className="min-w-0 truncate">
                                {labels.producer}: {block.producer}
                              </span>
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {blocksPartial ? (
                    <p className="mt-4 text-sm text-slate-400">
                      {labels.loadPartial}{" "}
                      <a href={retryHref} className="text-sky-300 hover:underline">
                        {labels.retry}
                      </a>
                    </p>
                  ) : null}
                </>
              )}
            </section>
          )}

          {showTxs && (
            <section aria-label={labels.latestTxs} className="card min-w-0">
              <h2 className="text-lg font-semibold text-slate-100">{labels.latestTxs}</h2>
              {txsFailed ? (
                <p className="mt-4 text-base text-slate-400">
                  {labels.loadFailed}{" "}
                  <a href={retryHref} className="text-sky-300 hover:underline">
                    {labels.retry}
                  </a>
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {txs.map((tx) => (
                    <li key={tx.hash} className="min-w-0 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                      <Link
                        href={`${resultBase}?q=${encodeURIComponent(tx.hash)}&chain=${encodeURIComponent(chainId)}&type=tx`}
                        className="flex min-h-11 min-w-0 flex-col gap-0.5 rounded-lg text-base hover:bg-white/5"
                      >
                        <span className="flex min-w-0 items-baseline justify-between gap-2">
                          <span className="min-w-0 truncate font-mono font-medium text-sky-300" title={tx.hash}>
                            {truncateMiddle(tx.hash, 10, 8)}
                          </span>
                          {tx.status !== null && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                                tx.status === "success"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : tx.status === "failed"
                                    ? "bg-rose-500/15 text-rose-300"
                                    : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {statusLabel(tx.status, labels)}
                            </span>
                          )}
                        </span>
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm text-slate-400">
                          {tx.from !== null && (
                            <span className="min-w-0 truncate" title={tx.from}>
                              {labels.from} {truncateMiddle(tx.from)}
                            </span>
                          )}
                          {tx.to !== null && (
                            <span className="min-w-0 truncate" title={tx.to}>
                              {labels.to} {truncateMiddle(tx.to)}
                            </span>
                          )}
                          {tx.amountDisplay !== null && <span className="break-words">{tx.amountDisplay}</span>}
                          {tx.age !== null && <span className="shrink-0">{tx.age}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {showTokens && (
        <section aria-label={labels.hotTokens} className="card min-w-0">
          <h2 className="text-lg font-semibold text-slate-100">{labels.hotTokens}</h2>
          {tokensFailed ? (
            <p className="mt-4 text-base text-slate-400">
              {labels.loadFailed}{" "}
              <a href={retryHref} className="text-sky-300 hover:underline">
                {labels.retry}
              </a>
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {tokens.map((token) => {
                const row = (
                  <>
                    <span className="flex min-w-0 items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate font-semibold text-slate-100">
                        {token.symbol}
                        {token.name !== null && <span className="ml-2 text-sm font-normal text-slate-400">{token.name}</span>}
                      </span>
                      {token.priceUsd !== null ? (
                        <span className="shrink-0 font-medium text-slate-100">
                          {formatUsd(token.priceUsd)}
                          {token.change24h !== null && (
                            <span className={`ml-2 text-sm ${token.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {formatChange(token.change24h)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="shrink-0 text-sm text-slate-400">{labels.noData}</span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm text-slate-400">
                      {token.volume24h !== null && (
                        <span>
                          {labels.volume24h}: {formatCompactUsd(token.volume24h)}
                        </span>
                      )}
                      {token.priceSource !== null && (
                        <span>
                          {labels.priceSource}: {token.priceSource}
                        </span>
                      )}
                    </span>
                  </>
                );
                return (
                  <li key={token.contractAddress ?? token.symbol} className="min-w-0 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                    {token.contractAddress !== null ? (
                      <Link
                        href={`${resultBase}?q=${encodeURIComponent(token.contractAddress)}&chain=${encodeURIComponent(chainId)}&type=token`}
                        className="flex min-h-11 min-w-0 flex-col gap-0.5 rounded-lg text-base hover:bg-white/5"
                      >
                        {row}
                      </Link>
                    ) : (
                      <div className="flex min-h-11 min-w-0 flex-col gap-0.5 text-base">{row}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
