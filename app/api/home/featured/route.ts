/**
 * GET /api/home/featured — 资讯精选实时流公开读（轮询降级用）。
 * 与 GET /api/evaluation/updates 同口径：公开、无需登录；只读已发布行。
 *
 * 查询参数：locale（默认 zh-CN）、limit（默认 6，上限 20）、channel（可选，
 * 资讯频道 slug：只取该频道的文章与动态；不传时行为与原来一致）。
 * 响应：{ ok: true, data: { items: FeaturedFeedItem[], lastPublishedAt } }。
 * lastPublishedAt = 当前流里最新条目的 date（无条目为 null）。
 */
import { NextResponse } from "next/server";
import { getDbOrNull } from "@/lib/evaluation";
import {
  FEATURED_LIVE_LIMIT,
  getLiveFeaturedItems,
} from "@/lib/featured-feed";
import { getPublicArticleCategorySlugs } from "@/lib/cms-categories";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const locale = (sp.get("locale") ?? "zh-CN").trim() || "zh-CN";
  // limit 缺省时用 FEATURED_LIVE_LIMIT：Number("") 是 0（有限数），直接
  // Number(sp.get("limit") ?? "") 会把“无参数”误算成 limit=1。
  const rawLimitParam = sp.get("limit");
  const rawLimit =
    rawLimitParam === null || rawLimitParam.trim() === "" ? NaN : Number(rawLimitParam);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(20, Math.max(1, Math.floor(rawLimit)))
    : FEATURED_LIVE_LIMIT;

  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }
  // channel：可选；非法值按 /api/cms-articles 同口径拒绝（400）。
  const channel = (sp.get("channel") ?? "").trim();
  if (channel) {
    const allowed = await getPublicArticleCategorySlugs(db);
    if (!allowed.includes(channel)) {
      return NextResponse.json({ ok: false, error: { code: "VALIDATION", message: "channel 非法" } }, { status: 400 });
    }
  }
  try {
    const items = await getLiveFeaturedItems(db, locale, limit, channel ? { channel } : {});
    const lastPublishedAt = items.length > 0 ? items[0].date : null;
    return NextResponse.json({ ok: true, data: { items, lastPublishedAt } });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "资讯流读取失败" } },
      { status: 503 },
    );
  }
}
