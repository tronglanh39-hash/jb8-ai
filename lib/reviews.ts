/**
 * JB8.ai — 平台评分评论 / 资讯评论数据层（D 组 V3.2 P1）。
 *
 * 表：platform_reviews / platform_review_replies / platform_review_reports /
 * platform_review_votes、news_comments / news_comment_replies /
 * news_comment_reports / news_comment_votes（见 database/d1-schema.sql
 * Migration 002）。前台只读 status='approved' 的有效评价/评论；综合评分
 * 只由有效评价计算（AVG + COUNT + 1–5 星分布），后台无改写入口；
 * 有效评价 < 5 条时前台显示“评价不足”（P0-2 新规则，2026-11-30，取代
 * 2026-11-27 默认 5.0 分 / 10 条），见 lib/ratings.ts 与 summarizeRatings。
 *
 * 登录说明（必须如实记录）：项目目前没有前台用户登录——Google / Telegram
 * OAuth 未配置（见 MEMORY），users 表只有 OAuth 建号后的行，无会话机制。
 * 因此“未登录用户可看不可评”在字面上暂无法用服务端会话强制执行：
 * 本期提交以昵称（user_label）为用户标识，须经审核（pending → approved）
 * 才展示，并叠加频率限制、重复提交限制与举报。OAuth 接入后应改为登录
 * 态提交（届时把 user_label 换成登录用户 id/昵称并在接口层校验会话）。
 */
import { getDb, type D1Like } from "./d1";

export interface ReviewReply {
  id: string;
  authorLabel: string;
  body: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface PlatformReview {
  id: string;
  platformSlug: string;
  rating: number;
  body: string;
  userLabel: string;
  helpfulCount: number;
  createdAt: string;
  replies: ReviewReply[];
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  distribution: { 1: number; 2: number; 3: number; 4: number; 5: number };
}

export interface NewsComment {
  id: string;
  articleSlug: string;
  body: string;
  userLabel: string;
  helpfulCount: number;
  createdAt: string;
  replies: ReviewReply[];
}

interface ReviewRow {
  id: string;
  platform_slug: string;
  rating: number;
  body: string;
  user_label: string;
  helpful_count: number;
  created_at: string;
}

interface CommentRow {
  id: string;
  article_slug: string;
  body: string;
  user_label: string;
  helpful_count: number;
  created_at: string;
}

interface ReplyRow {
  id: string;
  review_id: string;
  comment_id: string;
  author_label: string;
  body: string;
  is_admin: number;
  created_at: string;
}

const MAX_BODY_CHARS = 2000;
const MIN_BODY_CHARS = 5;
const MAX_LABEL_CHARS = 40;

/** 纯函数：校验评论文本与昵称（接口与测试共用）。返回错误文案，无错返回 null。 */
export function validateReviewBody(body: unknown): string | null {
  if (typeof body !== "string" || body.trim().length < MIN_BODY_CHARS) {
    return `评价内容至少 ${MIN_BODY_CHARS} 个字符`;
  }
  if (body.trim().length > MAX_BODY_CHARS) {
    return `评价内容不超过 ${MAX_BODY_CHARS} 个字符`;
  }
  if (/https?:\/\/|www\./i.test(body)) {
    return "评价内容不能包含链接";
  }
  return null;
}

/** 纯函数：校验昵称。 */
export function validateUserLabel(label: unknown): string | null {
  if (typeof label !== "string" || label.trim().length === 0) {
    return "昵称不能为空";
  }
  if (label.trim().length > MAX_LABEL_CHARS) {
    return `昵称不超过 ${MAX_LABEL_CHARS} 个字符`;
  }
  return null;
}

/** 纯函数：校验评分 1–5 整数。 */
export function validateRating(rating: unknown): string | null {
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return "评分须为 1–5 的整数";
  }
  return null;
}

/** 纯函数：由有效评价行算综合评分（平均分保留 1 位小数）与分布。
 * P0-2 新规则（2026-11-30，取代 2026-11-27 默认 5.0/10 条）：
 * 有效评价 < 5 条 → average null（前台显示“评价不足”）、count 为真实条数、
 * 分布为真实分布（0 条时全 0）；≥ 5 条 → 真实平均分 + 真实条数 + 真实分布。
 * opts 保留作调用兼容，不再影响结果（后台默认值不再参与前台汇总）。
 * 手动锁定不经过本函数（见 lib/ratings.ts getEffectiveRating）。 */
