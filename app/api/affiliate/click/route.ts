/**
 * GET /api/affiliate/click?slug=&source=&medium=&campaign=&sub_id=
 * 对外跳转统一入口（2026-11-28 链接兜底组改写）：
 *
 * 用户决定（2026-11-28 01:55）：真实 Affiliate 链接到位之前，全站所有
 * 平台/站点的对外链接一律用官方网址。
 *
 * - 有真实 Affiliate 链接（lib/link-fallback.ts 判定：带合作方归因，
 *   不是官方域名 + jb8 UTM 的占位链接）时：沿用旧行为——生成 click_id，
 *   写入 D1 affiliate_events（event_type='click'，click_id 唯一），
 *   再 307 跳转到推广链接并附加 utm_source / utm_medium / utm_campaign /
 *   click_id；响应头 x-jb8-link-kind: affiliate。
 * - 无真实 Affiliate 链接但有官方网址时：307 跳转到 official_url，
 *   不附加 UTM / click_id，不写 affiliate_events（不计入 Affiliate
 *   佣金统计；普通出站点击由前台 TrackOutbound 经 /api/track/click
 *   记 platform_clicks，与 Affiliate 统计分开）；响应头
 *   x-jb8-link-kind: official。占位链接不再返回 400、不跳占位链接。
 * - 两者皆无时：503 OUTBOUND_URL_UNAVAILABLE（不伪造跳转）。
 *
 * 链接来源：优先 D1 platforms（affiliate_url / official_url，后台配置）；
 * D1 不可用或无行时回落到下方已核验的官方首页表（仅作官方兜底，
 * 绝不标成 Affiliate）。按语言的翻译链接行（platform_translations）
 * 目前无任何 affiliate_url / official_url 覆盖（2026-11-28 核查），
 * 本路由不读翻译表。
 * 43 家平台中 Aster（DEX 第 10 家，按原顺序）已确认，官方网站 https://www.asterdex.com。
 * GMGN 已于 2026-11-27 下线、BK8 已于 2026-11-28 下线，均不在白名单内，请求返回 400。
 * 2026-11-27 扩容 14 家（G 组）：MEXC / HTX / BingX / CoinEx / Phemex /
 * dYdX / Jupiter / Lighter / Paradex / Duelbits / Rollbit / Gamdom /
 * Sportsbet.io / FortuneJack 已加入白名单。Fun Web 站点不走本路由，
 * 详情页直接链官方网址。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { buildAffiliateUrl, recordAffiliateClick } from "@/lib/affiliate";
import { getDb } from "@/lib/d1";
import { resolveOutboundLink } from "@/lib/link-fallback";

import { isStagingServer } from "@/lib/staging-server";

export const dynamic = "force-dynamic";

const PLATFORM_SLUGS = new Set([
  "binance", "okx", "bybit", "coinbase", "kraken", "upbit", "bitget",
  "kucoin", "gate-io", "cwallet",
  "1inch", "pancakeswap", "gmx", "uniswap", "hyperliquid",
  "tokenpocket", "imtoken", "metamask", "aster",
  "bc-game", "stake", "shuffle", "thrill", "betfury", "betpanda",
  "rainbet", "cloudbet", "dexsport", "roobet",
  // 2026-11-27 扩容 14 家（G 组）
  "mexc", "htx", "bingx", "coinex", "phemex",
  "dydx", "jupiter", "lighter", "paradex",
  "duelbits", "rollbit", "gamdom", "sportsbet", "fortunejack",
  // 2026-11-28 集成组：Fun Web 8 家同样走本路由（affiliate_url 均为空，
  // 一律兜底 307 到官方网址，不附加 UTM / click_id、不写 Affiliate 统计；
  // 链接组原设计“Fun Web 不走本路由”与线上复验要求冲突，以复验要求为准）。
  "missav", "pornhub", "xvideos", "xnxx", "xhamster",
  "eslive", "nordvpn", "surfshark",
]);

/**
 * 已核验的官方首页（见 docs/TRADEMARK.md 与
 * docs/EXPANSION_CANDIDATES_20261127.md）。仅在 D1 不可用或无行时
 * 作官方兜底；绝不作为 Affiliate 链接使用、不附加 UTM、不写
 * affiliate_events。BK8 已于 2026-11-28 下线（migration-037），
 * 已从本表与白名单移除（此前按用户 2026-11-27“国际站以 BK8.io
 * 为准”的决定记为 bk8.io）。
 */
