/**
 * POST /api/platform-reviews/[id]/helpful — 给一条有效评价点“有用”。
 * 同一标识对同一评价只能点一次（platform_review_votes 唯一约束）；
 * 重复点返回 409，不重复计数。无需登录。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import { checkRateLimit, hashClientIp } from "@/lib/reviews";
import { resolveReviewLocale, reviewErrorBody } from "@/lib/review-errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = resolveReviewLocale(request);
  const db = getDb();
  if (!db) {
    return NextResponse.json(reviewErrorBody("DB_UNAVAILABLE", locale), { status: 503 });
  }
  const review = await db
    .prepare("SELECT id, helpful_count FROM platform_reviews WHERE id = ? AND status = 'approved'")
    .bind(id)
    .first<{ id: string; helpful_count: number }>();
  if (!review) {
    return NextResponse.json(reviewErrorBody("REVIEW_NOT_APPROVED", locale), { status: 404 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`prh:${ipHash}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json(reviewErrorBody("TOO_MANY_REQUESTS", locale), { status: 429 });
  }
  const inserted = await db
    .prepare("INSERT OR IGNORE INTO platform_review_votes (id, review_id, ip_hash, created_at) VALUES (?, ?, ?, ?)")
    .bind(newId("prv"), id, ipHash, nowIso())
    .run();
  if ((inserted.meta?.changes ?? 0) === 0) {
    return NextResponse.json({ ...reviewErrorBody("ALREADY_HELPFUL", locale), helpfulCount: review.helpful_count }, { status: 409 });
  }
  await db
    .prepare("UPDATE platform_reviews SET helpful_count = helpful_count + 1, updated_at = ? WHERE id = ?")
    .bind(nowIso(), id)
    .run();
  return NextResponse.json({ ok: true, helpfulCount: review.helpful_count + 1 });
}
