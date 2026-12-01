/** POST /api/community/posts/[id]/comments/[commentId]/report — 举报评论（需登录；写 community_reports）。 */
import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/d1";
import { getSessionUser } from "@/lib/community";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string; commentId: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
  const { id, commentId } = await params;
  const comment = await db
    .prepare("SELECT id FROM community_comments WHERE id = ? AND post_id = ?")
    .bind(commentId, id)
    .first();
  if (!comment) return fail("NOT_FOUND", "评论不存在", 404);
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason || reason.length > 500) return fail("VALIDATION", "请填写举报原因（不超过 500 字）", 400);
  await db
    .prepare("INSERT INTO community_reports (id, target_type, target_id, reason, reporter_label) VALUES (?, 'comment', ?, ?, ?)")
    .bind(newId("rep"), commentId, reason, user.displayName)
    .run();
  return ok({ reported: true }, 201);
}