const OFFICIAL_URLS: Record<string, string> = {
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
  pancakeswap: "https://pancake.xyz",
  gmx: "https://gmx.io",
  uniswap: "https://uniswap.org",
  hyperliquid: "https://hyperliquid.xyz",
  tokenpocket: "https://www.tokenpocket.pro",
  imtoken: "https://token.im",
  metamask: "https://metamask.io",
  aster: "https://www.asterdex.com",
  "bc-game": "https://bc.game",
  stake: "https://stake.com",
  shuffle: "https://shuffle.com",
  thrill: "https://thrill.com",
  betfury: "https://betfury.com",
  betpanda: "https://betpanda.io",
  rainbet: "https://rainbet.com",
  cloudbet: "https://www.cloudbet.com",
  dexsport: "https://dexsport.io",
  roobet: "https://roobet.com",
  // 2026-11-27 扩容 14 家（G 组）：官方首页
  mexc: "https://www.mexc.com",
  htx: "https://www.htx.com",
  bingx: "https://www.bingx.com",
  coinex: "https://www.coinex.com",
  phemex: "https://www.phemex.com",
  dydx: "https://dydx.trade",
  jupiter: "https://jup.ag",
  lighter: "https://lighter.xyz",
  paradex: "https://paradex.trade",
  duelbits: "https://duelbits.io",
  rollbit: "https://rollbit.com",
  gamdom: "https://gamdom.com",
  sportsbet: "https://sportsbet.io",
  fortunejack: "https://fortunejack.com",
  // 2026-11-28 集成组：Fun Web 8 家官方首页（与线上 D1 official_url 一致；
  // 仅 D1 不可用或无行时兜底，平时以 D1 为准）。
  missav: "https://missav.ws",
  pornhub: "https://www.pornhub.com",
  xvideos: "https://www.xvideos.com",
  xnxx: "https://www.xnxx.com",
  xhamster: "https://www.xhamster.com",
  eslive: "https://yeslive.st/vip/",
  nordvpn: "https://nordvpn.com",
  surfshark: "https://surfshark.com",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const source = url.searchParams.get("source") ?? "organic";
  const medium = url.searchParams.get("medium") ?? "affiliate";
  const campaign = url.searchParams.get("campaign") ?? "jb8";
  const subId = url.searchParams.get("sub_id") ?? "";

  if (!PLATFORM_SLUGS.has(slug)) {
    return apiFail("INVALID_SLUG", "slug 无效：不在平台列表内", 400);
  }

  const db = getDb();
  let affiliateUrl = "";
  let officialUrl = "";
  let rowFound = false;
  if (db) {
    try {
      const row = await db
        .prepare("SELECT affiliate_url, official_url FROM platforms WHERE slug = ? AND active = 1 AND deleted_at IS NULL")
        .bind(slug)
        .first<{ affiliate_url: string; official_url: string }>();
      if (row) {
        rowFound = true;
        affiliateUrl = row.affiliate_url?.trim() ?? "";
        officialUrl = row.official_url?.trim() ?? "";
      }
    } catch {
      // D1 读失败时回落下方官方首页表（官方兜底），不阻塞跳转。
    }
  }
  // 静态官方首页表只在 D1 无行 / 不可用时兜底；D1 有行时以库为准
  //（后台清空 official_url 即表示暂无可用官方链接，不用静态值补）。
  if (!rowFound && !officialUrl) officialUrl = OFFICIAL_URLS[slug] ?? "";

  const link = resolveOutboundLink({ affiliateUrl, officialUrl });
  if (link.kind === "none" || !link.url) {
    return apiFail("OUTBOUND_URL_UNAVAILABLE", "该平台暂无可用的官方链接", 503);
  }

  // 官方兜底：直接 307 到官网，不附加 UTM / click_id，
  // 不写 affiliate_events（不计入 Affiliate 佣金统计）。
  if (link.kind === "official") {
    const res = NextResponse.redirect(new URL(link.url));
    res.headers.set("x-jb8-link-kind", "official");
    res.headers.set("x-jb8-affiliate-recorded", "skipped");
    return res;
  }

  // Staging 只读展示（Logo 替换轮 B 组）：不记 affiliate_events，仍正常
  // 跳转（click_id 现场生成，不入库）。
  if (isStagingServer()) {
    const { generateClickId } = await import("@/lib/affiliate");
    const stagingClickId = generateClickId();
    const stagingTarget = new URL(
      buildAffiliateUrl(link.url, { source, medium, campaign, clickId: stagingClickId }),
    );
    const stagingRes = NextResponse.redirect(stagingTarget);
    stagingRes.headers.set("x-jb8-link-kind", "affiliate");
    stagingRes.headers.set("x-jb8-affiliate-recorded", "skipped-staging");
    stagingRes.headers.set("x-jb8-click-id", stagingClickId);
    return stagingRes;
  }

  // 真实 Affiliate 链接：沿用旧行为（记点击、附加 UTM + click_id）。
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
      buildAffiliateUrl(link.url, { source, medium, campaign, clickId }),
    );
    const res = NextResponse.redirect(target);
    res.headers.set("x-jb8-link-kind", "affiliate");
    res.headers.set("x-jb8-affiliate-recorded", "failed");
    return res;
  }

  const target = new URL(
    buildAffiliateUrl(link.url, { source, medium, campaign, clickId }),
  );
  const res = NextResponse.redirect(target);
  res.headers.set("x-jb8-link-kind", "affiliate");
  res.headers.set("x-jb8-affiliate-recorded", recorded);
  res.headers.set("x-jb8-click-id", clickId);
  return res;
}
