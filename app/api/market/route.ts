import { NextResponse } from "next/server";
import { getMarketSnapshot, getMarketConfig } from "@/lib/market";
import { getDb } from "@/lib/d1";

/**
 * GET /api/market — 主流币实时行情（A 组，V3.8 §6 / V3.7 §3.4；2026-11-25 质量审计修订）。
 * 取数逻辑见 lib/market.ts（与首页首屏直出共用）；本路由只做 HTTP 薄封装。
 * ?all=1 展开后台配置的展开清单，否则默认清单（后台未配时为 BTC、ETH、SOL、TRX、BNB、TON）。
 * 服务端缓存与边缘缓存时长取后台刷新间隔（默认 30 秒），失败时返回 price:null 的条目，
 * 前台显示“暂无报价”，绝不编造价格。
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const expanded = sp.get("all") === "1";
  const config = await getMarketConfig(getDb());
  const snapshot = await getMarketSnapshot(expanded, config);
  const s = config.refreshSeconds;
  return NextResponse.json(
    { ok: true, data: snapshot },
    {
      headers: {
        // 行情短缓存：CDN/边缘缓存时长与后台刷新间隔一致。
        "Cache-Control": `public, s-maxage=${s}, stale-while-revalidate=${s}`,
      },
    },
  );
}
