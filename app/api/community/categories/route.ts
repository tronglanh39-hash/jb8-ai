/**
 * GET /api/community/categories — 趣社区分类（home 聚合 + daily/bazaar/deals）。
 * GET /api/community/levels — 等级 V1–V10 配置（阈值/名称/徽章/权益，后台可改）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { COMMUNITY_CATEGORIES } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const { results } = await db
    .prepare("SELECT slug, name_zh, name_en, sort_order, active FROM community_categories WHERE active = 1 ORDER BY sort_order")
    .all<Record<string, unknown>>();
  const items = results.length > 0
    ? results
    : COMMUNITY_CATEGORIES.map((c, i) => ({ slug: c.slug, name_zh: c.nameZh, name_en: c.nameEn, sort_order: i, active: 1 }));
  return NextResponse.json({ ok: true, data: { items } });
}
