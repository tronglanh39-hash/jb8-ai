/**
 * GET /api/community/mine?type=posts|favorites|comments — 我的内容（需登录）。
 * posts：我发布的帖子（含待审/被拒）；favorites：我收藏的帖子；comments：我的评论。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { publicPostRow } from "@/lib/community";
import { getSessionUser } from "@/lib/user-auth";
import { applyPostDisplayOverrides } from "../../_lib/display-overrides";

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
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") ?? "posts";
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  const offset = (page - 1) * limit;
  if (type === "posts") {
    const totalRow = await db.prepare("SELECT COUNT(*) AS n FROM community_posts WHERE author_user_id = ? AND deleted_at IS NULL").bind(user.id).first<{ n: number }>();
    const { results } = await db
      .prepare("SELECT * FROM community_posts WHERE author_user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .bind(user.id, limit, offset)
      .all<Record<string, unknown>>();
    const items = results.map(publicPostRow);
    await applyPostDisplayOverrides(db, items);
    return ok({ items, total: totalRow?.n ?? 0, page, limit });
  }
  if (type === "favorites") {
    const totalRow = await db.prepare("SELECT COUNT(*) AS n FROM community_favorites WHERE user_id = ?").bind(user.id).first<{ n: number }>();
    const { results } = await db
      .prepare("SELECT p.* FROM community_posts p JOIN community_favorites f ON f.post_id = p.id WHERE f.user_id = ? AND p.deleted_at IS NULL ORDER BY f.created_at DESC LIMIT ? OFFSET ?")
      .bind(user.id, limit, offset)
      .all<Record<string, unknown>>();
    const items = results.map(publicPostRow);
    await applyPostDisplayOverrides(db, items);
    return ok({ items, total: totalRow?.n ?? 0, page, limit });
  }
  if (type === "comments") {
    const totalRow = await db.prepare("SELECT COUNT(*) AS n FROM community_comments WHERE author_user_id = ? AND deleted_at IS NULL").bind(user.id).first<{ n: number }>();
    const { results } = await db
      .prepare("SELECT c.*, p.title AS post_title FROM community_comments c LEFT JOIN community_posts p ON p.id = c.post_id WHERE c.author_user_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT ? OFFSET ?")
      .bind(user.id, limit, offset)
      .all<Record<string, unknown>>();
    return ok({ items: results, total: totalRow?.n ?? 0, page, limit });
  }
  return fail("VALIDATION", "type 须为 posts / favorites / comments", 400);
}
