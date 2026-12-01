/**
 * GET /api/platform-reviews?slug=<platform-slug> — 读某平台的有效评价
 * （status='approved'，含汇总与回复）。无需登录。
 *
 * POST /api/platform-reviews — 提交评价（P1 A-5：须登录）。
 * Body: { slug, rating: 1–5, body, turnstileToken? }（displayName 已废弃：
 * 昵称一律取会话用户的 display_name，客户端传入的 displayName 被忽略）。
 * 服务端校验：已登录、平台存在、评分 1–5、内容 5–2000 字且不含链接；
 * 频率限制（IP + 账号双重）：IP 1 小时最多 5 条（内存）+ 60 秒内重复提交
 * 拒绝，账号 1 小时最多 5 条（内存，按用户 id）+ 60 秒内重复提交拒绝（库内）；
 * 重复提交限制：同一标识 + 同平台 + 相同内容 24 小时内拒绝。
 * 每人每平台只限一条评价（F1，V3.8 §2 防刷）：同一会话昵称对同一平台
 * 再次评分时，更新已有评价（评分/内容/ip_hash/updated_at），不新增行；更新后 status 回到
 * 'pending'，须重新审核通过才计入综合评分与展示（新内容未经审核不得
 * 直接沿用旧 approved 状态）。响应含 updated:true 以便前台提示。
 * 新评价一律 status='pending'，须后台审核通过才展示；综合评分只由
 * approved 的评价计算（见 lib/reviews.ts）。
 *
 * 登录说明（P1 A-5，2026-11-30）：提交评价须登录（前台用户会话
 * jb8-user，见 lib/user-auth.ts requireUser；未登录返回 401 LOGIN_REQUIRED）。
 * 昵称不再信任客户端传入的 displayName，一律以会话用户的 display_name 为准
 *（杜绝冒名）；每人每平台仍只限一条评价（更新后 status 回到 'pending'）。
 * 验证码：Cloudflare Turnstile（免费，见 lib/turnstile.ts），站点 key 与
 * 服务端密钥同时配置时才强制校验 token；未配置时跳过校验（登录 + 双重
 * 限频 + 待审核仍生效），不阻塞提交。
 * 限频（IP + 账号双重）：IP 维度沿用旧口径（内存 1 小时 5 条 + 库内 60 秒
 * 去重 + 24 小时相同内容去重）；账号维度新增内存 1 小时 5 条（按用户 id）
 * 与库内 60 秒去重（按会话昵称，跨 isolate 也生效）。
 *
 * 错误格式（A 组，2026-11-26，A-10）：一律 { ok:false, error:{ code, message } }，
 * message 按请求语言本地化（?locale= / body.locale / Accept-Language，默认 en），
 * 见 lib/review-errors.ts；前台 ReviewSection 直接展示 message。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import {
  checkRateLimit,
  getPlatformReviewSummary,
  hashClientIp,
  listPlatformReviews,
  validateRating,
  validateReviewBody,
} from "@/lib/reviews";
import {
  resolveReviewLocale,
  reviewErrorBody,
  reviewMessage,
  validatorCodeFor,
  type ReviewErrorCode,
} from "@/lib/review-errors";
import { requireUser } from "@/lib/user-auth";
import { verifyTurnstileToken } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

/** 校验器中文串 → 错误码 → 本地化错误体；未知串回退通用码。 */
function validationError(
  message: string | null,
  locale: Parameters<typeof reviewMessage>[1],
  fallback: ReviewErrorCode,
): { ok: false; error: { code: ReviewErrorCode; message: string } } {
  return reviewErrorBody(validatorCodeFor(message) ?? fallback, locale);
}

