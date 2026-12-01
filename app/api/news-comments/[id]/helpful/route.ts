/**
 * POST /api/news-comments/[id]/helpful — 给一条有效评论点“有用”。
 * 同一标识对同一评论只能点一次（news_comment_votes 唯一约束）。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import { checkRateLimit, hashClientIp } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "数据库未接通" }, { status: 503 });
  }
  const comment = await db
    .prepare("SELECT id, helpful_count FROM news_comments WHERE id = ? AND status = 'approved'")
    .bind(id)
    .first<{ id: string; helpful_count: number }>();
  if (!comment) {
    return NextResponse.json({ ok: false, error: "评论不存在或未通过审核" }, { status: 404 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`nch:${ipHash}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "操作过于频繁，请稍后再试" }, { status: 429 });
  }
  const inserted = await db
    .prepare("INSERT OR IGNORE INTO news_comment_votes (id, comment_id, ip_hash, created_at) VALUES (?, ?, ?, ?)")
    .bind(newId("ncv"), id, ipHash, nowIso())
    .run();
  if ((inserted.meta?.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: "已经点过“有用”了", helpfulCount: comment.helpful_count }, { status: 409 });
  }
  await db
    .prepare("UPDATE news_comments SET helpful_count = helpful_count + 1, updated_at = ? WHERE id = ?")
    .bind(nowIso(), id)
    .run();
  return NextResponse.json({ ok: true, helpfulCount: comment.helpful_count + 1 });
}
