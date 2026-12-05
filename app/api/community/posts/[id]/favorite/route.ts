/**
 * POST /api/community/posts/[id]/favorite — 收藏切换（需登录；每人每帖一次）。
 * POST /api/community/posts/[id]/follow — 关注切换（需登录；每人每帖一次）。
 * POST /api/community/posts/[id]/report — 举报帖子（需登录；进 community_reports 待处理）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPostById, isUserBanned, toggleFavorite } from "@/lib/community";
import { getSessionUser } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
  const ban = await isUserBanned(db, user.id);
  if (ban.banned) return fail("BANNED", `账号已被封禁：${ban.reason}`, 403);
  const { id } = await params;
  const post = await getPostById(db, id);
  if (!post || post.status !== "published") return fail("NOT_FOUND", "帖子不存在", 404);
  return ok(await toggleFavorite(db, id, user.id));
}
