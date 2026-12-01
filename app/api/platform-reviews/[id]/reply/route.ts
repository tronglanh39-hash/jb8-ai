/**
 * POST /api/platform-reviews/[id]/reply — 管理员回复一条评价。
 * 仅管理员会话可调用（requireAdmin，服务端校验，非仅前端隐藏）；
 * 回复写入 platform_review_replies（is_admin=1），随评价列表展示。
 * 普通用户回复走 POST /api/platform-reviews/[id]/user-reply（F5，
 * 无需登录，以昵称为标识，is_admin=0），不在本接口处理。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { newId, nowIso } from "@/lib/d1";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdmin();
  if ("error" in auth) {
    return apiFail(auth.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", auth.error, auth.status);
  }
  const { db, user } = auth;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail("INVALID_JSON", "请求体须为 JSON", 400);
  }
  const { body: text } = (body ?? {}) as { body?: unknown };
  if (typeof text !== "string" || text.trim().length < 1 || text.trim().length > 2000) {
    return apiFail("REPLY_BODY_INVALID", "回复内容须为 1–2000 个字符", 400);
  }
  const review = await db
    .prepare("SELECT id FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!review) {
    return apiFail("REVIEW_NOT_FOUND", "评价不存在", 404);
  }
  const replyId = newId("prrep");
  await db
    .prepare(
      "INSERT INTO platform_review_replies (id, review_id, author_label, body, is_admin, created_at) VALUES (?, ?, ?, ?, 1, ?)",
    )
    .bind(replyId, id, user.display_name || user.email, text.trim(), nowIso())
    .run();
  return NextResponse.json({ ok: true, id: replyId });
}
