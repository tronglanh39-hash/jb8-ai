/**
 * GET /api/community/posts/[id]/comments — 评论树（仅已发布评论）。
 * POST — 发评论/回复（需登录；屏蔽词命中进待审不公开；评论积分只在发布时记）。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import {
  awardPoints,
  containsBlockedWord,
  getCommunitySettings,
  getPostById,
  isUserBanned,
  listComments,
  refreshPostCounts,
} from "@/lib/community";
import { getPointsConfig, getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const { id } = await params;
  const post = await getPostById(db, id);
  if (!post || post.status !== "published") return fail("NOT_FOUND", "帖子不存在", 404);
  const comments = await listComments(db, id);
  return ok({ items: comments });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
  const ban = await isUserBanned(db, user.id);
  if (ban.banned) return fail("BANNED", `账号已被封禁：${ban.reason}`, 403);
  const { id } = await params;
  const post = await getPostById(db, id);
  if (!post || post.status !== "published") return fail("NOT_FOUND", "帖子不存在", 404);
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const parentId = typeof body.parent_id === "string" ? body.parent_id : "";
  if (!text || text.length > 2000) return fail("VALIDATION", "评论不能为空且不超过 2000 字", 400);
  if (parentId) {
    const parent = await db.prepare("SELECT id FROM community_comments WHERE id = ? AND post_id = ?").bind(parentId, id).first();
    if (!parent) return fail("VALIDATION", "回复的评论不存在", 400);
  }
  const cfg = await getPointsConfig(db);
  const level = await getUserLevel(db, user.id);
  const last = await db
    .prepare("SELECT created_at FROM community_comments WHERE author_user_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(user.id)
    .first<{ created_at: string }>();
  if (last && Date.now() - new Date(last.created_at).getTime() < cfg.commentIntervalSeconds * 1000) {
    return fail("RATE_LIMITED", "评论太频繁，请稍后再试", 429);
  }
  const todayCount = await db
    .prepare("SELECT COUNT(*) AS n FROM community_comments WHERE author_user_id = ? AND substr(created_at, 1, 10) = substr(?, 1, 10)")
    .bind(user.id, nowIso())
    .first<{ n: number }>();
  if ((todayCount?.n ?? 0) >= level.perks.dailyComments) {
    return fail("RATE_LIMITED", `今日评论已达 V${level.level} 上限`, 429);
  }
  const settings = await getCommunitySettings(db);
  const blocked = containsBlockedWord(text, settings.blockedWords);
  const status = blocked ? "pending" : "published";
  const commentId = newId("cmt");
  await db
    .prepare("INSERT INTO community_comments (id, post_id, parent_id, author_user_id, author_label, body, status) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(commentId, id, parentId, user.id, user.displayName, text, status)
    .run();
  let pointsAwarded = 0;
  if (status === "published") {
    await refreshPostCounts(db, id);
    const r = await awardPoints(db, user.id, cfg.commentPoints, "评论", "comment", commentId);
    pointsAwarded = r.awarded;
    if (post.authorUserId && post.authorUserId !== user.id) {
      // F2 G7：新评论通知按用户语言生成。
      await notifyUserTemplated(db, post.authorUserId, "comment", "comment_new", { commenter: user.displayName, postTitle: post.title }, `/zh-CN/community/${id}`);
    }
  }
  return ok(
    { comment: { id: commentId, postId: id, parentId, authorUserId: user.id, authorLabel: user.displayName, body: text, status, helpfulCount: 0, createdAt: nowIso() }, pointsAwarded, blockedWord: blocked },
    status === "published" ? 201 : 202,
  );
}
