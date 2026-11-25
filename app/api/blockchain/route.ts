/**
 * GET /api/blockchain?chain=btc&query=...&type=address|tx|token|block
 * 统一链上查询 API。type 缺省时用 detectQuery 推断；detect 出的链与 chain
 * 参数冲突时返回 400。成功与失败均返回 { ok } 信封。
 */
import { NextResponse } from 'next/server';
import { queryChain } from '@/lib/blockchain';
import { ChainError, detectQuery, isChainId, isQueryType } from '@/lib/blockchain/types';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
};

function errorResponse(message: string, code: string, status: number) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const chain = url.searchParams.get('chain') ?? '';
  const query = (url.searchParams.get('query') ?? '').trim();
  const typeParam = url.searchParams.get('type') ?? '';

  if (!isChainId(chain)) {
    return errorResponse('参数 chain 无效，须为 btc | eth | tron | bsc | solana。', 'INVALID_INPUT', 400);
  }
  if (!query) {
    return errorResponse('参数 query 不能为空。', 'INVALID_INPUT', 400);
  }
  if (typeParam && !isQueryType(typeParam)) {
    return errorResponse('参数 type 无效，须为 address | tx | token | block。', 'INVALID_INPUT', 400);
  }

  const detected = detectQuery(query);
  if (detected?.chain && detected.chain !== chain) {
    return errorResponse(
      `查询内容与链不匹配：该内容看起来属于 ${detected.chain}，而非 ${chain}。`,
      'CHAIN_MISMATCH',
      400,
    );
  }
  const type = typeParam || detected?.type;
  if (!type) {
    return errorResponse('无法识别查询类型，请显式传入 type=address|tx|token|block。', 'INVALID_INPUT', 400);
  }

  try {
    const data = await queryChain(chain, type, query);
    return NextResponse.json(
      {
        ok: true,
        chain,
        type,
        data,
        source: data.source,
        fetchedAt: data.fetchedAt,
      },
      { headers: CACHE_HEADERS },
    );
  } catch (error) {
    if (error instanceof ChainError) {
      const status = error.status === 400 || error.status === 404 ? error.status : 502;
      return errorResponse(error.message, error.code, status);
    }
    return errorResponse('上游查询失败，请稍后重试。', 'UPSTREAM_ERROR', 502);
  }
}
