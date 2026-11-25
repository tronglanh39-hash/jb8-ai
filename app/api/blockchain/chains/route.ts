/**
 * GET /api/blockchain/chains
 * 返回五链列表与各链配置来源。只返回“是否已配置 key”的布尔值，
 * 绝不返回任何密钥或密钥本身。RPC 端点优先取 D1 browser_chains
 *（有绑定时），无绑定时回落到环境变量 / 内置默认值。
 */
import { NextResponse } from 'next/server';
import { getChainRpcConfig } from '@/lib/blockchain/config';
import { CHAINS, CHAIN_IDS, type ChainId } from '@/lib/blockchain/types';
import { getDb } from '@/lib/d1';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const chains = await Promise.all(
    CHAIN_IDS.map(async (id: ChainId) => {
      const config = CHAINS[id];
      const rpc = await getChainRpcConfig(id).catch(() => null);
      return {
        id: config.id,
        name: config.name,
        symbol: config.symbol,
        explorerUrl: config.explorerUrl,
        decimals: config.decimals,
        source: config.source,
        description: config.description,
        status: rpc?.status ?? 'active',
        configSource: db ? (rpc?.configSource ?? 'default') : 'default',
        apiKeyConfigured:
          id === 'tron'
            ? Boolean(process.env.TRONGRID_API_KEY)
            : id === 'eth'
              ? Boolean(process.env.ETHERSCAN_API_KEY)
              : id === 'bsc'
                ? Boolean(process.env.BSCSCAN_API_KEY)
                : false,
        /** 首选端点（向后兼容旧字段）。 */
        rpcEndpoint: rpc?.urls[0],
        /** 全部候选端点（按尝试顺序；Solana 为 publicnode → ankr → mainnet-beta）。 */
        rpcEndpoints: rpc?.urls ?? [],
        timeoutMs: rpc?.timeoutMs ?? 8000,
        apiBase:
          id === 'btc' ? 'https://blockstream.info/api' : id === 'tron' ? 'https://api.trongrid.io' : undefined,
      };
    }),
  );
  return NextResponse.json(
    { ok: true, chains, dbConnected: db !== null },
    { headers: { 'Cache-Control': 'public, s-maxage=300' } },
  );
}
