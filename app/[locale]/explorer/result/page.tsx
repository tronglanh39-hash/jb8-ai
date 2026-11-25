/**
 * 浏览器结果页（Server Component）。
 * 读取 searchParams q（可选 chain / type 作消歧），调用 detectQuery + queryChain。
 * 歧义时显示选择链的链接；成功显示结果摘要；失败显示错误提示与重试链接。
 * 地址详情用两栏布局：左侧数据，右侧广告位 A（<AdSlot slot="A" />，Etherscan 风格，
 * 无广告时组件返回 null，不留空白容器，不遮挡数据）。
 */
import Link from 'next/link';
import AdSlot from '@/components/AdSlot';
import { queryChain, type QueryResult } from '@/lib/blockchain';
import {
  CHAINS,
  CHAIN_IDS,
  ChainError,
  detectQuery,
  isChainId,
  isQueryType,
  type AddressInfo,
  type BlockInfo,
  type ChainId,
  type QueryType,
  type TokenInfo,
  type TxInfo,
} from '@/lib/blockchain/types';

interface ResultPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; chain?: string; type?: string }>;
}

function resultHref(locale: string, q: string, chain: ChainId, type: QueryType): string {
  return `/${locale}/explorer/result?q=${encodeURIComponent(q)}&chain=${chain}&type=${type}`;
}

function explorerLink(chain: ChainId, type: QueryType, value: string): string {
  const base = CHAINS[chain].explorerUrl;
  if (chain === 'tron') {
    if (type === 'address' || type === 'token') return `${base}/#/address/${value}`;
    if (type === 'tx') return `${base}/#/transaction/${value}`;
    return `${base}/#/block/${value}`;
  }
  if (chain === 'solana') {
    if (type === 'address' || type === 'token') return `${base}/account/${value}`;
    if (type === 'tx') return `${base}/tx/${value}`;
    return `${base}/block/${value}`;
  }
  if (type === 'address' || type === 'token') return `${base}/address/${value}`;
  if (type === 'tx') return `${base}/tx/${value}`;
  return `${base}/block/${value}`;
}

/** 歧义输入的候选链：只列出该查询类型在技术上可能的链。 */
function candidateChains(type: QueryType, q: string): ChainId[] {
  if (type === 'address' && q.startsWith('0x')) return ['eth', 'bsc'];
  if (type === 'token') return ['eth', 'bsc', 'tron'];
  if (type === 'tx') return ['btc', 'eth', 'tron', 'bsc'];
  if (type === 'block') return [...CHAIN_IDS];
  return [...CHAIN_IDS];
}

function SourceLine({ source, fetchedAt }: { source: string; fetchedAt: string }) {
  return (
    <p className="mt-4 text-xs opacity-70">
      数据来源：{source} · 更新时间：{new Date(fetchedAt).toLocaleString()}
    </p>
  );
}