export async function GET(request: Request) {
  const locale = resolveReviewLocale(request);
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  if (!slug) {
    return NextResponse.json(reviewErrorBody("MISSING_SLUG", locale), { status: 400 });
  }
  const [summary, reviews] = await Promise.all([
    getPlatformReviewSummary(slug),
    listPlatformReviews(slug, 20),
  ]);
  return NextResponse.json({ ok: true, slug, summary, reviews });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(reviewErrorBody("INVALID_JSON", resolveReviewLocale(request)), { status: 400 });
  }
  const { slug, rating, body: text, locale: bodyLocale, turnstileToken } = (body ?? {}) as {
    slug?: unknown;
    rating?: unknown;
    body?: unknown;
    locale?: unknown;
    turnstileToken?: unknown;
  };
  const locale = resolveReviewLocale(request, bodyLocale);
  if (typeof slug !== "string" || slug.trim() === "") {
    return NextResponse.json(reviewErrorBody("MISSING_SLUG", locale), { status: 400 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json(reviewErrorBody("DB_UNAVAILABLE", locale), { status: 503 });
  }
  // P1 A-5：提交评价须登录（未登录 401；会话过期/吊销/封禁同样 401）。
  const session = await requireUser(db);
  if ("code" in session) {
    return NextResponse.json(reviewErrorBody("LOGIN_REQUIRED", locale), { status: 401 });
  }
  // 昵称以会话用户的 display_name 为准，不信任客户端传入的 displayName（防冒名）。
  const displayName = session.user.display_name;

  const ratingError = validateRating(rating);
  if (ratingError) return NextResponse.json(validationError(ratingError, locale, "INVALID_RATING"), { status: 400 });
  const bodyError = validateReviewBody(text);
  if (bodyError) return NextResponse.json(validationError(bodyError, locale, "BODY_TOO_SHORT"), { status: 400 });

  // P1 A-5：Turnstile 验证码（已配置密钥时强制校验；未配置时跳过）。
  const turnstile = await verifyTurnstileToken(
    typeof turnstileToken === "string" ? turnstileToken : null,
    request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null,
  );
  if (turnstile.configured && !turnstile.ok) {
    const code = typeof turnstileToken === "string" && turnstileToken ? "TURNSTILE_INVALID" : "TURNSTILE_REQUIRED";
    return NextResponse.json(reviewErrorBody(code, locale), { status: code === "TURNSTILE_INVALID" ? 403 : 400 });
  }

  const platform = await db
    .prepare("SELECT slug FROM platforms WHERE slug = ? AND active = 1 AND deleted_at IS NULL")
    .bind(slug.trim())
    .first<{ slug: string }>();
  if (!platform) {
    return NextResponse.json(reviewErrorBody("PLATFORM_NOT_FOUND", locale), { status: 404 });
  }

  const ipHash = await hashClientIp(request);
  // 限频（IP + 账号双重，P1 A-5）：IP 维度沿用旧口径；账号维度新增
  // 内存 1 小时 5 条（按用户 id）与库内 60 秒去重（按会话昵称）。
  if (!checkRateLimit(`pr:${ipHash}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json(reviewErrorBody("RATE_LIMIT_HOURLY", locale), { status: 429 });
  }
  if (!checkRateLimit(`pr:user:${session.user.id}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json(reviewErrorBody("RATE_LIMIT_HOURLY", locale), { status: 429 });
  }
  const now = nowIso();
  const recent = await db
    .prepare(
      "SELECT id FROM platform_reviews WHERE platform_slug = ? AND ip_hash = ? AND datetime(created_at) >= datetime('now', '-60 seconds') LIMIT 1",
    )
    .bind(slug.trim(), ipHash)
    .first<{ id: string }>();
  if (recent) {
    return NextResponse.json(reviewErrorBody("RATE_LIMIT_60S", locale), { status: 429 });
  }
  const recentByAccount = await db
    .prepare(
      "SELECT id FROM platform_reviews WHERE user_label = ? AND datetime(created_at) >= datetime('now', '-60 seconds') LIMIT 1",
    )
    .bind(displayName)
    .first<{ id: string }>();
  if (recentByAccount) {
    return NextResponse.json(reviewErrorBody("RATE_LIMIT_60S", locale), { status: 429 });
  }
  const sameBody = await db
    .prepare(
      "SELECT id FROM platform_reviews WHERE platform_slug = ? AND ip_hash = ? AND body = ? AND datetime(created_at) >= datetime('now', '-24 hours') LIMIT 1",
    )
    .bind(slug.trim(), ipHash, (text as string).trim())
    .first<{ id: string }>();
  if (sameBody) {
    return NextResponse.json(reviewErrorBody("DUPLICATE_24H", locale), { status: 409 });
  }

  // F1：每人每平台只限一条评价（以会话昵称为标识；登录后同名不同人的
  // 互相覆盖问题已消除——昵称来自登录会话，不再是客户端自填）。
  // 已有评价时更新该行而不是新增；同分同内容（换 IP 重提）同样视为重复。
  const existing = await db
    .prepare(
      "SELECT id, rating, body FROM platform_reviews WHERE platform_slug = ? AND LOWER(user_label) = LOWER(?) ORDER BY created_at DESC LIMIT 1",
    )
    .bind(slug.trim(), displayName)
    .first<{ id: string; rating: number; body: string }>();
  if (existing && existing.rating === rating && existing.body === (text as string).trim()) {
    return NextResponse.json(reviewErrorBody("DUPLICATE_24H", locale), { status: 409 });
  }
  if (existing) {
    await db
      .prepare(
        "UPDATE platform_reviews SET rating = ?, body = ?, ip_hash = ?, status = 'pending', updated_at = ? WHERE id = ?",
      )
      .bind(rating as number, (text as string).trim(), ipHash, now, existing.id)
      .run();
    return NextResponse.json({
      ok: true,
      id: existing.id,
      status: "pending_review",
      updated: true,
      note: reviewMessage("UPDATED_NOTE", locale),
    });
  }

  const id = newId("prev");
  await db
    .prepare(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, ip_hash, status, helpful_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)",
    )
    .bind(id, slug.trim(), rating as number, (text as string).trim(), displayName, ipHash, now, now)
    .run();
  return NextResponse.json({
    ok: true,
    id,
    status: "pending_review",
    updated: false,
    note: reviewMessage("SUBMITTED_NOTE", locale),
  });
}
