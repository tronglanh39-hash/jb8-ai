/**
 * POST /api/news-comments/[id]/report — 举报一条评论。
 * Body: { reason: string（2–500 字）, reporter?: string }
 * 写入 news_comment_reports（status='open'），由后台审核处理。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import { checkRateLimit, hashClientIp } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { reason, reporter } = (body ?? {}) as { reason?: unknown; reporter?: unknown };
  if (typeof reason !== "string" || reason.trim().length < 2 || reason.trim().length > 500) {
    return NextResponse.json({ ok: false, error: "举报原因须为 2–500 个字符" }, { status: 400 });
  }
  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "数据库未接通" }, { status: 503 });
  }
  const comment = await db
    .prepare("SELECT id FROM news_comments WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!comment) {
    return NextResponse.json({ ok: false, error: "评论不存在" }, { status: 404 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`ncr:${ipHash}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "举报过于频繁，请稍后再试" }, { status: 429 });
  }
  const now = nowIso();
  await db
    .prepare(
      "INSERT INTO news_comment_reports (id, comment_id, reason, reporter, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'open', ?, ?)",
    )
    .bind(newId("ncrep"), id, reason.trim(), typeof reporter === "string" ? reporter.slice(0, 40) : "", now, now)
    .run();
  return NextResponse.json({ ok: true, note: "已举报，等待审核。" });
}
