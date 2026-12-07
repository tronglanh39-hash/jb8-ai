/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。
 * P2-E E-14（2026-11-30）：390px 下交易列表改为单列卡片（md:hidden），
 * 桌面表格原样保留（hidden md:block）；字段内容与数据口径一律沿用 P2-D，
 * 只改移动端布局。卡片只放时间 / 收发 / 金额 / 状态（IN/OUT 徽章），
 * 哈希 / 类型 / 区块 / 收发方全值收进“更多详情”折叠；哈希 break-all
 * 换行 + 行内复制按钮；正文用 text-base（≥16px）。 */
import Link from 'next/link';
import CopyButton from '../CopyButton';
import ExplorerTime from '../ExplorerTime';
import type { TxSummary } from '@/lib/chains/types';
import type { ExplorerQuery, ResultLabels } from './types';
import { resultHref, statusLabel, truncateMiddle } from './utils';

function DirectionBadge({ tx, labels }: { tx: TxSummary; labels: ResultLabels }) {
  // 非转移类合约调用（质押/解质押/投票等）不显示 In/Out，只显示类型。
  if (tx.isTransfer === false) return <span className="text-slate-400">—</span>;
  if (tx.direction === 'in') {
    return <span className="inline-flex rounded-full bg-emerald-400/10 px-2 py-0.5 text-xs font-medium text-emerald-300">{labels.inbound}</span>;
  }
  if (tx.direction === 'out') {
    return <span className="inline-flex rounded-full bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300">{labels.outbound}</span>;
  }
  if (tx.direction === 'self') {
    return <span className="inline-flex rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-slate-300">{labels.directionSelf}</span>;
  }
  return <span className="inline-flex rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-slate-400">{labels.directionUnknown}</span>;
}

