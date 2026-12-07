/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。
 * P2-D E-9：按 Etherscan 代币页 / Solscan 同名提示补齐——合约 / 精度 /
 * 供应量 / 持有人数 / 转账记录 / 价格与市值（注明来源）+ 同名代币风险
 * 提示（以合约/mint 地址为准）。TokenInfo20 未携带价格、市值与转账
 * 记录（适配器明确注记“本浏览器不提供价格数据”“持有人数需接索引
 * 数据源”），这些行如实标“不提供”，不拿原生币价或别链数据冒充；
 * 持有人数上游为 null 时同样显示“不提供”（失败态≠真实零值）。 */
import CopyButton from '../CopyButton';
import type { TokenInfo20 } from '@/lib/chains/types';
import { translateChainNote } from '@/lib/chains/notes-i18n';
import type { ResultLabels } from './types';
import { fmtTemplate } from './utils';
import { SourceLine } from './SourceLine';

export function TokenResult({ data, labels, locale }: { data: TokenInfo20; labels: ResultLabels; locale: string }) {
  return (
    <section className="card">
      <h2 className="text-base font-semibold text-slate-100">{labels.tokenDetail}</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-xs text-slate-400">{labels.name}</dt>
          <dd className="mt-1 text-slate-100">{data.name ?? labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.symbol}</dt>
          <dd className="mt-1 text-slate-100">{data.symbol ?? labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.tokenStandard}</dt>
          <dd className="mt-1 text-slate-100">{data.standard ?? labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.contract}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.contractAddress}</span>
            <CopyButton text={data.contractAddress} copyLabel={labels.copy} copiedLabel={labels.copied} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.decimals}</dt>
          <dd className="mt-1 text-slate-100">{data.decimals === null ? labels.noData : data.decimals}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.supply}</dt>
          <dd className="mt-1 text-slate-100">
            {data.totalSupply === null ? labels.noData : data.totalSupply}
            {data.totalSupplyRaw !== null && (
              <span className="ml-2 text-xs text-slate-400">
                {labels.rawValue}: {data.totalSupplyRaw}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.holders}</dt>
          <dd className="mt-1 text-slate-100">{data.holders === null ? labels.noData : data.holders}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.tokenPrice}</dt>
          <dd className="mt-1 text-slate-100">
            {labels.noData}
            <span className="ml-2 text-xs text-slate-400">
              {labels.priceSource}: {labels.noData}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.marketCap}</dt>
          <dd className="mt-1 text-slate-100">
            {labels.noData}
            <span className="ml-2 text-xs text-slate-400">{labels.tokenPriceUnavailable}</span>
          </dd>
        </div>
      </dl>

      {/* 同名代币风险：以合约/mint 地址为准，名称/符号不可单独作为凭证。 */}
      <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3">
        <p className="text-sm font-semibold text-amber-200"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-1 inline-block shrink-0 align-[-1px]"><path d="M21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>{labels.sameNameWarningTitle}</p>
        <p className="mt-1 break-all text-xs leading-relaxed text-amber-100/90">
          {fmtTemplate(labels.sameNameWarningBody, { contract: data.contractAddress })}
        </p>
      </div>

      {/* 转账记录：TokenInfo20 未携带转账列表；如实写“不提供”，不编造条数。 */}
      <div className="mt-5 border-t border-white/10 pt-4">
        <h3 className="text-sm font-semibold text-slate-100">{labels.tokenTransfers}</h3>
        <p className="mt-2 text-sm text-slate-400">{labels.tokenTransfersUnavailable}</p>
      </div>
      {data.notes?.map((note) => (
        <p key={note} className="mt-3 text-xs text-slate-400">
          {translateChainNote(note, locale)}
        </p>
      ))}
      <SourceLine source={data.source} fetchedAt={data.fetchedAt} labels={labels} locale={locale} />
    </section>
  );
}
