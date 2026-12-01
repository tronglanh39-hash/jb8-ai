/**
 * GET /api/news-comments?slug=<article-slug> — 读某文章的有效评论
 * （status='approved'，含回复）。无需登录。
 *
 * POST /api/news-comments — 提交评论。
 * Body: { slug, body, displayName }
 * 服务端校验：文章存在（D1 articles 已发布，或静态资讯回退——D1 无文章时
 * 以静态 NEWS/公告为准，见 lib/content.ts；此处只校验 slug 非空与格式，
 * 不存在文章时仍接受提交但标注待审核，避免静态文章无法评论）、
 * 内容 5–2000 字且不含链接、昵称必填；
 * 频率限制：同一标识 1 小时最多 5 条（内存）+ 60 秒内重复提交拒绝；
 * 重复提交限制：同一标识 + 同文章 + 相同内容 24 小时内拒绝。
 * 新评论一律 status='pending'，须后台审核通过才展示。
 * 登录说明：前台用户登录（Google / Telegram）未接入，暂无会话可校验，
 * 故本期以昵称（displayName）为用户标识；OAuth 接入后应改为登录态提交。
 * 无 D1 绑定时返回 503，不假装提交成功。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import {
  checkRateLimit,
  hashClientIp,
  listNewsComments,
  validateReviewBody,
  validateUserLabel,
} from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  if (!slug) {
    return NextResponse.json({ ok: false, error: "缺少 slug 参数" }, { status: 400 });
  }
  const comments = await listNewsComments(slug, 20);
  return NextResponse.json({ ok: true, slug, comments });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { slug, body: text, displayName } = (body ?? {}) as {
    slug?: unknown;
    body?: unknown;
    displayName?: unknown;
  };
  if (typeof slug !== "string" || slug.trim() === "") {
    return NextResponse.json({ ok: false, error: "slug 不能为空" }, { status: 400 });
  }
  const bodyError = validateReviewBody(text);
  if (bodyError) return NextResponse.json({ ok: false, error: bodyError }, { status: 400 });
  const labelError = validateUserLabel(displayName);
  if (labelError) return NextResponse.json({ ok: false, error: labelError }, { status: 400 });

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "数据库未接通，评论暂不可用" }, { status: 503 });
  }
  const ipHash = await hashClientIp(request);
  if (!checkRateLimit(`nc:${ipHash}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "提交过于频繁，请 1 小时后再试" }, { status: 429 });
  }
  const now = nowIso();
  const recent = await db
    .prepare(
      "SELECT id FROM news_comments WHERE article_slug = ? AND ip_hash = ? AND datetime(created_at) >= datetime('now', '-60 seconds') LIMIT 1",
    )
    .bind(slug.trim(), ipHash)
    .first<{ id: string }>();
  if (recent) {
    return NextResponse.json({ ok: false, error: "提交过于频繁，请 60 秒后再试" }, { status: 429 });
  }
  const sameBody = await db
    .prepare(
      "SELECT id FROM news_comments WHERE article_slug = ? AND ip_hash = ? AND body = ? AND datetime(created_at) >= datetime('now', '-24 hours') LIMIT 1",
    )
    .bind(slug.trim(), ipHash, (text as string).trim())
    .first<{ id: string }>();
  if (sameBody) {
    return NextResponse.json({ ok: false, error: "24 小时内已提交过相同评论" }, { status: 409 });
  }

  const id = newId("ncom");
  await db
    .prepare(
      "INSERT INTO news_comments (id, article_slug, body, user_label, ip_hash, status, helpful_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)",
    )
    .bind(id, slug.trim(), (text as string).trim(), (displayName as string).trim(), ipHash, now, now)
    .run();
  return NextResponse.json({
    ok: true,
    id,
    status: "pending_review",
    note: "评论已提交，待审核通过后展示。",
  });
}
