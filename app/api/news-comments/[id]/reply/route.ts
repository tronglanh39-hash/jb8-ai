/**
 * POST /api/news-comments/[id]/reply — 管理员回复一条评论。
 * 仅管理员会话可调用（requireAdmin，服务端校验）；回复写入
 * news_comment_replies（is_admin=1），随评论列表展示。
 */
import { NextResponse } from "next/server";
import { newId, nowIso } from "@/lib/d1";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdmin();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const { db, user } = auth;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { body: text } = (body ?? {}) as { body?: unknown };
  if (typeof text !== "string" || text.trim().length < 1 || text.trim().length > 2000) {
    return NextResponse.json({ ok: false, error: "回复内容须为 1–2000 个字符" }, { status: 400 });
  }
  const comment = await db
    .prepare("SELECT id FROM news_comments WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!comment) {
    return NextResponse.json({ ok: false, error: "评论不存在" }, { status: 404 });
  }
  const replyId = newId("ncrep");
  await db
    .prepare(
      "INSERT INTO news_comment_replies (id, comment_id, author_label, body, is_admin, created_at) VALUES (?, ?, ?, ?, 1, ?)",
    )
    .bind(replyId, id, user.display_name || user.email, text.trim(), nowIso())
    .run();
  return NextResponse.json({ ok: true, id: replyId });
}
