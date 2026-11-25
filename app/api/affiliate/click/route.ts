/**
 * GET /api/affiliate/click?slug=&source=&medium=&campaign=&sub_id=
 * Affiliate 点击跳转：校验 slug 在平台列表内，生成 click_id，写入 D1
 * affiliate_events（event_type='click'，click_id 唯一），再重定向到
 * 平台推广链接并附加 utm_source / utm_medium / utm_campaign / click_id。
 *
 * click_id 生成规则：`jb8_<Date.now().toString(36)>_<8 位随机 base36>`
 *（lib/affiliate.ts 的 generateClickId），D1 层 click_id UNIQUE。
 * 推广链接：优先用 D1 platforms.affiliate_url（后台配置的真实推广链接），
 * 未配置时回落到下方官方首页占位链接——真实推广链接须由用户与各平台
 * 合作确认后替换；未配置真实推广链接的平台不得视为已开通 Affiliate。
 * D1 写库失败不阻塞跳转（仍带 click_id 跳转，并在响应头中标注）。
 * 31 家平台中 Aster（DEX 第 10 家）已确认，官方网站 https://www.asterdex.com。
 */
import { NextResponse } from "next/server";
import { buildAffiliateUrl, recordAffiliateClick } from "@/lib/affiliate";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const source = url.searchParams.get("source") ?? "organic";
  const medium = url.searchParams.get("medium") ?? "affiliate";
  const campaign = url.searchParams.get("campaign") ?? "jb8";
  const subId = url.searchParams.get("sub_id") ?? "";

  if (!PLATFORM_SLUGS.has(slug)) {
    return NextResponse.json({ ok: false, error: "slug 无效：不在平台列表内" }, { status: 400 });
  }

  const db = getDb();
  let affiliateUrl: string | null = null;
  if (db) {
    try {
      const row = await db
        .prepare("SELECT affiliate_url FROM platforms WHERE slug = ? AND active = 1 AND deleted_at IS NULL")
        .bind(slug)
        .first<{ affiliate_url: string }>();
      if (row?.affiliate_url?.trim()) affiliateUrl = row.affiliate_url.trim();
    } catch {
      // D1 读失败时回落占位链接，不阻塞跳转。
    }
  }
  affiliateUrl = affiliateUrl ?? AFFILIATE_URLS[slug];
  if (!affiliateUrl) {
    return NextResponse.json(
      { ok: false, error: "该平台尚未配置推广链接" },
      { status: 503 },
    );
  }

  let clickId: string;
  let recorded: "d1" | "memory" = "memory";
  try {
    const saved = await recordAffiliateClick(db, {
      platformSlug: slug,
      source,
      medium,
      campaign,
      subId,
    });
    clickId = saved.clickId;
    recorded = saved.recorded;
  } catch (error) {
    // 写库失败不阻塞跳转：仍生成 click_id 跳转，响应头标注未入库。
    console.warn(`[jb8 affiliate] 点击写库失败（slug=${slug}）：${error instanceof Error ? error.message : String(error)}`);
    const { generateClickId } = await import("@/lib/affiliate");
    clickId = generateClickId();
    const target = new URL(
      buildAffiliateUrl(affiliateUrl, { source, medium, campaign, clickId }),
    );
    const res = NextResponse.redirect(target);
    res.headers.set("x-jb8-affiliate-recorded", "failed");
    return res;
  }

  const target = new URL(
    buildAffiliateUrl(affiliateUrl, { source, medium, campaign, clickId }),
  );
  const res = NextResponse.redirect(target);
  res.headers.set("x-jb8-affiliate-recorded", recorded);
  res.headers.set("x-jb8-click-id", clickId);
  return res;
}
