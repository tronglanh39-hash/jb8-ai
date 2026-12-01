/**
 * GET /api/blockchain?chain=btc&query=...&type=address|tx|token|block&page=1&token=all
 * 统一链上查询 API（V3.8，21 链）。type 缺省时用 detectQuery20 推断；
 * detect 出的链与 chain 参数冲突时返回 400。成功与失败均返回 { ok } 信封。
 * 地址查询支持分页（page，1–3）与币种筛选（token：all | native | 代币符号），
 * 以及结果页筛选（from / to / status / minAmount / maxAmount / dateFrom / dateTo，
 * 2026-11-25 D 组新增；只作用于已加载的页内交易，TRON 日期另直通上游）。
 */
import { NextResponse } from 'next/server';
import { queryChain20 } from '@/lib/chains';
import { ChainError, detectQuery20, isChainId20, isQueryType20 } from '@/lib/chains/types';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
};

function errorResponse(message: string, code: string, status: number) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

function optionalNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const chain = url.searchParams.get('chain') ?? '';
  const query = (url.searchParams.get('query') ?? '').trim();
  const typeParam = url.searchParams.get('type') ?? '';
  const pageParam = Number(url.searchParams.get('page') ?? '1');
  const tokenParam = (url.searchParams.get('token') ?? 'all').trim() || 'all';
  const tabParam = (url.searchParams.get('tab') ?? '').trim() || undefined;
  const fromParam = (url.searchParams.get('from') ?? '').trim() || undefined;
  const toParam = (url.searchParams.get('to') ?? '').trim() || undefined;
  const statusParam = (url.searchParams.get('status') ?? '').trim() || undefined;
  const minAmountParam = optionalNumber(url.searchParams.get('minAmount'));
  const maxAmountParam = optionalNumber(url.searchParams.get('maxAmount'));
  const dateFromParam = (url.searchParams.get('dateFrom') ?? '').trim() || undefined;
  const dateToParam = (url.searchParams.get('dateTo') ?? '').trim() || undefined;

  if (!isChainId20(chain)) {
    return errorResponse(
      '参数 chain 无效，须为 20 条支持链之一（btc、eth、tron、bsc、solana、ton、arbitrum、optimism、polygon、base、avalanche、cosmos、sui、aptos、near、polkadot、litecoin、dogecoin、xrp、cardano、stellar）。',
      'INVALID_INPUT',
      400,
    );
  }
  if (!query) {
    return errorResponse('参数 query 不能为空。', 'INVALID_INPUT', 400);
  }
  if (typeParam && !isQueryType20(typeParam)) {
    return errorResponse('参数 type 无效，须为 address | tx | token | block。', 'INVALID_INPUT', 400);
  }
  if (!Number.isInteger(pageParam) || pageParam < 1 || pageParam > 3) {
    return errorResponse('参数 page 无效，须为 1–3 的整数。', 'INVALID_INPUT', 400);
  }

  const detected = detectQuery20(query);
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
    const data = await queryChain20(chain, type, query, {
      page: pageParam,
      token: tokenParam,
      tab: tabParam,
      from: fromParam,
      to: toParam,
      status: statusParam,
      minAmount: minAmountParam,
      maxAmount: maxAmountParam,
      dateFrom: dateFromParam,
      dateTo: dateToParam,
    });
    return NextResponse.json(
      {
        ok: true,
        chain,
        type,
        page: pageParam,
        token: tokenParam,
        data,
        source: data.source,
        fetchedAt: data.fetchedAt,
      },
      { headers: CACHE_HEADERS },
    );
  } catch (error) {
    if (error instanceof ChainError) {
      const status =
        error.status === 400 || error.status === 404 || error.status === 503 ? error.status : 502;
      return errorResponse(error.message, error.code, status);
    }
    return errorResponse('上游查询失败，请稍后重试。', 'UPSTREAM_ERROR', 502);
  }
}
