/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。
 * P2-D E-7：按 Tronscan / Snowtrace / Etherscan 对照补齐——Result + Status
 * 双字段置顶、确认数直接给数字（上游未提供时写“不提供”，绝不编造）、
 * 核心字段在上、Nonce / Position / Gas 明细 / 事件日志折叠进“更多详情”、
 * 时间相对与绝对 UTC 并列、代币转账列表。TxInfo20 未携带确认数 /
 * Nonce / Gas 明细 / 事件日志字段（lib/chains 只读，本包不改适配器），
 * 这些行如实标“不提供”，待适配器层补字段后再接线（见报告）。 */
import CopyButton from '../CopyButton';
import { CHAIN_METAS, type TxInfo20 } from '@/lib/chains/types';
import { translateChainNote } from '@/lib/chains/notes-i18n';
import type { ResultLabels } from './types';
import {
  formatRelativeTime,
  formatUtcAbsolute,
  truncateMiddle,
  txConfirmationState,
  txResultKind,
} from './utils';
import { SourceLine } from './SourceLine';

export function TxResult({ data, labels, locale }: { data: TxInfo20; labels: ResultLabels; locale: string }) {
  const resultKind = txResultKind(data.status);
  const confirmationState = txConfirmationState(data.status);
  const resultText =
    resultKind === 'success'
      ? labels.txResultSuccess
      : resultKind === 'failed'
        ? labels.txResultFailed
        : resultKind === 'pending'
          ? labels.txResultPending
          : labels.txResultUnknown;
  const statusText =
    confirmationState === 'confirmed'
      ? labels.statusConfirmed
      : confirmationState === 'unconfirmed'
        ? labels.statusUnconfirmed
        : labels.statusUnknown;
  // 相对时间的基准取 fetchedAt（稳定的服务端取数时间），不用 Date.now()
  //（ESLint react-hooks/purity 禁止 render 内调非纯函数）。
  const nowMs = Date.parse(data.fetchedAt);
  return (
    <section className="card">
      <h2 className="text-base font-semibold text-slate-100">{labels.txDetail}</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-xs text-slate-400">{labels.txHash}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.hash}</span>
            <CopyButton text={data.hash} copyLabel={labels.copy} copiedLabel={labels.copied} />
          </dd>
        </div>
        {/* Result + Status 双字段：成功/失败（+原因）与已确认/未确认分开表述。 */}
        <div>
          <dt className="text-xs text-slate-400">{labels.txResult}</dt>
          <dd className="mt-1 text-slate-100">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                resultKind === 'success'
                  ? 'bg-emerald-400/10 text-emerald-300'
                  : resultKind === 'failed'
                    ? 'bg-rose-400/10 text-rose-300'
                    : resultKind === 'pending'
                      ? 'bg-amber-400/10 text-amber-300'
                      : 'bg-white/10 text-slate-300'
              }`}
            >
              {resultText}
            </span>
            {resultKind === 'failed' && (
              <span className="ml-2 text-xs text-slate-400">{labels.txResultReasonUnavailable}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.status}</dt>
          <dd className="mt-1 text-slate-100">{statusText}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.confirmations}</dt>
          <dd className="mt-1 text-slate-100">
            {labels.noData}
            <span className="ml-2 text-xs text-slate-400">{labels.confirmationsUnavailable}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockHeight}</dt>
          <dd className="mt-1 text-slate-100">{data.blockHeight === null ? labels.pendingBlock : data.blockHeight}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.time}</dt>
          <dd className="mt-1 text-slate-100">
            {data.timestamp ? (
              <>
                <span>{formatRelativeTime(data.timestamp, nowMs, labels)}</span>
                <span className="ml-2 text-xs text-slate-400">({formatUtcAbsolute(data.timestamp)})</span>
              </>
            ) : (
              labels.noData
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.sender}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.from ?? labels.noData}</span>
            {data.from && <CopyButton text={data.from} copyLabel={labels.copy} copiedLabel={labels.copied} />}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.receiver}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.to ?? labels.noData}</span>
            {data.to && <CopyButton text={data.to} copyLabel={labels.copy} copiedLabel={labels.copied} />}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.amount}</dt>
          <dd className="mt-1 text-slate-100">
            {/* P1 E-3：Token 转账不回退显示原生币符号；符号缺失时显示合约/资产标识。 */}
            {data.isTokenTransfer ? (
              data.amount === null ? (
                data.amountRaw === null ? (
                  labels.noData
                ) : (
                  <span>
                    {data.amountRaw} <span className="text-xs text-slate-400">({labels.precisionUnavailable})</span>
                  </span>
                )
              ) : (
                `${data.amount} ${data.tokenSymbol ?? ''}`.trim()
              )
            ) : data.amount === null ? (
              labels.noData
            ) : (
              `${data.amount} ${CHAIN_METAS[data.chain].symbol}`
            )}
            {data.isTokenTransfer && data.tokenContract && (
              <span className="ml-2 break-all font-mono text-xs text-slate-400" title={data.tokenContract}>
                {truncateMiddle(data.tokenContract)}
              </span>
            )}
            {data.isTokenTransfer && <span className="ml-2 rounded-full bg-violet-400/10 px-2 py-0.5 text-xs text-violet-300">{labels.tokenTransfer}</span>}
            {data.amountRaw !== null && (
              <span className="ml-2 text-xs text-slate-400">
                {labels.rawValue}: {data.amountRaw}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.fee}</dt>
          <dd className="mt-1 text-slate-100">
            {data.fee === null ? labels.noData : `${data.fee} ${CHAIN_METAS[data.chain].symbol}`}
            {data.feeRaw !== null && (
              <span className="ml-2 text-xs text-slate-400">
                {labels.rawValue}: {data.feeRaw}
              </span>
            )}
          </dd>
        </div>
      </dl>

      {/* 代币转账列表：适配器只给出本笔是否为代币转账及单条转账信息，
          无全量转账明细；非代币转账交易如实写“不提供”，不编造空表。 */}
      <div className="mt-5 border-t border-white/10 pt-4">
        <h3 className="text-sm font-semibold text-slate-100">{labels.tokenTransfers}</h3>
        {data.isTokenTransfer ? (
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-xs text-slate-400">{labels.token}:</dt>
              <dd className="text-slate-100">
                {data.tokenSymbol ?? labels.noData}
                {data.amount !== null && <span className="ml-2 font-mono">{data.amount}</span>}
              </dd>
            </div>
            {data.tokenContract && (
              <div className="flex min-w-0 flex-wrap items-start gap-x-2">
                <dt className="text-xs text-slate-400">{labels.contract}:</dt>
                <dd className="flex min-w-0 items-start gap-2">
                  <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.tokenContract}</span>
                  <CopyButton text={data.tokenContract} copyLabel={labels.copy} copiedLabel={labels.copied} />
                </dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-slate-400">{labels.tokenTransfersUnavailable}</p>
        )}
      </div>

      {/* 更多详情：高级字段折叠在内；TxInfo20 未携带这些字段，全部如实标“不提供”。 */}
      <details className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <summary className="cursor-pointer list-none text-sm font-semibold text-slate-100 [&::-webkit-details-marker]:hidden">
          {labels.moreDetails} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block shrink-0 align-[-1px]"><path d="m9 6 6 6-6 6" /></svg>
        </summary>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-slate-400">{labels.txNonce}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.txPosition}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.gasLimit}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.gasUsed}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.gasPrice}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">{labels.eventLogs}</dt>
            <dd className="mt-1 text-slate-100">{labels.noData}</dd>
          </div>
        </dl>
      </details>
      {data.notes?.map((note) => (
        <p key={note} className="mt-3 text-xs text-slate-400">
          {translateChainNote(note, locale)}
        </p>
      ))}
      <SourceLine source={data.source} fetchedAt={data.fetchedAt} labels={labels} locale={locale} />
    </section>
  );
}
