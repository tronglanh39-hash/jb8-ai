/**
 * GET /api/apps/rating?slug=… — 某平台的有效评分（B 组）。
 * 与 lib/ratings.getEffectiveRating 一致：手动锁定优先，否则 approved 评价
 * 平均分；approved 真实评价 < 5 条 → rating null（前台显示“评价不足”，
 * P0-2 新规则，2026-11-30）。前台只显示分数 + 星级，不含任何来源标识。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getDb } from "@/lib/d1";
import { getEffectiveRating } from "@/lib/ratings";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  if (!slug) return apiFail("MISSING_SLUG", "缺少 slug 参数", 400);
  const db = getDb();
  if (!db) return apiFail("DB_UNAVAILABLE", "数据库未接通", 503);
  const platform = await db
    .prepare("SELECT slug FROM platforms WHERE slug = ? AND active = 1 AND deleted_at IS NULL")
    .bind(slug)
    .first<{ slug: string }>();
  if (!platform) return apiFail("PLATFORM_NOT_FOUND", "平台不存在或已下架", 404);
  const rating = await getEffectiveRating(db, slug);
  return NextResponse.json({ ok: true, slug, ...rating });
}
