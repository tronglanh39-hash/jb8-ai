/**
 * GET /api/blockchain/chains
 * 返回五链列表与各链配置来源。只返回“是否已配置 key”的布尔值，
 * 绝不返回任何密钥或密钥本身。
 */
import { NextResponse } from 'next/server';
import { CHAINS, CHAIN_IDS } from '@/lib/blockchain/types';

export async function GET() {
  const chains = CHAIN_IDS.map((id) => {
    const config = CHAINS[id];
    return {
      id: config.id,
      name: config.name,
      symbol: config.symbol,
      explorerUrl: config.explorerUrl,
      decimals: config.decimals,
      source: config.source,
      description: config.description,
      apiKeyConfigured:
        id === 'tron'
          ? Boolean(process.env.TRONGRID_API_KEY)
          : id === 'eth'
            ? Boolean(process.env.ETHERSCAN_API_KEY)
            : id === 'bsc'
              ? Boolean(process.env.BSCSCAN_API_KEY)
              : false,
      rpcEndpoint:
        id === 'eth'
          ? (process.env.ETH_RPC_URL ?? 'https://ethereum.publicnode.com')
          : id === 'bsc'
            ? (process.env.BSC_RPC_URL ?? 'https://bsc-dataseed.binance.org')
            : id === 'solana'
              ? (process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com')
              : undefined,
      apiBase:
        id === 'btc' ? 'https://blockstream.info/api' : id === 'tron' ? 'https://api.trongrid.io' : undefined,
    };
  });
  return NextResponse.json(
    { ok: true, chains },
    { headers: { 'Cache-Control': 'public, s-maxage=300' } },
  );
}
