/**
 * 区块链浏览器首页（Server Component，不用 useState）。
 * 以一个统一搜索框为核心；五链卡片各带一个真实示例地址。
 * 说明：原任务要求搜索框提交到 /{locale}/explorer/search，但该路由
 * 与结果页路由冲突，故按任务第 10 项改为提交到 /{locale}/explorer/result。
 */
import Link from 'next/link';
import { CHAINS, CHAIN_IDS, type ChainId } from '@/lib/blockchain/types';

const EXAMPLES: Record<ChainId, { query: string; label: string }> = {
  btc: {
    query: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
    label: '比特币创世地址',
  },
  eth: {
    query: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
    label: '示例：Vitalik 地址',
  },
  tron: {
    query: 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb',
    label: '示例：Binance 热钱包地址',
  },
  bsc: {
    query: '0x000000000000000000000000000000000000dEaD',
    label: '示例：黑洞地址（销毁地址）',
  },
  solana: {
    query: '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM',
    label: '示例：Solana 程序地址',
  },
};

export default async function ExplorerPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-bold">区块链浏览器</h1>
      <p className="mt-2 text-sm opacity-80">
        支持 BTC、ETH、TRON、BSC、Solana。输入钱包地址、交易哈希/签名、区块高度或 Token
        合约地址，自动识别链与查询类型；存在歧义时由你选择链。
      </p>

      <form action={`/${locale}/explorer/result`} method="get" className="mt-6 flex gap-2">
        <label htmlFor="explorer-q" className="sr-only">
          搜索地址、交易哈希、区块高度或 Token 合约
        </label>
        <input
          id="explorer-q"
          name="q"
          type="search"
          required
          dir="ltr"
          placeholder="地址 / 交易哈希 / 区块高度 / Token 合约地址"
          className="ltr-field min-w-0 flex-1 rounded-md border px-4 py-3"
        />
        <button type="submit" className="rounded-md bg-blue-600 px-5 py-3 font-medium text-white">
          搜索
        </button>
      </form>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="支持的链">
        {CHAIN_IDS.map((id) => {
          const chain = CHAINS[id];
          const example = EXAMPLES[id];
          return (
            <article key={id} className="rounded-lg border p-5">
              <h2 className="text-lg font-semibold">
                {chain.name} <span className="text-sm opacity-70">({chain.symbol})</span>
              </h2>
              <p className="mt-1 text-sm opacity-80">{chain.description}</p>
              <p className="mt-2 text-xs opacity-70">数据源：{chain.source}</p>
              <Link
                href={`/${locale}/explorer/result?q=${encodeURIComponent(example.query)}&chain=${id}&type=address`}
                className="mt-3 inline-block rounded-md border px-3 py-1.5 text-sm"
              >
                试一试：{example.label}
              </Link>
            </article>
          );
        })}
      </section>

      <p className="mt-8 text-xs opacity-70">
        数据说明：全部结果为实时链上数据，每条结果均标注数据来源与更新时间；不使用模拟数据。
        本浏览器只做你主动发起的查询，不提供钱包监控、余额提醒、交易监听或 Webhook。
      </p>
    </main>
  );
}
