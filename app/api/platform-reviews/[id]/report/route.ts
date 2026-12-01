/**
 * POST /api/platform-reviews/[id]/report — 举报一条评价。
 * Body: { reason: string（2–500 字）, reporter?: string }
 * 写入 platform_review_reports（status='open'），由后台审核处理；
 * 举报本身不下架评价、不改评分。无需登录。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import { checkRateLimit, hashClientIp } from "@/lib/reviews";
import { resolveReviewLocale, reviewErrorBody } from "@/lib/review-errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(reviewErrorBody("INVALID_JSON", resolveReviewLocale(request)), { status: 400 });
  }
  const { reason, reporter, locale: bodyLocale } = (body ?? {}) as { reason?: unknown; reporter?: unknown; locale?: unknown };
  const locale = resolveReviewLocale(request, bodyLocale);
  if (typeof reason !== "string" || reason.trim().length < 2 || reason.trim().length > 500) {
    return NextResponse.json(reviewErrorBody("REPORT_REASON_INVALID", locale), { status: 400 });
  }
  const db = getDb();
  if (!db) {
    return NextResponse.json(reviewErrorBody("DB_UNAVAILABLE", locale), { status: 503 });
  }
  const review = await db
    .prepare("SELECT id FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!review) {
    return NextResponse.json(reviewErrorBody("REVIEW_NOT_FOUND", locale), { status: 404 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`prr:${ipHash}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json(reviewErrorBody("TOO_MANY_REQUESTS", locale), { status: 429 });
  }
  const now = nowIso();
  await db
    .prepare(
      "INSERT INTO platform_review_reports (id, review_id, reason, reporter, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'open', ?, ?)",
    )
    .bind(newId("prrep"), id, reason.trim(), typeof reporter === "string" ? reporter.slice(0, 40) : "", now, now)
    .run();
  return NextResponse.json({ ok: true, note: "已举报，等待审核。" });
}
