/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。 */
import Link from 'next/link';
import AdSlot from '@/components/AdSlot';
import CopyButton from '../CopyButton';
import {
  CHAIN_METAS,
  incompatibleReasonKind,
  isUtxoChain20,
  matchChainsForQuery,
  type AddressInfo20,
  type ChainId20,
  type TokenBalance,
} from '@/lib/chains/types';
import { analyzeAddressRisks } from '@/lib/chains/risks';
import { getDbOrNull } from '@/lib/evaluation';
import { lookupRiskAddress, riskAddressBannerCopy } from '@/lib/explorer-risk-addresses';
import { priceSourceLabel } from '@/lib/chains/price';
import { translateChainNote } from '@/lib/chains/notes-i18n';
import type { ExplorerQuery, ResultLabels } from './types';
import { fmtPct, fmtTemplate, fmtUsd, resultHref, sliceDisplayedTxs, truncateMiddle } from './utils';
import { SourceLine } from './SourceLine';
import { TxTable } from './TxTable';
import { FilterForm } from './FilterForm';
import { HoldingsPanel, type HoldingEntry } from './HoldingRow';

export async function AddressResult({
  data,
  locale,
  labels,
  query,
  enabledChains,
  hasAd,
  maxPages,
  scanCount,
}: {
  data: AddressInfo20;
  locale: string;
  labels: ResultLabels;
  query: ExplorerQuery;
  enabledChains: (typeof CHAIN_METAS)[ChainId20][];
  /** 广告位 A 是否有有效投放：有则右侧留 300px 广告栏，无则单栏占满。 */
  hasAd: boolean;
  /** F1（N15）：后台配置的分页上限（页）与筛选扫描窗口（笔）。 */
  maxPages: number;
  scanCount: number;
}) {
  const meta = CHAIN_METAS[data.chain];
  const tokenOptions = data.tokens.map((t) => t.symbol ?? t.contractAddress ?? '').filter(Boolean);
  const nativeValue = data.priceUsd !== null ? Number(data.balance) * data.priceUsd : null;
  const nativeShare =
    data.totalValueUsd !== null && data.totalValueUsd > 0 && nativeValue !== null
      ? nativeValue / data.totalValueUsd
      : null;
  const sources = (data.priceSources ?? []).map((s) => priceSourceLabel(s, labels.sourceMixed) ?? s).filter(Boolean);
  const excluded = data.excludedFromTotal ?? [];
  const tokenTxs = data.tokenTxs ?? data.txs.filter((t) => t.isTokenTransfer);
  const tab = query.tab;
  const activeTxs = tab === 'token' ? tokenTxs : data.txs;
  const activeTotal = tab === 'token' ? (data.tokenTxCount ?? null) : data.txCount;
  const activeHasMore = tab === 'token' ? (data.tokenTxHasMore ?? false) : data.txHasMore;
  // F1（N15）：当前页签的扫描截断状态（代币转账页签用 tokenTx* 字段）。
  const activeTruncated = tab === 'token' ? (data.tokenTxScanTruncated ?? false) : (data.txScanTruncated ?? false);
  const activeScannedCount = tab === 'token' ? (data.tokenTxScannedCount ?? 0) : (data.txScannedCount ?? 0);
  // F1（N15）：筛选范围说明的 {count}——带筛选时为本次实际扫描笔数，
  // 无筛选时为后台配置的扫描窗口（下次筛选将扫描这么多笔）。
  const filtersActive = Boolean(
    query.from || query.to || query.status || query.minAmount || query.maxAmount || query.dateFrom || query.dateTo,
  ) || query.token !== 'all';
  const scopeCount = filtersActive && data.txScannedCount !== undefined ? data.txScannedCount : scanCount;
  // P2-D E-6：25 条先览——交易/代币转账页签首屏只展示前 25 条，
  // 超出部分走 View all（进全量累计加载）；25 条是 UI 侧上限，
  // 不进适配器（分页契约）。首屏实际加载量仍由累计页决定（见报告）。
  // 切片与 CSV 导出共用 sliceDisplayedTxs（见 utils.ts），文案与
  // 导出行为同一口径（2026-11-30 缺陷修复）。
  const isPreview = query.page === 1;
  const displayTxs = sliceDisplayedTxs(activeTxs, query.page);
  // P1 E-5：三处文案统一口径——总数 / 已显示条数 / 筛选范围用同一组数字：
  // 无筛选且总数已知：已显示 X / 总数 Y；总数未知：仅显示最新 X 笔；
  // 带筛选：筛选作用于最新 scanned 笔，matched 笔命中、已显示 shown 笔。
  // P2-D：shown 口径改为先览后实际展示的条数（displayTxs）。
  const showTotal = filtersActive
    ? fmtTemplate(labels.filtersMatched, {
        scanned: String(activeScannedCount),
        matched: String(activeTotal ?? displayTxs.length),
        shown: String(displayTxs.length),
      })
    : activeTotal !== null
      ? fmtTemplate(labels.showingOf, { shown: String(displayTxs.length), total: String(activeTotal) })
      : fmtTemplate(labels.showingLatest, { shown: String(displayTxs.length) });
  const priceChange = data.priceChange24h ?? null;
  const totalChange = data.totalChange24h ?? null;
  // P1 E-1：只亮与当前查询格式兼容的链，其余置灰并注明原因。
  const compatible = new Set(matchChainsForQuery(query.q, query.type));
  const compatibleChains = compatible.size > 0 ? compatible : new Set<ChainId20>([data.chain]);
  const incompatibleChains = enabledChains.filter((m) => !compatibleChains.has(m.id));
  const incompatReason = (chain: ChainId20): string => {
    const kind = incompatibleReasonKind(chain, query.type);
    if (kind === 'tx') return fmtTemplate(labels.incompatTx, { chain: CHAIN_METAS[chain].name });
    if (kind === 'token') {
      return isUtxoChain20(chain)
        ? fmtTemplate(labels.incompatTokenUtxo, { chain: CHAIN_METAS[chain].name })
        : fmtTemplate(labels.incompatToken, { chain: CHAIN_METAS[chain].name });
    }
    return fmtTemplate(labels.incompatFormat, { chain: CHAIN_METAS[chain].name });
  };
  // P1 E-4：疑似垃圾币/投毒启发式标记（规则见 lib/chains/risks.ts）。
  const risk = analyzeAddressRisks(data);
  // 070：已知风险地址实体归属（D1 explorer_risk_addresses 表）；表未建
  // 或未命中时无横幅，与启发式标记相互独立。
  const attribution = await lookupRiskAddress(getDbOrNull(), data.address, data.chain);
  const attributionCopy = attribution ? riskAddressBannerCopy(attribution, labels) : null;
  const spamTokenIds = new Set(risk?.spamTokens ?? []);
  const isSpamToken = (t: TokenBalance): boolean =>
    spamTokenIds.has(t.symbol ?? '') || (t.contractAddress !== null && spamTokenIds.has(t.contractAddress));
  // P2-D E-6：持仓面板条目（原生币 + 各代币；垃圾币标记随条目带入面板）。
  const holdingEntries: HoldingEntry[] = [
    {
      key: 'native',
      symbol: data.symbol,
      name: meta.name,
      balance: data.balance,
      balanceRaw: data.balanceRaw,
      valueUsd: nativeValue,
      priceUsd: data.priceUsd,
      change24h: priceChange,
      share: nativeShare,
      contractAddress: null,
      decimals: meta.decimals,
      standard: null,
      priceSource: data.priceSource,
      excluded: false,
    },
    ...data.tokens.map((t: TokenBalance, i: number) => ({
      key: t.contractAddress ?? t.symbol ?? `token-${i}`,
      symbol: t.symbol ?? labels.noData,
      name: t.name,
      balance: t.balance,
      balanceRaw: t.balanceRaw,
      valueUsd: t.valueUsd,
      priceUsd: t.priceUsd,
      change24h: t.change24h ?? null,
      share: t.share,
      contractAddress: t.contractAddress,
      decimals: t.decimals,
      standard: t.standard,
      priceSource: t.priceSource ?? null,
      excluded: excluded.includes(t.symbol ?? t.contractAddress ?? ''),
      suspicious: isSpamToken(t),
    })),
  ];

  return (
    <div className={hasAd ? 'explorer-h5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]' : 'explorer-h5'}>
      <div className="min-w-0 space-y-6">
        {/* 链切换：兼容链可点，其余置灰（title + 下方折叠列表注明原因）。
            P2-E E-14：移动端改为全宽下拉（原生 <details>，无 JS；选链即导航），
            桌面端保持 chips 行。 */}
        <details className="md:hidden">
          <summary
            aria-label={labels.switchChain}
            className="flex min-h-11 w-full cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-base text-slate-100 [&::-webkit-details-marker]:hidden"
          >
            <span className="min-w-0 truncate">
              {meta.name} ({data.symbol})
            </span>
            <span className="shrink-0 text-slate-400" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
          </summary>
          <ul className="mt-2 space-y-1 rounded-xl border border-white/10 bg-white/[0.03] p-2">
            {enabledChains.map((m) => {
              if (!compatibleChains.has(m.id)) {
                return (
                  <li
                    key={m.id}
                    title={incompatReason(m.id)}
                    className="flex min-h-11 cursor-not-allowed items-center px-3 text-base text-slate-600 line-through decoration-slate-600"
                  >
                    {m.name}
                  </li>
                );
              }
              return (
                <li key={m.id}>
                  <Link
                    href={resultHref(locale, { ...query, chain: m.id, type: 'address', page: 1, token: 'all', tab: 'txs', from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' })}
                    className={`flex min-h-11 items-center rounded-lg px-3 text-base transition ${
                      m.id === data.chain
                        ? 'bg-violet-500/90 font-semibold text-white'
                        : 'text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    {m.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
        <div className="hidden flex-wrap items-center gap-2 md:flex" role="group" aria-label={labels.switchChain}>
          <span className="text-sm text-slate-400">{labels.switchChain}: </span>
          {enabledChains.map((m) => {
            if (!compatibleChains.has(m.id)) {
              return (
                <span
                  key={m.id}
                  aria-disabled="true"
                  title={incompatReason(m.id)}
                  className="cursor-not-allowed rounded-full border border-white/10 bg-white/[0.02] px-3 py-1 text-xs text-slate-600 line-through decoration-slate-600"
                >
                  {m.name}
                </span>
              );
            }
            return (
              <Link
                key={m.id}
                href={resultHref(locale, { ...query, chain: m.id, type: 'address', page: 1, token: 'all', tab: 'txs', from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  m.id === data.chain
                    ? 'border-violet-400 bg-violet-500/90 text-white'
                    : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:bg-white/5'
                }`}
              >
                {m.name}
              </Link>
            );
          })}
        </div>
        {incompatibleChains.length > 0 && (
          <details className="text-xs text-slate-400">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center hover:text-slate-300 [&::-webkit-details-marker]:hidden">
              {labels.incompatWhy} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block shrink-0 align-[-1px]"><path d="m9 6 6 6-6 6" /></svg>
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {incompatibleChains.map((m) => (
                <li key={m.id}>
                  {m.name} — {incompatReason(m.id)}
                </li>
              ))}
            </ul>
          </details>
        )}

        {/* 资产总览 */}
        <section className="card">
          {/* P2-E E-14：移动端两栏各占满宽（标题区 w-full、dl grid-cols-2 w-full），
              消除资产卡右侧留白；桌面端保持原有左右分布。 */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-full sm:w-auto sm:min-w-0">
              <h2 className="text-xs font-medium uppercase tracking-wide text-slate-400">{labels.totalValue}</h2>
              <p className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
                  {data.totalValueUsd !== null ? fmtUsd(data.totalValueUsd) : labels.noQuote}
                </span>
                {totalChange !== null && (
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-sm font-semibold ${
                      totalChange >= 0 ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-400/10 text-rose-300'
                    }`}
                  >
                    {fmtPct(totalChange)}
                  </span>
                )}
              </p>
              <p className="mt-2 text-base text-slate-400 md:text-sm">
                {data.symbol} {labels.unitPrice}: {data.priceUsd !== null ? fmtUsd(data.priceUsd, 6) : labels.noQuote}
                {priceChange !== null && (
                  <span className={priceChange >= 0 ? 'ml-2 text-emerald-300' : 'ml-2 text-rose-300'}>
                    {fmtPct(priceChange)}
                  </span>
                )}
              </p>
              {sources.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  {labels.priceSource}: {sources.join(' · ')}
                </p>
              )}
              {data.totalValueUsd === null && (
                <p className="mt-2 text-xs text-slate-400">{labels.noQuoteNote}</p>
              )}
              {excluded.length > 0 && (
                <p className="mt-2 text-xs text-amber-300">
                  {labels.excludedNote}: {excluded.join(', ')}
                </p>
              )}
            </div>
            <dl className="grid w-full grid-cols-2 gap-x-4 gap-y-2 text-sm sm:w-auto sm:shrink-0 sm:gap-x-8">
              <div>
                <dt className="text-xs text-slate-400">{labels.chainLabel}</dt>
                <dd className="mt-0.5 text-slate-100">
                  {meta.name} ({data.symbol})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">{labels.txCount}</dt>
                <dd className="mt-0.5 text-slate-100">
                  {data.txCount === null ? labels.txCountUnavailable : data.txCount}
                </dd>
              </div>
            </dl>
          </div>

          <dl className="mt-5 space-y-3 border-t border-white/10 pt-5 text-base md:text-sm">
            <div>
              <dt className="text-xs text-slate-400">{labels.addressLabel}</dt>
              <dd className="mt-1 flex min-w-0 items-start gap-2">
                <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.address}</span>
                <CopyButton
                  text={data.address}
                  copyLabel={labels.copy}
                  copiedLabel={labels.copied}
                  confirmMessage={risk || attribution ? labels.copyVerifyAddress : undefined}
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">{labels.nativeBalance}</dt>
              <dd className="mt-1 text-slate-100">
                {data.balance} {data.symbol}
                <span className="ml-2 text-xs text-slate-400">
                  {labels.rawValue}: {data.balanceRaw}
                </span>
                {nativeValue !== null && (
                  <span className="ml-2 text-xs text-slate-400">
                    {labels.value} {fmtUsd(nativeValue)}
                  </span>
                )}
              </dd>
            </div>
          </dl>
          {data.notes && data.notes.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-slate-400">
              {data.notes.map((note) => (
                <li key={note}>{translateChainNote(note, locale)}</li>
              ))}
            </ul>
          )}
          <SourceLine source={data.source} fetchedAt={data.fetchedAt} labels={labels} locale={locale} />
        </section>

        {/* 070：已知风险地址实体归属横幅，默认展开；红/玫瑰色边框，与上方
            琥珀色启发式框区分。位置在地址头下方、持仓上方。 */}
        {attribution && attributionCopy && (
          <section
            aria-label={labels.entityAttributionTitle}
            className="rounded-xl border border-rose-400/40 bg-rose-400/[0.07] px-4 py-3"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold text-rose-200 md:text-sm">{attributionCopy.title}</h2>
              <span className="shrink-0 text-xs text-rose-200/70">{labels.entityListNote}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-rose-100/90">{attributionCopy.body}</p>
            {attributionCopy.showEvaluationLink && (
              <p className="mt-2">
                <Link
                  href={`/${locale}/platform/htx`}
                  className="text-sm font-medium text-rose-200 underline hover:text-rose-100"
                >
                  {labels.entityViewEvaluation}
                </Link>
              </p>
            )}
          </section>
        )}

        {/* P1 E-4：疑似垃圾币/投毒标记，默认折叠；判定规则见 lib/chains/risks.ts。 */}
        {risk && (
          <details className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-base font-semibold text-amber-200 md:text-sm [&::-webkit-details-marker]:hidden">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block shrink-0 align-[-1px]"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg> {labels.spamWarningTitle} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block shrink-0 align-[-1px]"><path d="m9 6 6 6-6 6" /></svg>
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-amber-100/90">
              {risk.signals.map((s) => (
                <li key={s.key}>
                  {s.key === 'spamToken'
                    ? fmtTemplate(labels.spamSignalSpamToken, { detail: s.detail })
                    : s.key === 'dust'
                      ? fmtTemplate(labels.spamSignalDust, { detail: s.detail })
                      : fmtTemplate(labels.spamSignalSimilarSenders, { detail: s.detail })}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs leading-relaxed text-amber-100/70">{labels.spamWarningNote}</p>
          </details>
        )}

        {/* 持仓：原生币 + 各代币，可排序/搜索/分页（P2-D E-6，客户端面板）。 */}
        <section className="card">
          <h2 className="text-base font-semibold text-slate-100">
            {labels.holdings} ({1 + data.tokens.length})
          </h2>
          <HoldingsPanel entries={holdingEntries} labels={labels} />
          {data.tokens.length === 0 && (
            <p className="mt-2 text-base text-slate-400 md:text-sm">
              {labels.holdingsEmpty}
              <span className="ml-2 text-xs">{translateChainNote(meta.tokenSupportNote, locale)}</span>
            </p>
          )}
        </section>

        {/* P2-D E-6：链原生资源（如 TRON Energy/Bandwidth、质押/投票）。
            AddressInfo20 未携带该类字段，适配器亦未返回：如实写“不提供”，
            不拿余额或交易数冒充，待适配器层补字段后再接线。 */}
        <section className="card">
          <h2 className="text-base font-semibold text-slate-100">{labels.sectionResources}</h2>
          <p className="mt-2 text-base text-slate-400 md:text-sm">{labels.noData}</p>
          <p className="mt-1 text-xs text-slate-400">{labels.resourcesUnavailable}</p>
        </section>

        {/* 三页签：交易 / 代币转账 / 代币余额 */}
        <section className="card">
          <div className="flex gap-1 overflow-x-auto border-b border-white/10" role="tablist">
            {(
              [
                { id: 'txs', label: labels.tabsTxs, count: data.txCount },
                { id: 'token', label: labels.tabsToken, count: data.tokenTxCount },
                { id: 'balances', label: labels.tabsBalances, count: data.tokens.length },
              ] as const
            ).map((t) => (
              <Link
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                href={resultHref(locale, { ...query, tab: t.id, page: 1 })}
                className={`inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-4 py-2.5 text-base font-medium transition md:text-sm ${
                  tab === t.id
                    ? 'border-violet-400 text-violet-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
                {t.count !== null && t.count !== undefined && (
                  <span className="ml-1.5 rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-300">{t.count}</span>
                )}
              </Link>
            ))}
          </div>

          {tab === 'balances' ? (
            <div className="mt-2">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="py-2 pr-3 font-medium">{labels.token}</th>
                      <th className="py-2 pr-3 font-medium">{labels.balance}</th>
                      <th className="py-2 pr-3 font-medium">{labels.value}</th>
                      <th className="py-2 font-medium">{labels.share}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-white/5">
                      <td className="py-3 pr-3 font-medium text-slate-100">{data.symbol}</td>
                      <td className="py-3 pr-3 font-mono text-slate-100">
                        {data.balance} {data.symbol}
                      </td>
                      <td className="py-3 pr-3 text-slate-100">
                        {nativeValue !== null ? fmtUsd(nativeValue) : labels.noQuote}
                      </td>
                      <td className="py-3 text-slate-300">
                        {nativeShare !== null ? `${(nativeShare * 100).toFixed(2)}%` : '—'}
                      </td>
                    </tr>
                    {data.tokens.map((t: TokenBalance, i: number) => (
                      <tr key={t.contractAddress ?? t.symbol ?? `token-${i}`} className="border-b border-white/5 align-top">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-100">
                            {t.symbol ?? (t.contractAddress ? truncateMiddle(t.contractAddress) : labels.noData)}
                          </div>
                          {t.name && <div className="text-xs text-slate-400">{t.name}</div>}
                          {t.contractAddress && (
                            <div className="break-all font-mono text-xs text-slate-400" title={t.contractAddress}>
                              {truncateMiddle(t.contractAddress)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 font-mono text-slate-100">
                          {t.balance} {t.symbol ?? ''}
                          <div className="text-xs text-slate-400">
                            {labels.rawValue}: {t.balanceRaw}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-100">
                          {t.valueUsd !== null ? fmtUsd(t.valueUsd) : labels.noQuote}
                          {t.priceUsd !== null && (
                            <div className="text-xs text-slate-400">
                              {labels.unitPrice} {fmtUsd(t.priceUsd, 6)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-slate-300">
                          {t.share !== null ? `${(t.share * 100).toFixed(2)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.tokens.length === 0 && (
                <p className="mt-3 text-base text-slate-400 md:text-sm">
                  {labels.holdingsEmpty}
                  <span className="ml-2 text-xs">{translateChainNote(meta.tokenSupportNote, locale)}</span>
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={labels.token}>
                <Link
                  href={resultHref(locale, { ...query, page: 1, token: 'all' })}
                  className={`inline-flex min-h-11 items-center rounded-full border px-3 py-1 text-xs transition md:min-h-0 ${query.token === 'all' ? 'border-violet-400 bg-violet-500/90 text-white' : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30'}`}
                >
                  {labels.all}
                </Link>
                <Link
                  href={resultHref(locale, { ...query, page: 1, token: 'native' })}
                  className={`inline-flex min-h-11 items-center rounded-full border px-3 py-1 text-xs transition md:min-h-0 ${query.token === 'native' ? 'border-violet-400 bg-violet-500/90 text-white' : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30'}`}
                >
                  {labels.native}({data.symbol})
                </Link>
                {tokenOptions.map((sym) => (
                  <Link
                    key={sym}
                    href={resultHref(locale, { ...query, page: 1, token: sym })}
                    className={`inline-flex min-h-11 items-center rounded-full border px-3 py-1 text-xs transition md:min-h-0 ${query.token === sym ? 'border-violet-400 bg-violet-500/90 text-white' : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30'}`}
                  >
                    {sym}
                  </Link>
                ))}
              </div>

              <FilterForm locale={locale} query={query} labels={labels} scopeCount={scopeCount} />

              {displayTxs.length === 0 ? (
                <p className="mt-4 text-base text-slate-400 md:text-sm">
                  {data.notSupported?.includes('tx-list')
                    ? labels.txListUnavailable
                    : query.token !== 'all'
                      ? labels.noTxToken
                      : labels.noTx}
                </p>
              ) : (
                <TxTable txs={displayTxs} locale={locale} query={query} symbol={data.symbol} labels={labels} />
              )}

              {/* P1 E-5：累计“加载更多”替代上一页/下一页（服务端累计返回
                  第 1..N 页）；总数、条数、筛选范围见上方统一文案；CSV
                  导出在筛选行（与当前页码/筛选一致，见 exportHref）。 */}
              <div className="mt-5 flex flex-wrap items-center gap-3 text-base md:text-sm">
                <span className="text-slate-300">{showTotal}</span>
                {/* 页脚只写当前页码，不写“/ N”：N 是后台分页上限（默认 10 页），
                    不是总页数；旧写法“第 1 页 / 10”与首屏 25 条先览互相矛盾
                    （2026-11-30 缺陷修复）。分页上限仍由 pageLimitNote 在
                    触顶时说明。 */}
                {displayTxs.length > 0 && (
                  <span className="text-slate-300">
                    {fmtTemplate(labels.page, { page: String(query.page) })}
                  </span>
                )}
                {activeTruncated && (
                  <span className="text-xs text-slate-400">
                    {fmtTemplate(labels.filterScanLimited, { count: String(activeScannedCount) })}
                  </span>
                )}
                {query.page >= maxPages && activeHasMore && (
                  <span className="text-xs text-slate-400">
                    {fmtTemplate(labels.pageLimitNote, { pages: String(maxPages), count: String(maxPages * 10) })}
                  </span>
                )}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {/* P2-D E-6：先览模式下给 View all 入口（跳到第 3 累计页，
                      一次载入 30 笔进全量模式）；已无更多时不渲染。 */}
                  {isPreview &&
                    ((activeTotal !== null && activeTotal > displayTxs.length) || activeHasMore) &&
                    Math.min(3, maxPages) > 1 && (
                      <Link
                        href={resultHref(locale, { ...query, page: Math.min(3, maxPages) })}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-violet-500/90 px-4 py-1.5 font-semibold text-white transition hover:bg-violet-400"
                      >
                        {labels.viewAllTx}
                      </Link>
                    )}
                  {query.page > 1 && (
                    <Link
                      href={resultHref(locale, { ...query, page: 1 })}
                      className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 px-4 py-1.5 text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                    >
                      {labels.showLess}
                    </Link>
                  )}
                  {activeHasMore && query.page < maxPages ? (
                    <Link
                      href={resultHref(locale, { ...query, page: query.page + 1 })}
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-violet-500/90 px-4 py-1.5 font-semibold text-white transition hover:bg-violet-400"
                    >
                      {labels.loadMore}
                    </Link>
                  ) : (
                    activeTxs.length > 0 && <span className="text-xs text-slate-400">{labels.allShown}</span>
                  )}
                </span>
              </div>
              {activeTxs.length > 0 && (
                <p className="mt-2 text-xs text-slate-400">
                  {fmtTemplate(labels.csvScopeNote, { count: String(displayTxs.length) })}
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {hasAd && (
        <aside aria-label="AdSlot A">
          <AdSlot slot="A" locale={locale} />
        </aside>
      )}
    </div>
  );
}
