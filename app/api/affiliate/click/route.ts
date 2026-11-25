import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/affiliate/click?slug=&source= — Affiliate 点击跳转。
 * 校验 slug 在平台列表内，生成 clickId（crypto.randomUUID），记录到
 * 内存（接 Supabase 后写入 click_events），再重定向到平台推广链接，
 * 并附加 utm_source / utm_medium / utm_campaign / click_id。
 *
 * 推广链接说明：下方 AFFILIATE_URLS 目前为官方首页占位链接——
 * 真实推广链接须由用户与各平台合作确认后替换；未配置真实推广链接的
 * 平台不得视为已开通 Affiliate。31 家平台中 Aster（DEX 第 10 家）已确认，
 * 官方网站 https://www.asterdex.com。
 */

const PLATFORM_SLUGS = new Set([
  "binance", "okx", "bybit", "coinbase", "kraken", "upbit", "bitget",
  "kucoin", "gate-io", "cwallet",
  "1inch", "pancakeswap", "gmx", "uniswap", "hyperliquid", "gmgn",
  "tokenpocket", "imtoken", "metamask", "aster",
  "bc-game", "stake", "shuffle", "thrill", "bk8", "betfury", "betpanda",
  "rainbet", "cloudbet", "dexsport", "roobet",
]);

/** 占位：官方首页链接。真实推广链接接合作方确认后替换（见 docs/AFFILIATE.md）。 */
const AFFILIATE_URLS: Record<string, string> = {
  binance: "https://www.binance.com",
  okx: "https://www.okx.com",
  bybit: "https://www.bybit.com",
  coinbase: "https://www.coinbase.com",
  kraken: "https://www.kraken.com",
  upbit: "https://upbit.com",
  bitget: "https://www.bitget.com",
  kucoin: "https://www.kucoin.com",
  "gate-io": "https://www.gate.io",
  cwallet: "https://cwallet.com",
  "1inch": "https://1inch.io",
  pancakeswap: "https://pancakeswap.finance",
  gmx: "https://gmx.io",
  uniswap: "https://uniswap.org",
  hyperliquid: "https://hyperliquid.xyz",
  gmgn: "https://gmgn.ai",
  tokenpocket: "https://www.tokenpocket.pro",
  imtoken: "https://token.im",
  metamask: "https://metamask.io",
  aster: "https://www.asterdex.com",
  "bc-game": "https://bc.game",
  stake: "https://stake.com",
  shuffle: "https://shuffle.com",
  thrill: "https://thrill.com",
  bk8: "https://www.bk8.com",
  betfury: "https://betfury.com",
  betpanda: "https://betpanda.io",
  rainbet: "https://rainbet.com",
  cloudbet: "https://www.cloudbet.com",
  dexsport: "https://dexsport.io",
  roobet: "https://roobet.com",
};

interface AffiliateClick {
  clickId: string;
  slug: string;
  source: string;
  createdAt: string;
}

// 内存占位：接 Supabase 后写入 click_events 表。
const memoryClicks: AffiliateClick[] = [];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const source = url.searchParams.get("source") ?? "jb8";

  if (!PLATFORM_SLUGS.has(slug)) {
    return NextResponse.json({ ok: false, error: "slug 无效：不在平台列表内" }, { status: 400 });
  }
  const affiliateUrl = AFFILIATE_URLS[slug];
  if (!affiliateUrl) {
    return NextResponse.json(
      { ok: false, error: "该平台尚未配置推广链接" },
      { status: 503 },
    );
  }

  const clickId = crypto.randomUUID();
  memoryClicks.unshift({ clickId, slug, source, createdAt: new Date().toISOString() });
  if (memoryClicks.length > 1000) memoryClicks.length = 1000;

  const target = new URL(affiliateUrl);
  target.searchParams.set("utm_source", source);
  target.searchParams.set("utm_medium", "affiliate");
  target.searchParams.set("utm_campaign", "jb8");
  target.searchParams.set("click_id", clickId);
  return NextResponse.redirect(target);
}