function TxTypeBadge({ tx, labels }: { tx: TxSummary; labels: ResultLabels }) {
  const type = tx.txType ?? (tx.isTokenTransfer ? labels.tokenTransfer : 'Transfer');
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tx.isTokenTransfer ? 'bg-violet-400/10 text-violet-300' : 'bg-white/10 text-slate-300'}`}>
      {type}
      {tx.isTokenTransfer && tx.tokenSymbol ? ` · ${tx.tokenSymbol}` : ''}
    </span>
  );
}

/** 金额单元格（桌面表与移动卡片共用同一口径，P1 E-3 不改动）：
    Token 转账绝不回退显示原生币符号；符号缺失时显示合约/资产标识
    （截断，title 为全值）；金额缺失（精度未知）时显示原值 + 精度缺失
    说明，不显示“—”。 */
function TxAmount({ tx, symbol, labels }: { tx: TxSummary; symbol: string; labels: ResultLabels }) {
  if (tx.isTokenTransfer) {
    return (
      <span>
        {tx.amount === null ? (
          tx.amountRaw === null ? (
            '—'
          ) : (
            <span title={labels.precisionUnavailable}>
              {tx.amountRaw}{" "}
              {/* 精度缺失说明可换行（2026-11-30 缺陷修复 §2）：旧写法整格
                  whitespace-nowrap，说明约 250px 单行把表撑出 868px 表区，
                  桌面横向滚动条；数值本身仍单行，说明另起一行换行显示。 */}
              <span className="block text-xs whitespace-normal text-slate-400">
                ({labels.precisionUnavailable})
              </span>
            </span>
          )
        ) : (
          `${tx.amount} ${tx.tokenSymbol ?? ''}`.trim()
        )}
        {tx.tokenSymbol === null && tx.tokenContract ? (
          <span className="block text-xs text-slate-400" title={tx.tokenContract}>
            {truncateMiddle(tx.tokenContract)}
          </span>
        ) : null}
      </span>
    );
  }
  return <span>{tx.amount === null ? '—' : `${tx.amount} ${symbol}`}</span>;
}

function txDetailHref(locale: string, query: ExplorerQuery, hash: string) {
  return resultHref(locale, { ...query, q: hash, type: 'tx', page: 1, token: 'all', tab: 'txs', from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' });
}

/** 移动端单笔卡片（<md）：标题行堆叠（时间 + 状态 + 方向徽章可换行，
    不截断）；正文 ≥16px；其余列进 <details>。 */
function TxCard({
  tx,
  locale,
  query,
  symbol,
  labels,
}: {
  tx: TxSummary;
  locale: string;
  query: ExplorerQuery;
  symbol: string;
  labels: ResultLabels;
}) {
  return (
    <article className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2">
        {tx.hash ? (
          <Link href={txDetailHref(locale, query, tx.hash)} className="min-w-0 text-base text-slate-200 hover:text-white">
            {tx.timestamp ? <ExplorerTime value={tx.timestamp} locale={locale} /> : labels.noData}
          </Link>
        ) : (
          <span className="min-w-0 text-base text-slate-200">
            {tx.timestamp ? <ExplorerTime value={tx.timestamp} locale={locale} /> : labels.noData}
          </span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <DirectionBadge tx={tx} labels={labels} />
          <span className="text-base text-slate-300">{statusLabel(tx.status, labels)}</span>
        </span>
      </div>
      <p className="mt-3 min-w-0 break-words font-mono text-base font-semibold text-slate-50">
        <TxAmount tx={tx} symbol={symbol} labels={labels} />
      </p>
      <p className="mt-2 min-w-0 text-base text-slate-300">
        <span className="text-xs text-slate-400">{labels.sender} </span>
        <span className="break-all font-mono">{tx.from ? truncateMiddle(tx.from, 6, 4) : labels.noData}</span>
        <span className="mx-1 text-slate-500" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        <span className="text-xs text-slate-400">{labels.receiver} </span>
        <span className="break-all font-mono">{tx.to ? truncateMiddle(tx.to, 6, 4) : labels.noData}</span>
      </p>
      <details className="mt-2 border-t border-white/5 pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 text-base font-medium text-slate-200 hover:text-white [&::-webkit-details-marker]:hidden">
          {labels.moreDetails} <span className="text-slate-400" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
        </summary>
        <dl className="space-y-3 pb-2 text-base">
          <div>
            <dt className="text-xs text-slate-400">{labels.txHash}</dt>
            <dd className="mt-1 flex min-w-0 items-start gap-2">
              {tx.hash ? (
                <Link href={txDetailHref(locale, query, tx.hash)} className="min-w-0 flex-1 break-all font-mono text-sky-300 hover:underline">
                  {tx.hash}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 text-slate-400">{labels.noHash}</span>
              )}
              {tx.hash ? <CopyButton text={tx.hash} copyLabel={labels.copy} copiedLabel={labels.copied} /> : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.txType}</dt>
            <dd className="mt-1">
              <TxTypeBadge tx={tx} labels={labels} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.block}</dt>
            <dd className="mt-1 font-mono text-slate-100">{tx.blockHeight === null ? '—' : tx.blockHeight}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.sender}</dt>
            <dd className="mt-1 break-all font-mono text-slate-100">{tx.from ?? labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.receiver}</dt>
            <dd className="mt-1 break-all font-mono text-slate-100">{tx.to ?? labels.noData}</dd>
          </div>
        </dl>
      </details>
    </article>
  );
}

/** 交易表（交易 / 代币转账两页签共用）：哈希、类型、区块、时间、发送方、接收方、方向、金额、状态。
 * 桌面端为完整表格；移动端为卡片列表（见 TxCard），不横向拖动。 */
export function TxTable({
  txs,
  locale,
  query,
  symbol,
  labels,
}: {
  txs: TxSummary[];
  locale: string;
  query: ExplorerQuery;
  symbol: string;
  labels: ResultLabels;
}) {
  return (
    <>
      <div className="mt-4 space-y-3 md:hidden">
        {txs.map((tx) => (
          <TxCard key={tx.hash || `${tx.timestamp}-${tx.from}`} tx={tx} locale={locale} query={query} symbol={symbol} labels={labels} />
        ))}
      </div>
      <div className="mt-4 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[840px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 pr-3 font-medium">{labels.txHash}</th>
              <th className="py-2 pr-3 font-medium">{labels.txType}</th>
              <th className="hidden py-2 pr-3 font-medium lg:table-cell">{labels.block}</th>
              <th className="py-2 pr-3 font-medium">{labels.time}</th>
              <th className="py-2 pr-3 font-medium">{labels.sender}</th>
              <th className="py-2 pr-3 font-medium">{labels.receiver}</th>
              <th className="py-2 pr-3 font-medium">{labels.direction}</th>
              <th className="py-2 pr-3 font-medium">{labels.amount}</th>
              <th className="py-2 font-medium">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {txs.map((tx) => (
              <tr key={tx.hash || `${tx.timestamp}-${tx.from}`} className="border-b border-white/5 align-top hover:bg-white/[0.03]">
                <td className="py-3 pr-3 font-mono text-[13px]">
                  {tx.hash ? (
                    <Link
                      href={txDetailHref(locale, query, tx.hash)}
                      className="text-sky-300 hover:underline"
                      title={tx.hash}
                    >
                      {truncateMiddle(tx.hash, 8, 6)}
                    </Link>
                  ) : (
                    <span className="text-slate-400">{labels.noHash}</span>
                  )}
                </td>
                <td className="py-3 pr-3">
                  <TxTypeBadge tx={tx} labels={labels} />
                </td>
                <td className="hidden py-3 pr-3 font-mono text-slate-300 lg:table-cell">
                  {tx.blockHeight === null ? '—' : tx.blockHeight}
                </td>
                <td className="py-3 pr-3 text-slate-300">
                  {tx.timestamp ? <ExplorerTime value={tx.timestamp} locale={locale} /> : labels.noData}
                </td>
                <td className="py-3 pr-3 font-mono text-[13px] text-slate-300" title={tx.from ?? ''}>
                  {tx.from ? truncateMiddle(tx.from, 6, 4) : labels.noData}
                </td>
                <td className="py-3 pr-3 font-mono text-[13px] text-slate-300" title={tx.to ?? ''}>
                  {tx.to ? truncateMiddle(tx.to, 6, 4) : labels.noData}
                </td>
                <td className="py-3 pr-3">
                  <DirectionBadge tx={tx} labels={labels} />
                </td>
                <td className="whitespace-nowrap py-3 pr-3 font-mono text-slate-100">
                  <TxAmount tx={tx} symbol={symbol} labels={labels} />
                </td>
                <td className="whitespace-nowrap py-3 text-slate-300">{statusLabel(tx.status, labels)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
