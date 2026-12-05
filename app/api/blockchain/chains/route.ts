/**
 * GET /api/blockchain/chains
 * 返回 21 链列表。只返回链的公开信息与启用状态，
 * 不返回任何密钥、密钥名或密钥配置状态。RPC 端点优先取 D1 browser_chains
 * （有绑定时），无绑定时回落到内置默认值；status='disabled' 的链
 * 前端选择器不显示。数据源与限速同样 D1 优先（迁移 067 的 data_source /
 * rate_limit_per_min 列），NULL 时回落到代码配置。
 */
import { NextResponse } from 'next/server';
import { getChainConfig, RATE_LIMIT_PER_MIN } from '@/lib/chains/config';
import { CHAIN_IDS20, CHAIN_METAS, type ChainId20 } from '@/lib/chains/types';
import { getDb } from '@/lib/d1';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const chains = await Promise.all(
    CHAIN_IDS20.map(async (id: ChainId20) => {
      const meta = CHAIN_METAS[id];
      const rpc = await getChainConfig(id).catch(() => null);
      return {
        id: meta.id,
        name: meta.name,
        symbol: meta.symbol,
        explorerUrl: meta.explorerUrl,
        decimals: meta.decimals,
        source: rpc?.dataSource ?? meta.source,
        description: meta.description,
        batch: meta.batch,
        coingeckoId: meta.coingeckoId,
        tokenSupport: meta.tokenSupport,
        tokenSupportNote: meta.tokenSupportNote,
        status: rpc?.status ?? 'active',
        configSource: db ? (rpc?.configSource ?? 'default') : 'default',
        /** 首选端点（向后兼容旧字段）。 */
        rpcEndpoint: rpc?.urls[0],
        /** 全部候选端点（按尝试顺序）。 */
        rpcEndpoints: rpc?.urls ?? [],
        timeoutMs: rpc?.timeoutMs ?? 8000,
        /** 速率限制（次/分钟，D1 优先，NULL 时代码默认）。 */
        rateLimitPerMin: rpc?.rateLimitPerMin ?? RATE_LIMIT_PER_MIN[id],
        exampleAddress: meta.exampleAddress,
      };
    }),
  );
  return NextResponse.json(
    { ok: true, chains, dbConnected: db !== null },
    { headers: { 'Cache-Control': 'public, s-maxage=300' } },
  );
}
