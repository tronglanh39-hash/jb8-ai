/**
 * GET /api/community/banner — 趣社区置顶横幅配置（未配置返回 null，前台直接隐藏不占位）。
 * 横幅内容由广告系统驱动（广告位 COMMUNITY_BANNER，见 lib/community.ts
 * getCommunityBanner）；语言优先用 ?locale=（须为 10 语种之一），非法或缺省时
 * 回退 Accept-Language 匹配活动 locale。
 * POST /api/community/banner — 横幅曝光/点击事件（广告统计口径：ad_events 去重）。
 * 事件带 body.locale（页面 locale，由 BannerAd 从路由取），非法或缺省时回退
 * Accept-Language；须与展示时用的 locale 一致，事件才归属到同一活动。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { detectLocaleFromAcceptLanguage, isLocale } from "@/lib/i18n";
import { clientIpFromHeaders, getCommunityBanner, recordBannerEvent, viewerHash } from "@/lib/community";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const queryLocale = new URL(req.url).searchParams.get("locale");
  const locale =
    queryLocale && isLocale(queryLocale)
      ? queryLocale
      : detectLocaleFromAcceptLanguage(req.headers.get("accept-language"));
  return ok({ banner: await getCommunityBanner(db, locale) });
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const type = body.type === "click" ? "click" : "impression";
  const bodyLocale = typeof body.locale === "string" ? body.locale : null;
  const locale =
    bodyLocale && isLocale(bodyLocale)
      ? bodyLocale
      : detectLocaleFromAcceptLanguage(req.headers.get("accept-language"));
  const banner = await getCommunityBanner(db, locale);
  if (!banner) return ok({ recorded: false, reason: "no_banner" });
  const viewer = await viewerHash(clientIpFromHeaders(req), req.headers.get("user-agent") ?? "");
  const recorded = await recordBannerEvent(db, type, viewer, banner.campaignId);
  return ok({ recorded });
}
