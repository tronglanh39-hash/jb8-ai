/**
 * POST /api/platform-reviews/[id]/user-reply — 普通用户回复一条评价（F5）。
 * 无需登录（前台用户登录未接入，本期以昵称 displayName 为回复者标识，
 * 与评价提交一致；OAuth 接入后应改为登录态回复）。
 * Body: { body: string（1–2000 字，不含链接）, displayName: string（昵称，必填） }
 * 回复写入 platform_review_replies（is_admin=0），随评价列表展示；
 * 回复不改变评分、不改变评价状态。仅可回复已通过审核的评价
 * （pending/rejected 的评价前台不可见，无回复入口）。
 * 防刷：同一标识 1 小时最多 10 条回复（内存，计数键 `pru:`，
 * 与举报的 `prr:` 分开计数）。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import { checkRateLimit, hashClientIp, validateUserLabel } from "@/lib/reviews";
import {
  resolveReviewLocale,
  reviewErrorBody,
  validatorCodeFor,
  type ReviewErrorCode,
} from "@/lib/review-errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(reviewErrorBody("INVALID_JSON", resolveReviewLocale(request)), { status: 400 });
  }
  const { body: text, displayName, locale: bodyLocale } = (body ?? {}) as { body?: unknown; displayName?: unknown; locale?: unknown };
  const locale = resolveReviewLocale(request, bodyLocale);
  const labelError = validateUserLabel(displayName);
  if (labelError) {
    const code: ReviewErrorCode = validatorCodeFor(labelError) ?? "LABEL_REQUIRED";
    return NextResponse.json(reviewErrorBody(code, locale), { status: 400 });
  }
  if (typeof text !== "string" || text.trim().length < 1 || text.trim().length > 2000) {
    return NextResponse.json(reviewErrorBody("REPLY_BODY_INVALID", locale), { status: 400 });
  }
  if (/https?:\/\/|www\./i.test(text)) {
    return NextResponse.json(reviewErrorBody("REPLY_BODY_HAS_LINK", locale), { status: 400 });
  }
  const db = getDb();
  if (!db) {
    return NextResponse.json(reviewErrorBody("DB_UNAVAILABLE", locale), { status: 503 });
  }
  const review = await db
    .prepare("SELECT id FROM platform_reviews WHERE id = ? AND status = 'approved'")
    .bind(id)
    .first<{ id: string }>();
  if (!review) {
    return NextResponse.json(reviewErrorBody("REVIEW_NOT_APPROVED", locale), { status: 404 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`pru:${ipHash}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json(reviewErrorBody("REPLY_TOO_FREQUENT", locale), { status: 429 });
  }
  const replyId = newId("prrep");
  await db
    .prepare(
      "INSERT INTO platform_review_replies (id, review_id, author_label, body, is_admin, created_at) VALUES (?, ?, ?, ?, 0, ?)",
    )
    .bind(replyId, id, (displayName as string).trim(), text.trim(), nowIso())
    .run();
  return NextResponse.json({ ok: true, id: replyId });
}