export function summarizeRatings(
  rows: { rating: number }[],
  opts?: { defaultRating?: number; defaultReviewCount?: number; defaultStars5?: number | null; defaultStars4?: number | null },
): ReviewSummary {
  void opts;
  const distribution: ReviewSummary["distribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of rows) {
    if (r.rating >= 1 && r.rating <= 5) distribution[r.rating as 1 | 2 | 3 | 4 | 5] += 1;
    sum += r.rating;
  }
  if (rows.length < 5) {
    return { average: null, count: rows.length, distribution };
  }
  return { average: Math.round((sum / rows.length) * 10) / 10, count: rows.length, distribution };
}

/** 客户端标识哈希（SHA-256，存 ip_hash，不存原始 IP；UA 混入以降低 NAT 共用误伤）。 */
export async function hashClientIp(request: Request): Promise<string> {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const ua = request.headers.get("user-agent") ?? "";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`jb8-review:${ip}:${ua}`),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 内存级频率限制（单 isolate 内 best-effort；持久层面的 60 秒/24 小时去重由接口查库执行）。 */
const rateBuckets = new Map<string, number[]>();
export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    const first = rateBuckets.keys().next().value;
    if (first) rateBuckets.delete(first);
  }
  const kept = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (kept.length >= limit) {
    rateBuckets.set(key, kept);
    return false;
  }
  kept.push(now);
  rateBuckets.set(key, kept);
  return true;
}

/** 读某平台的有效评价汇总（只算 approved）。无 D1 时返回空汇总
 * （average null / 0 条 / 全 0 分布，前台显示“评价不足”）；
 * 有效评价 < 5 条同样 average null（P0-2 新规则，与 lib/ratings 一致）。 */
export async function getPlatformReviewSummary(slug: string): Promise<ReviewSummary> {
  const emptySummary: ReviewSummary = {
    average: null,
    count: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  const db = getDb();
  if (!db) return emptySummary;
  try {
    const { results } = await db
      .prepare("SELECT rating FROM platform_reviews WHERE platform_slug = ? AND status = 'approved'")
      .bind(slug)
      .all<{ rating: number }>();
    return summarizeRatings(results);
  } catch {
    return emptySummary;
  }
}

async function listReplies(db: D1Like, table: string, idCol: string, ids: string[]): Promise<Map<string, ReviewReply[]>> {
  const map = new Map<string, ReviewReply[]>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT id, ${idCol}, author_label, body, is_admin, created_at FROM ${table} WHERE ${idCol} IN (${placeholders}) ORDER BY created_at ASC`,
    )
    .bind(...ids)
    .all<ReplyRow>();
  for (const r of results) {
    const key = (r as unknown as Record<string, string>)[idCol];
    const list = map.get(key) ?? [];
    list.push({
      id: r.id,
      authorLabel: r.author_label,
      body: r.body,
      isAdmin: r.is_admin === 1,
      createdAt: r.created_at,
    });
    map.set(key, list);
  }
  return map;
}

/** 读某平台的有效评价列表（approved，按有用数、时间倒序），含管理员/用户回复。 */
export async function listPlatformReviews(
  slug: string,
  limit = 20,
): Promise<PlatformReview[]> {
  const db = getDb();
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        `SELECT id, platform_slug, rating, body, user_label, helpful_count, created_at
           FROM platform_reviews WHERE platform_slug = ? AND status = 'approved'
          ORDER BY helpful_count DESC, created_at DESC LIMIT ?`,
      )
      .bind(slug, Math.min(Math.max(limit, 1), 50))
      .all<ReviewRow>();
    const replies = await listReplies(
      db,
      "platform_review_replies",
      "review_id",
      results.map((r) => r.id),
    );
    return results.map((r) => ({
      id: r.id,
      platformSlug: r.platform_slug,
      rating: r.rating,
      body: r.body,
      userLabel: r.user_label,
      helpfulCount: r.helpful_count,
      createdAt: r.created_at,
      replies: replies.get(r.id) ?? [],
    }));
  } catch {
    return [];
  }
}

/** 读某文章的有效评论列表（approved，按有用数、时间倒序），含回复。 */
export async function listNewsComments(slug: string, limit = 20): Promise<NewsComment[]> {
  const db = getDb();
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        `SELECT id, article_slug, body, user_label, helpful_count, created_at
           FROM news_comments WHERE article_slug = ? AND status = 'approved'
          ORDER BY helpful_count DESC, created_at DESC LIMIT ?`,
      )
      .bind(slug, Math.min(Math.max(limit, 1), 50))
      .all<CommentRow>();
    const replies = await listReplies(
      db,
      "news_comment_replies",
      "comment_id",
      results.map((r) => r.id),
    );
    return results.map((r) => ({
      id: r.id,
      articleSlug: r.article_slug,
      body: r.body,
      userLabel: r.user_label,
      helpfulCount: r.helpful_count,
      createdAt: r.created_at,
      replies: replies.get(r.id) ?? [],
    }));
  } catch {
    return [];
  }
}
