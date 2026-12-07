/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。
 * P2-D E-8：按 Etherscan / BscScan 区块详情补齐——高度 / 状态 / 时间
 * （相对+绝对 UTC）/ 交易数 / 大小 / Gas 用量与上限 / 出块方或验证者 /
 * 奖励 / 哈希链（哈希 + 父哈希）+ 交易列表。BlockInfo20 只携带
 * height / hash / timestamp / txCount / extra（各链 extra 键不同：
 * EVM 仅 miner；UTXO 有 size/weight/merkleRoot；TON 有 workchain/shard/
 * version；Stellar 有 operationCount；XRP 有 totalCoins），未提供的
 * 字段（状态、Gas 用量/上限、奖励、父哈希、交易列表）如实标“不提供”，
 * 不拿别链数据冒充，待适配器层补字段后再接线（见报告）。 */
import Link from 'next/link';
import CopyButton from '../CopyButton';
import ExplorerTime from '../ExplorerTime';
import { CHAIN_METAS, type BlockInfo20, type ChainId20 } from '@/lib/chains/types';
import { translateChainNote } from '@/lib/chains/notes-i18n';
import type { ResultLabels } from './types';
import type { ExplorerQuery } from './types';
import { formatRelativeTime, resultHref } from './utils';
import { SourceLine } from './SourceLine';

export function BlockResult({
  data,
  labels,
  locale,
  query,
  enabledChains,
}: {
  data: BlockInfo20;
  labels: ResultLabels;
  locale: string;
  /** 当前查询（切链时保留 q，重置分页与筛选）。 */
  query: ExplorerQuery;
  enabledChains: (typeof CHAIN_METAS)[ChainId20][];
}) {
  const extra = data.extra ?? {};
  // 已提为命名行的 extra 键（miner→出块方，size→大小），其余键在下方原样列出。
  const knownKeys = new Set(['miner', 'size']);
  const otherExtra = Object.entries(extra).filter(([key]) => !knownKeys.has(key));
  // 相对时间的基准取 fetchedAt（稳定的服务端取数时间），不用 Date.now()
  //（ESLint react-hooks/purity 禁止 render 内调非纯函数）。
  const nowMs = Date.parse(data.fetchedAt);
  return (
    <section className="card">
      {/* 链切换（自动识别需求 5：区块高度默认用上次所选链，结果页可切换；
          区块高度各链通用，全部启用链均可点，与地址页同款移动端下拉 +
          桌面端 chips 行）。 */}
      <details className="mb-5 md:hidden">
        <summary
          aria-label={labels.switchChain}
          className="flex min-h-11 w-full cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-base text-slate-100 [&::-webkit-details-marker]:hidden"
        >
          <span className="min-w-0 truncate">
            {CHAIN_METAS[data.chain].name} ({CHAIN_METAS[data.chain].symbol})
          </span>
          <span className="shrink-0 text-slate-400" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
        </summary>
        <ul className="mt-2 space-y-1 rounded-xl border border-white/10 bg-white/[0.03] p-2">
          {enabledChains.map((m) => (
            <li key={m.id}>
              <Link
                href={resultHref(locale, { ...query, chain: m.id, type: 'block', page: 1, token: 'all', tab: 'txs', from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' })}
                className={`flex min-h-11 items-center rounded-lg px-3 text-base transition ${
                  m.id === data.chain
                    ? 'bg-violet-500/90 font-semibold text-white'
                    : 'text-slate-200 hover:bg-white/5'
                }`}
              >
                {m.name}
              </Link>
            </li>
          ))}
        </ul>
      </details>
      <div className="mb-5 hidden flex-wrap items-center gap-2 md:flex" role="group" aria-label={labels.switchChain}>
        <span className="text-sm text-slate-400">{labels.switchChain}: </span>
        {enabledChains.map((m) => (
          <Link
            key={m.id}
            href={resultHref(locale, { ...query, chain: m.id, type: 'block', page: 1, token: 'all', tab: 'txs', from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' })}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              m.id === data.chain
                ? 'border-violet-400 bg-violet-500/90 text-white'
                : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:bg-white/5'
            }`}
          >
            {m.name}
          </Link>
        ))}
      </div>
      <h2 className="text-base font-semibold text-slate-100">{labels.blockDetail}</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-xs text-slate-400">{labels.blockHeight}</dt>
          <dd className="mt-1 text-slate-100">{data.height}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockStatus}</dt>
          <dd className="mt-1 text-slate-100">{labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.time}</dt>
          <dd className="mt-1 text-slate-100">
            {data.timestamp ? (
              <>
                <span>{formatRelativeTime(data.timestamp, nowMs, labels)}</span>
                <span className="ml-2 text-xs text-slate-400">(<ExplorerTime value={data.timestamp} locale={locale} />)</span>
              </>
            ) : (
              labels.noData
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.txCountLabel}</dt>
          <dd className="mt-1 text-slate-100">{data.txCount === null ? labels.noData : data.txCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockSize}</dt>
          <dd className="mt-1 text-slate-100">
            {extra.size === undefined || extra.size === null ? labels.noData : `${extra.size} bytes`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockGasUsed}</dt>
          <dd className="mt-1 text-slate-100">{labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockGasLimit}</dt>
          <dd className="mt-1 text-slate-100">{labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockProducer}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            {extra.miner === undefined || extra.miner === null ? (
              <span className="text-slate-100">{labels.noData}</span>
            ) : (
              <>
                <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{String(extra.miner)}</span>
                <CopyButton text={String(extra.miner)} copyLabel={labels.copy} copiedLabel={labels.copied} />
              </>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockReward}</dt>
          <dd className="mt-1 text-slate-100">{labels.noData}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.blockHash}</dt>
          <dd className="mt-1 flex min-w-0 items-start gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-slate-100">{data.hash ?? labels.noData}</span>
            {data.hash && <CopyButton text={data.hash} copyLabel={labels.copy} copiedLabel={labels.copied} />}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">{labels.parentHash}</dt>
          <dd className="mt-1 text-slate-100">{labels.noData}</dd>
        </div>
        {otherExtra.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-slate-400">{key}</dt>
            <dd className="mt-1 break-all font-mono text-slate-100">{value === null ? labels.noData : String(value)}</dd>
          </div>
        ))}
      </dl>

      {/* 区块交易列表：BlockInfo20 未携带交易，适配器 getBlock 也不返回
          交易列表；如实写“不提供”，不编造条数或哈希。 */}
      <div className="mt-5 border-t border-white/10 pt-4">
        <h3 className="text-sm font-semibold text-slate-100">{labels.blockTxList}</h3>
        <p className="mt-2 text-sm text-slate-400">{labels.blockTxListUnavailable}</p>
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
