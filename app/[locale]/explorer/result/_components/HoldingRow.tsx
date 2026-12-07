'use client';
/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。
 * P2-D E-6：本文件改为 Client 边界（"use client"），只承载持仓交互岛
 * （搜索/排序/分页，useState）；HoldingRow 本身仍为纯展示，数据由
 * 服务端 AddressResult 以可序列化 props 传入（见 Next 指南 Server and
 * Client Components：Server 传 props 给 Client，Client 不直接取数）。 */
import { useMemo, useState } from 'react';
import { priceSourceLabel } from '@/lib/chains/price';
import type { ResultLabels } from './types';
import {
  HOLDINGS_PAGE_SIZE,
  filterHoldingViews,
  fmtPct,
  fmtTemplate,
  fmtUsd,
  paginateHoldingViews,
  sortHoldingViews,
  truncateMiddle,
  type HoldingSortKey,
  type HoldingView,
} from './utils';

/** 单个持仓行：可展开看合约、精度、原始值、占比与报价来源。 */
export function HoldingRow({
  symbol,
  name,
  balance,
  balanceRaw,
  valueUsd,
  priceUsd,
  change24h,
  share,
  contractAddress,
  decimals,
  standard,
  priceSource,
  excluded,
  suspicious,
  labels,
}: {
  symbol: string;
  name: string | null;
  balance: string;
  balanceRaw: string;
  valueUsd: number | null;
  priceUsd: number | null;
  change24h: number | null;
  share: number | null;
  contractAddress: string | null;
  decimals: number | null;
  standard: string | null;
  priceSource: string | null;
  excluded: boolean;
  /** P1 E-4：疑似垃圾币标记（lib/chains/risks.ts 判定）。 */
  suspicious?: boolean;
  labels: ResultLabels;
}) {
  // P1 E-3：符号缺失时显示合约地址（截断）而非“Not available”，
  // 合约地址可查；精度缺失时余额为原值，详情中注明。
  const displaySymbol =
    symbol !== labels.noData ? symbol : contractAddress ? truncateMiddle(contractAddress) : symbol;
  return (
    <details className="group border-b border-white/5 last:border-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-3.5 hover:bg-white/[0.02] [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-400/15 text-sm font-bold text-violet-200">
            {displaySymbol.slice(0, 1)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-slate-100">
              {displaySymbol}
              {suspicious ? (
                <span className="ml-2 rounded-full bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                  {labels.spamTokenBadge}
                </span>
              ) : null}
            </span>
            {name && <span className="block truncate text-xs text-slate-400">{name}</span>}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-mono text-sm text-slate-100">{balance}</span>
          <span className="block text-xs text-slate-400">
            {valueUsd !== null ? fmtUsd(valueUsd) : labels.noQuote}
          </span>
        </span>
        <span className="hidden w-16 shrink-0 text-right text-xs text-slate-400 sm:block">
          {share !== null ? `${(share * 100).toFixed(2)}%` : '—'}
        </span>
        <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
      </summary>
      <div className="grid gap-x-6 gap-y-1 pb-4 pl-12 text-xs text-slate-400 sm:grid-cols-2">
        {contractAddress && (
          <p className="min-w-0 break-all">
            {labels.contract}: <span className="font-mono">{contractAddress}</span>
          </p>
        )}
        {standard && (
          <p>
            {labels.tokenStandard}: {standard}
          </p>
        )}
        <p>
          {labels.decimals}: {decimals === null ? labels.precisionUnavailable : decimals}
        </p>
        <p>
          {labels.rawValue}: <span className="break-all font-mono">{balanceRaw}</span>
        </p>
        <p>
          {labels.unitPrice}: {priceUsd !== null ? fmtUsd(priceUsd, 6) : labels.noQuote}
          {change24h !== null && (
            <span className={change24h >= 0 ? 'ml-2 text-emerald-300' : 'ml-2 text-rose-300'}>
              {fmtPct(change24h)}
            </span>
          )}
        </p>
        <p>
          {labels.priceSource}: {priceSource ? (priceSourceLabel(priceSource, labels.sourceMixed) ?? priceSource) : labels.noData}
        </p>
        {excluded && <p className="text-amber-300">{labels.excludedNote}</p>}
      </div>
    </details>
  );
}

/** P2-D E-6：持仓条目（HoldingRow 的全部 props + 稳定 key，供面板排序/分页）。 */
export interface HoldingEntry {
  key: string;
  symbol: string;
  name: string | null;
  balance: string;
  balanceRaw: string;
  valueUsd: number | null;
  priceUsd: number | null;
  change24h: number | null;
  share: number | null;
  contractAddress: string | null;
  decimals: number | null;
  standard: string | null;
  priceSource: string | null;
  excluded: boolean;
  suspicious?: boolean;
}

/**
 * P2-D E-6：持仓交互面板（Client 岛）：搜索（符号/名称/合约地址子串）、
 * 排序（估值/余额/名称）、分页（每页 10 条）。只对服务端已取回的持仓
 * 做客户端过滤，不发新上游请求；垃圾币标记与折叠行为与原来一致。
 */
export function HoldingsPanel({ entries, labels }: { entries: HoldingEntry[]; labels: ResultLabels }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<HoldingSortKey>('value-desc');
  const [page, setPage] = useState(1);
  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  const views: HoldingView[] = useMemo(
    () =>
      entries.map((e) => {
        const n = Number.parseFloat(e.balance);
        return {
          key: e.key,
          symbol: e.symbol,
          name: e.name,
          contractAddress: e.contractAddress,
          balanceNum: Number.isNaN(n) ? null : n,
          valueUsd: e.valueUsd,
        };
      }),
    [entries],
  );
  const filtered = useMemo(
    () => sortHoldingViews(filterHoldingViews(views, query), sort),
    [views, query, sort],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / HOLDINGS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageViews = paginateHoldingViews(filtered, safePage, HOLDINGS_PAGE_SIZE);
  const ordered = pageViews
    .map((v) => byKey.get(v.key))
    .filter((e): e is HoldingEntry => e !== undefined);
  const inputCls =
    'rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-400';
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{labels.holdingsSearch}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={labels.holdingsSearchPlaceholder}
            aria-label={labels.holdingsSearch}
            className={`w-full min-w-0 ${inputCls}`}
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <span>{labels.holdingsSort}</span>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as HoldingSortKey);
              setPage(1);
            }}
            aria-label={labels.holdingsSort}
            className={inputCls}
          >
            <option value="value-desc">{labels.holdingsSortValueDesc}</option>
            <option value="value-asc">{labels.holdingsSortValueAsc}</option>
            <option value="balance-desc">{labels.holdingsSortBalanceDesc}</option>
            <option value="name-asc">{labels.holdingsSortNameAsc}</option>
          </select>
        </label>
      </div>
      {ordered.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{labels.noHoldingsMatch}</p>
      ) : (
        ordered.map((e) => (
          <HoldingRow
            key={e.key}
            symbol={e.symbol}
            name={e.name}
            balance={e.balance}
            balanceRaw={e.balanceRaw}
            valueUsd={e.valueUsd}
            priceUsd={e.priceUsd}
            change24h={e.change24h}
            share={e.share}
            contractAddress={e.contractAddress}
            decimals={e.decimals}
            standard={e.standard}
            priceSource={e.priceSource}
            excluded={e.excluded}
            suspicious={e.suspicious}
            labels={labels}
          />
        ))
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-slate-300">
          {fmtTemplate(labels.holdingsShowing, { shown: String(ordered.length), total: String(filtered.length) })}
        </span>
        {totalPages > 1 && (
          <span className="ml-auto flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="rounded-full border border-white/15 px-4 py-1.5 text-slate-200 transition hover:border-white/30 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {labels.prevPage}
            </button>
            <span className="text-slate-300">
              {fmtTemplate(labels.page, { page: String(safePage) })} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="rounded-full border border-white/15 px-4 py-1.5 text-slate-200 transition hover:border-white/30 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {labels.nextPage}
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
