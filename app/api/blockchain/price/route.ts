/**
 * GET /api/blockchain/price?ids=bitcoin,ethereum,solana
 * 行情报价：CoinGecko 主 + Binance 备（见 lib/chains/price.ts）。
 * 无报价的币种返回 null，前端显示“暂无报价”，绝不编造。
 * ids 为 CoinGecko id，多个用逗号分隔（最多 20 个）。
 */
import { NextResponse } from 'next/server';
import { getPrices } from '@/lib/chains/price';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const idsParam = (url.searchParams.get('ids') ?? '').trim();
  if (!idsParam) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_INPUT', message: '参数 ids 不能为空，如 ?ids=bitcoin,ethereum。' } },
      { status: 400 },
    );
  }
  const ids = [...new Set(idsParam.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 20);
  if (ids.length === 0) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_INPUT', message: '参数 ids 不能为空。' } },
      { status: 400 },
    );
  }
  try {
    const result = await getPrices(ids);
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } },
    );
  } catch (error) {
    console.error("[jb8 blockchain] 报价查询失败", error);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'UPSTREAM_ERROR',
          message: '报价查询失败，请稍后重试。',
        },
      },
      { status: 502 },
    );
  }
}
