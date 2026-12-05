/**
 * GET /api/community/posts?category&sort&tag&page&limit — 公开帖子列表。
 * category=home 为聚合（置顶到首页或官方帖）；sort=latest|hot；仅已发布帖。
 * POST /api/community/posts — 发帖（需登录 jb8-user 会话）。
 */
import { NextResponse } from "next/server";
import { getDb, newId, nowIso } from "@/lib/d1";
import {
  awardPoints,
  clientIpFromHeaders,
  containsBlockedWord,
  getCommunityCategorySlugs,
  getCommunitySettings,
  getIpBan,
  getPostableCommunityCategories,
  isUserBanned,
  listPublishedPosts,
  normalizeCommunityTag,
  resolvePostLocale,
  type CommunityPost,
} from "@/lib/community";
import { getPointsConfig, getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";
import { sha256Hex } from "@/lib/auth";
import { isSafeImageUrl } from "@/lib/uploads";
import { LOCALES } from "@/lib/i18n";
import { applyPostDisplayOverrides } from "../../_lib/display-overrides";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const sp = new URL(req.url).searchParams;
  const category = sp.get("category") ?? "";
  const sort = sp.get("sort") === "hot" ? "hot" : "latest";
  const tag = sp.get("tag") ?? "";
  // 语言过滤（P1 L-2）：默认按请求方界面语言（?lang= 未传时由调用方
  // 传入 Accept-Language 判定，此处无请求语言时不过滤）；lang=all
  // 看全部语言；显式值按 community_posts.locale 精确匹配。
  const langParam = (sp.get("lang") ?? "").trim();
  const lang = langParam === "all" ? "all" : langParam || undefined;
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  const offset = (page - 1) * limit;
  // 分类按后台 community_categories 表校验（G7）：全部已知 slug 都可筛选（含已隐藏），
  // 已有帖子不受显隐影响；表空/异常时回退内置常量。
  if (category && !(await getCommunityCategorySlugs(db)).includes(category)) {
    return fail("VALIDATION", "分类不存在", 400);
  }
  const conds = ["status = 'published'", "deleted_at IS NULL"];
  const args: unknown[] = [];
  if (lang && lang !== "all") {
    conds.push("locale = ?");
    args.push(lang);
  }
  if (category && category !== "home") {
    conds.push("category = ?");
    args.push(category);
  }
  if (category === "home") conds.push("(pinned_home = 1 OR official = 1)");
  if (tag) {
    conds.push("tags LIKE ?");
    args.push(`%${tag}%`);
  }
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM community_posts WHERE ${conds.join(" AND ")}`)
    .bind(...args)
    .first<{ n: number }>();
  const items = await listPublishedPosts(db, { category: category || undefined, sort, tag: tag || undefined, lang, limit, offset });
  // 手动展示值优先：有手动锁定则显示手动值，否则显示自动统计。
  await applyPostDisplayOverrides(db, items);
  return ok({ items, total: totalRow?.n ?? 0, page, limit, pages: Math.max(1, Math.ceil((totalRow?.n ?? 0) / limit)) });
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录后再发帖", 401);
  const ban = await isUserBanned(db, user.id);
  if (ban.banned) return fail("BANNED", `账号已被封禁：${ban.reason}`, 403);
  const ip = clientIpFromHeaders(req);
  if (ip) {
    const ipBan = await getIpBan(db, await sha256Hex(ip));
    if (ipBan.banned) return fail("IP_BANNED", `当前 IP 已被限制写操作：${ipBan.reason}`, 403);
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const category = typeof body.category === "string" ? body.category : "";
  // 标签规范化（P1 L-2）：NFKC + 去首尾空白，同一标签的不同空白写法不再算两个标签。
  const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === "string").map(normalizeCommunityTag).filter(Boolean).slice(0, 5) : [];
  const images = Array.isArray(body.images) ? body.images.filter((t): t is string => typeof t === "string") : [];
  // 图片 URL 安全校验（A 组）：只接受 http(s) 外链或本站上传路径
  // /api/uploads/file/…，拒绝 javascript:/data: 等危险协议。
  if (images.some((u) => !isSafeImageUrl(u))) return fail("VALIDATION", "图片地址须为 http(s) 链接或本站上传图片", 400);
  if (!title || title.length < 2 || title.length > 120) return fail("VALIDATION", "标题须为 2–120 字", 400);
  if (!text || text.length > 10000) return fail("VALIDATION", "正文不能为空且不超过 10000 字", 400);
  // 可投稿分类按后台 community_categories 表校验（G7）：仅启用且非 home 聚合。
  const postable = await getPostableCommunityCategories(db);
  if (!postable.some((c) => c.slug === category)) {
    return fail("VALIDATION", "分类不存在或不接受直接投稿（home 为聚合分类，不接受直接投稿）", 400);
  }
  const level = await getUserLevel(db, user.id);
  const cfg = await getPointsConfig(db);
  if (text.length > level.perks.maxPostChars) {
    return fail("VALIDATION", `当前等级 V${level.level} 正文上限为 ${level.perks.maxPostChars} 字`, 400);
  }
  if (images.length > level.perks.maxImages) {
    return fail("VALIDATION", `当前等级 V${level.level} 最多上传 ${level.perks.maxImages} 张图片`, 400);
  }
  // 频率限制：发帖间隔（DB 持久化，跨实例也生效）。
  const last = await db
    .prepare("SELECT created_at FROM community_posts WHERE author_user_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(user.id)
    .first<{ created_at: string }>();
  if (last && Date.now() - new Date(last.created_at).getTime() < cfg.postIntervalSeconds * 1000) {
    return fail("RATE_LIMITED", `发帖太频繁，请 ${cfg.postIntervalSeconds} 秒后再试`, 429);
  }
  // 每日发帖上限（按等级权益）。
  const todayCount = await db
    .prepare("SELECT COUNT(*) AS n FROM community_posts WHERE author_user_id = ? AND substr(created_at, 1, 10) = substr(?, 1, 10)")
    .bind(user.id, nowIso())
    .first<{ n: number }>();
  if ((todayCount?.n ?? 0) >= level.perks.dailyPosts) {
    return fail("RATE_LIMITED", `今日发帖已达 V${level.level} 上限（${level.perks.dailyPosts} 条）`, 429);
  }
  const settings = await getCommunitySettings(db);
  const blocked = containsBlockedWord(`${title}\n${text}`, settings.blockedWords);
  // 审核：屏蔽词硬拦截（任何等级都进待审）；先审后发模式下 V5+ 免审直接发布。
  let status = "published";
  if (blocked) status = "pending";
  else if (settings.reviewMode === "pre" && !level.perks.noReview) status = "pending";
  const id = newId("post");
  // 发帖语言（P1 L-2，migration-007 locale 列）：服务端按正文+标题
  // 离线检测（lib/translate.ts detectTextLanguage，免费），检测不确定
  // 时回退客户端传的页面语言；不再无条件信任客户端 locale。
  const pageLocale = typeof body.locale === "string" && (LOCALES as readonly string[]).includes(body.locale) ? body.locale : "zh-CN";
  const postLocale = resolvePostLocale(title, text, pageLocale);
  await db
    .prepare("INSERT INTO community_posts (id, category, locale, title, body, author_user_id, author_label, status, tags, images) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, category, postLocale, title, text, user.id, user.displayName, status, JSON.stringify(tags), JSON.stringify(images.slice(0, level.perks.maxImages)))
    .run();
  let pointsAwarded = 0;
  if (status === "published") {
    const r = await awardPoints(db, user.id, cfg.postPoints, "发帖", "post", id);
    pointsAwarded = r.awarded;
  }
  const post: CommunityPost = {
    id, category, locale: postLocale, title, body: text, authorUserId: user.id, authorLabel: user.displayName,
    status, official: false, pinnedHome: false, pinnedCategory: false, tags,
    images: images.slice(0, level.perks.maxImages), viewsCount: 0, likesCount: 0, commentsCount: 0,
    createdAt: nowIso(), updatedAt: nowIso(),
  };
  return ok({ post, pointsAwarded, blockedWord: blocked }, status === "published" ? 201 : 202);
}