function AddressResult({ data, locale }: { data: AddressInfo; locale: string }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <section className="min-w-0 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">地址详情</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="opacity-70">地址</dt>
            <dd className="break-all font-mono">{data.address}</dd>
          </div>
          <div>
            <dt className="opacity-70">所属链</dt>
            <dd>
              {CHAINS[data.chain].name} ({data.symbol})
            </dd>
          </div>
          <div>
            <dt className="opacity-70">原生币余额</dt>
            <dd>
              {data.balance} {data.symbol}
              <span className="ml-2 text-xs opacity-70">原始值：{data.balanceRaw}</span>
            </dd>
          </div>
          <div>
            <dt className="opacity-70">交易数量</dt>
            <dd>{data.txCount === null ? '暂不可用（数据源未提供）' : data.txCount}</dd>
          </div>
        </dl>

        {data.notes && data.notes.length > 0 && (
          <ul className="mt-4 list-disc space-y-1 pl-5 text-xs opacity-80">
            {data.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}

        <h3 className="mt-6 font-semibold">最近交易</h3>
        {data.txs.length === 0 ? (
          <p className="mt-2 text-sm opacity-70">
            {data.notSupported?.includes('tx-list')
              ? '公开 RPC 不支持地址交易列表，未展示交易（余额为真实链上数据）。'
              : '暂无交易记录。'}
          </p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {data.txs.map((tx) => (
              <li key={tx.hash} className="rounded border p-3">
                <Link
                  href={resultHref(locale, tx.hash, data.chain, 'tx')}
                  className="break-all font-mono text-blue-600"
                >
                  {tx.hash}
                </Link>
                <p className="mt-1 text-xs opacity-80">
                  {tx.status === 'confirmed' ? '已确认' : tx.status === 'failed' ? '失败' : '待确认'}
                  {tx.blockHeight !== null && ` · 区块 ${tx.blockHeight}`}
                  {tx.timestamp && ` · ${new Date(tx.timestamp).toLocaleString()}`}
                  {tx.amount !== null && ` · ${tx.amount} ${data.symbol}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        <SourceLine source={data.source} fetchedAt={data.fetchedAt} />
      </section>

      <aside aria-label="广告位 A">
        <AdSlot slot="A" locale={locale} />
      </aside>
    </div>
  );
}

function TxResult({ data }: { data: TxInfo }) {
  return (
    <section className="rounded-lg border p-5">
      <h2 className="text-lg font-semibold">交易详情</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="opacity-70">交易哈希</dt>
          <dd className="break-all font-mono">{data.hash}</dd>
        </div>
        <div>
          <dt className="opacity-70">状态</dt>
          <dd>
            {data.status === 'confirmed'
              ? '已确认'
              : data.status === 'pending'
                ? '待确认'
                : data.status === 'failed'
                  ? '失败'
                  : '未知'}
          </dd>
        </div>
        <div>
          <dt className="opacity-70">区块高度</dt>
          <dd>{data.blockHeight === null ? '待上链' : data.blockHeight}</dd>
        </div>
        <div>
          <dt className="opacity-70">时间</dt>
          <dd>{data.timestamp ? new Date(data.timestamp).toLocaleString() : '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">发送方</dt>
          <dd className="break-all font-mono">{data.from ?? '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">接收方</dt>
          <dd className="break-all font-mono">{data.to ?? '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">金额</dt>
          <dd>{data.amount === null ? '—' : `${data.amount} ${CHAINS[data.chain].symbol}`}</dd>
        </div>
        <div>
          <dt className="opacity-70">手续费</dt>
          <dd>{data.fee === null ? '—' : `${data.fee} ${CHAINS[data.chain].symbol}`}</dd>
        </div>
      </dl>
      {data.notes?.map((note) => (
        <p key={note} className="mt-3 text-xs opacity-80">
          {note}
        </p>
      ))}
      <SourceLine source={data.source} fetchedAt={data.fetchedAt} />
    </section>
  );
}

function TokenResult({ data }: { data: TokenInfo }) {
  return (
    <section className="rounded-lg border p-5">
      <h2 className="text-lg font-semibold">Token 详情</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="opacity-70">名称</dt>
          <dd>{data.name ?? '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">符号</dt>
          <dd>{data.symbol ?? '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">合约地址</dt>
          <dd className="break-all font-mono">{data.contractAddress}</dd>
        </div>
        <div>
          <dt className="opacity-70">精度</dt>
          <dd>{data.decimals === null ? '—' : data.decimals}</dd>
        </div>
        <div>
          <dt className="opacity-70">供应量</dt>
          <dd>{data.totalSupply === null ? '暂不可用（数据源未提供）' : data.totalSupply}</dd>
        </div>
        <div>
          <dt className="opacity-70">持有人数</dt>
          <dd>{data.holders === null ? '暂不可用（数据源未提供）' : data.holders}</dd>
        </div>
      </dl>
      {data.notes?.map((note) => (
        <p key={note} className="mt-3 text-xs opacity-80">
          {note}
        </p>
      ))}
      <SourceLine source={data.source} fetchedAt={data.fetchedAt} />
    </section>
  );
}

function BlockResult({ data }: { data: BlockInfo }) {
  return (
    <section className="rounded-lg border p-5">
      <h2 className="text-lg font-semibold">区块详情</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="opacity-70">区块高度</dt>
          <dd>{data.height}</dd>
        </div>
        <div>
          <dt className="opacity-70">区块哈希</dt>
          <dd className="break-all font-mono">{data.hash ?? '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">时间</dt>
          <dd>{data.timestamp ? new Date(data.timestamp).toLocaleString() : '—'}</dd>
        </div>
        <div>
          <dt className="opacity-70">交易数量</dt>
          <dd>{data.txCount === null ? '暂不可用' : data.txCount}</dd>
        </div>
        {data.extra &&
          Object.entries(data.extra).map(([key, value]) => (
            <div key={key}>
              <dt className="opacity-70">{key}</dt>
              <dd className="break-all font-mono">{value === null ? '—' : String(value)}</dd>
            </div>
          ))}
      </dl>
      {data.notes?.map((note) => (
        <p key={note} className="mt-3 text-xs opacity-80">
          {note}
        </p>
      ))}
      <SourceLine source={data.source} fetchedAt={data.fetchedAt} />
    </section>
  );
}

export default async function ExplorerResultPage({ params, searchParams }: ResultPageProps) {
  const { locale } = await params;
  const { q: rawQ, chain: chainParam, type: typeParam } = await searchParams;
  const q = (rawQ ?? '').trim();
  const explorerHref = `/${locale}/explorer`;

  if (!q) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold">请输入查询内容</h1>
        <p className="mt-2 text-sm opacity-80">支持钱包地址、交易哈希/签名、区块高度、Token 合约地址。</p>
        <Link href={explorerHref} className="mt-4 inline-block text-blue-600">
          返回浏览器首页
        </Link>
      </main>
    );
  }

  const detected = detectQuery(q);
  const chain: ChainId | null = isChainId(chainParam) ? chainParam : (detected?.chain ?? null);
  const type: QueryType | null = isQueryType(typeParam) ? typeParam : (detected?.type ?? null);

  // 链有歧义（如 0x 地址分不清 ETH/BSC、纯数字区块高度）：让用户选择链
  if (!chain && type) {
    const candidates = candidateChains(type, q);
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold">请选择链</h1>
        <p className="mt-2 break-all text-sm opacity-80">
          查询内容 <span className="font-mono">{q}</span> 可能属于多条链，请选择一条链查看：
        </p>
        <ul className="mt-6 space-y-2">
          {candidates.map((c) => (
            <li key={c}>
              <Link
                href={resultHref(locale, q, c, type)}
                className="inline-block rounded-md border px-4 py-2 text-blue-600"
              >
                {CHAINS[c].name} ({CHAINS[c].symbol})
              </Link>
            </li>
          ))}
        </ul>
        <Link href={explorerHref} className="mt-6 inline-block text-sm opacity-80">
          返回浏览器首页
        </Link>
      </main>
    );
  }

  if (!chain || !type) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold">无法识别查询内容</h1>
        <p className="mt-2 break-all text-sm opacity-80">
          <span className="font-mono">{q}</span> 不是可识别的地址、交易哈希、区块高度或 Token 合约地址。
        </p>
        <Link href={explorerHref} className="mt-4 inline-block text-blue-600">
          返回浏览器首页重新搜索
        </Link>
      </main>
    );
  }

  let data: QueryResult;
  try {
    data = await queryChain(chain, type, q);
  } catch (error) {
    const message = error instanceof ChainError ? error.message : '上游查询失败，请稍后重试。';
    const retryHref = resultHref(locale, q, chain, type);
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold">查询失败</h1>
        <p className="mt-2 text-sm opacity-80">{message}</p>
        <div className="mt-4 flex gap-4">
          <Link href={retryHref} className="rounded-md bg-blue-600 px-4 py-2 text-white">
            重试
          </Link>
          <Link href={explorerHref} className="rounded-md border px-4 py-2">
            返回浏览器首页
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold">查询结果</h1>
      <p className="mt-2 break-all text-sm opacity-80">
        {CHAINS[chain].name} ·{' '}
        {type === 'address' ? '地址' : type === 'tx' ? '交易' : type === 'token' ? 'Token' : '区块'} ·{' '}
        <span className="font-mono">{q}</span>
      </p>
      <p className="mt-1 text-sm">
        <a
          href={explorerLink(chain, type, q)}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600"
        >
          在 {CHAINS[chain].source} 浏览器中查看 ↗
        </a>
      </p>

      <div className="mt-6">
        {type === 'address' && <AddressResult data={data as AddressInfo} locale={locale} />}
        {type === 'tx' && <TxResult data={data as TxInfo} />}
        {type === 'token' && <TokenResult data={data as TokenInfo} />}
        {type === 'block' && <BlockResult data={data as BlockInfo} />}
      </div>

      <Link href={explorerHref} className="mt-6 inline-block text-sm opacity-80">
        返回浏览器首页
      </Link>
    </main>
  );
}
