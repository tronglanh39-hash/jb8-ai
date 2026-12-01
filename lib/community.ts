/**
 * JB8.ai — 趣社区共享库（C 组 P0-3，V3.8 第 5 节 + 第 10 节）。
 *
 * 表（migration-003）：community_categories/posts/comments/likes/views/reports、
 * user_bans、ip_bans、notifications、user_sessions。
 * 表（migration-004）：user_points、points_ledger、checkins、level_config、
 * user_levels、points_config、community_settings、community_favorites/follows。
 *
 * 约定：
 * - 用户会话 Cookie 名 `jb8-user`，值是随机 token，
 *   `user_sessions.token_hash = sha256Hex(token)`（与用户中心共用约定，各自实现）。
 * - 积分：points_total 为累计赚取（只增不减，等级唯一依据）；
 *   points_available 为可用余额（扣分可减，最低 0）。
 * - 等级 V1–V10 按累计积分升级；V5 及以上发帖免审（先审后发也直接发布），
 *   但屏蔽词硬拦截与举报照常生效；手动降级置 manual_lock=1。
 * - IP 只存 SHA-256 哈希；浏览按 (post, viewer_hash, day) 去重；
 *   点赞/收藏/关注每人每对象一次，可取消。
 */
import { cookies } from "next/headers";
import { getDb, newId, nowIso, type D1Like } from "./d1";
import { sha256Hex } from "./auth";
import { detectTextLanguage } from "./translate";
import { insertNotification, notifyUserTemplated, resolveRecipientLocale } from "./notify";

export const USER_COOKIE = "jb8-user";

export const COMMUNITY_CATEGORIES = [
  { slug: "home", nameZh: "Web3", nameEn: "Web3", nameRu: "Web3" },
  { slug: "daily", nameZh: "日常生活", nameEn: "Daily", nameRu: "Повседневная жизнь" },
  { slug: "bazaar", nameZh: "自由集市", nameEn: "Bazaar", nameRu: "Базар" },
  { slug: "deals", nameZh: "羊毛分享", nameEn: "Deals & Savings", nameRu: "Скидки и акции" },
] as const;

export type CommunityCategorySlug = "home" | "daily" | "bazaar" | "deals";
/** 可直接投稿的分类：home 为聚合分类，不接受直接投稿。 */
export const POSTABLE_CATEGORIES: readonly string[] = ["daily", "bazaar", "deals"];

export const COMMUNITY_LOCALES = ["zh-CN", "en", "ru"] as const;
export function isCommunityLocale(locale: string): boolean {
  return (COMMUNITY_LOCALES as readonly string[]).includes(locale);
}

export const DEFAULT_BLOCKED_WORDS = ["诈骗", "传销", "色情", "赌博", "毒品", "刷单", "代孕", "贷款"];

export interface CommunityUser {
  id: string;
  email: string;
  displayName: string;
  status: string;
}

export interface CommunitySettings {
  reviewMode: "post" | "pre";
  blockedWords: string[];
  /**
   * 横幅内容字段（F 组 2026-11-26 起为历史遗留）：横幅内容已统一到广告系统，
   * 前台 getCommunityBanner 不再读这些字段；仅 bannerShowDetail 仍有效
   * （详情页是否显示横幅）。列保留，旧数据不删；后台不再编辑内容字段。
   */
  bannerEnabled: boolean;
  bannerTitle: string;
  bannerBody: string;
  bannerImageUrl: string;
  bannerTargetUrl: string;
  bannerShowDetail: boolean;
  bannerStartsAt: string | null;
  bannerEndsAt: string | null;
  googleCseId: string;
  googleCseConfigured: boolean;
}

export interface PointsConfig {
  checkinPoints: number;
  streakBonusPerDay: number;
  streakBonusCap: number;
  postPoints: number;
  commentPoints: number;
  likedPoints: number;
  favoritedPoints: number;
  recommendedPoints: number;
  reportPenalty: number;
  violationPenalty: number;
  dailyCap: number;
  postIntervalSeconds: number;
  commentIntervalSeconds: number;
  allowMakeupCheckin: boolean;
  makeupCheckinCost: number;
  makeupCheckinMax: number;
}

export interface LevelConfig {
  level: number;
  minPoints: number;
  name: string;
  badge: string;
  perks: Record<string, unknown>;
}

export interface LevelPerks {
  dailyPosts: number;
  dailyComments: number;
  maxImages: number;
  maxPostChars: number;
  recommendWeight: number;
  noReview: boolean;
}

export const DEFAULT_LEVEL_PERKS: LevelPerks = {
  dailyPosts: 10,
  dailyComments: 50,
  maxImages: 3,
  maxPostChars: 5000,
  recommendWeight: 1,
  noReview: false,
};

export function parsePerks(raw: string): LevelPerks {
  let p: Record<string, unknown> = {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) p = v as Record<string, unknown>;
  } catch {
    p = {};
  }
  // 种子/后台存的是 snake_case（daily_posts、no_review…），接口用 camelCase，在此归一化。
  const pick = (camel: string, snake: string, fallback: number | boolean): number | boolean => {
    const v = p[camel] ?? p[snake] ?? fallback;
    if (typeof fallback === "boolean") return v === true || v === 1 || v === "1" || v === "true";
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : (fallback as number);
  };
  return {
    dailyPosts: pick("dailyPosts", "daily_posts", DEFAULT_LEVEL_PERKS.dailyPosts) as number,
    dailyComments: pick("dailyComments", "daily_comments", DEFAULT_LEVEL_PERKS.dailyComments) as number,
    maxImages: pick("maxImages", "max_images", DEFAULT_LEVEL_PERKS.maxImages) as number,
    maxPostChars: pick("maxPostChars", "max_post_chars", DEFAULT_LEVEL_PERKS.maxPostChars) as number,
    recommendWeight: pick("recommendWeight", "recommend_weight", DEFAULT_LEVEL_PERKS.recommendWeight) as number,
    noReview: pick("noReview", "no_review", DEFAULT_LEVEL_PERKS.noReview) as boolean,
  };
}

export interface UserLevelInfo {
  level: number;
  name: string;
  badge: string;
  perks: LevelPerks;
  manualLock: boolean;
  pointsTotal: number;
  pointsAvailable: number;
  nextLevel: LevelConfig | null;
  nextMinPoints: number | null;
  progress: number; // 0–1，到下一级的进度；已满级为 1
}

export interface CommunityPost {
  id: string;
  category: string;
  /** 发帖语言（migration-007 列；旧库无此列时 publicPostRow 回 zh-CN）。 */
  locale: string;
  title: string;
  body: string;
  authorUserId: string;
  authorLabel: string;
  status: string;
  official: boolean;
  pinnedHome: boolean;
  pinnedCategory: boolean;
  tags: string[];
  images: string[];
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  /** 收藏数 / 分享数：publicPostRow 给 0 兜底，applyPostDisplayOverrides 合并自动实数或手动锁定值。 */
  favoritesCount?: number;
  sharesCount?: number;
  /** 被手动锁定的展示字段名（applyPostDisplayOverrides 填充）。 */
  manualCounts?: string[];
  createdAt: string;
  updatedAt: string;
  liked?: boolean;
  favorited?: boolean;
  followed?: boolean;
}

export interface CommunityComment {
  id: string;
  postId: string;
  parentId: string;
  authorUserId: string;
  authorLabel: string;
  body: string;
  status: string;
  helpfulCount: number;
  createdAt: string;
  replies?: CommunityComment[];
}

/* ------------------------------------------------------------------ */
/* 通用小工具                                                         */
/* ------------------------------------------------------------------ */

export function todayStr(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function yesterdayStr(date = new Date()): string {
  return new Date(date.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function clientIpFromHeaders(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim()
    || req.headers.get("x-real-ip")?.trim() || "";
}

export async function viewerHash(ip: string, ua: string): Promise<string> {
  return sha256Hex(`${ip}|${ua}`);
}

export function containsBlockedWord(text: string, words: string[]): string | null {
  const lower = text.toLowerCase();
  for (const w of words) {
    const word = w.trim();
    if (word && lower.includes(word.toLowerCase())) return word;
  }
  return null;
}

export function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * 发帖语言判定（P1 L-2）：正文+标题离线检测优先（lib/translate.ts
 * detectTextLanguage，免费、无外部调用），书写系统明确时取检测值；
 * 检测不确定（纯拉丁短文本等）时回退发帖页面语言。返回值恒为
 * translate.ts 支持的 9 语言之一；旧行缺 locale 时 publicPostRow
 * 仍回 zh-CN（见下方）。
 */
export function resolvePostLocale(
  title: string,
  body: string,
  pageLocale: string | null | undefined,
): string {
  return detectTextLanguage(`${title}\n${body}`, pageLocale ?? "zh-CN");
}

/**
 * 社区 UGC 标签规范化（P1 L-2）：NFKC + 去首尾空白 + 折叠内部空白。
 * 发帖保存与列表筛选共用，同一标签的不同空白写法不再算两个标签。
 */
export function normalizeCommunityTag(tag: string): string {
  return (tag ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

/**
 * 社区标签 URL 编码（P1 L-2）：标签链接的 ?tag= 值一律经
 * encodeURIComponent，URL 里不出现中文原文（浏览器地址栏显示
 * %E4%… 形式）；筛选时 URLSearchParams 自动解码回原文再匹配。
 */
export function encodeCommunityTag(tag: string): string {
  return encodeURIComponent(normalizeCommunityTag(tag));
}

export function publicPostRow(row: Record<string, unknown>): CommunityPost {
  return {
    id: String(row.id),
    category: String(row.category ?? ""),
    locale: String(row.locale ?? "zh-CN"),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    authorUserId: String(row.author_user_id ?? ""),
    authorLabel: String(row.author_label ?? ""),
    status: String(row.status ?? ""),
    official: Number(row.official ?? 0) === 1,
    pinnedHome: Number(row.pinned_home ?? 0) === 1,
    pinnedCategory: Number(row.pinned_category ?? 0) === 1,
    tags: parseJsonArray(typeof row.tags === "string" ? row.tags : null),
    images: parseJsonArray(typeof row.images === "string" ? row.images : null),
    viewsCount: Number(row.views_count ?? 0),
    likesCount: Number(row.likes_count ?? 0),
    commentsCount: Number(row.comments_count ?? 0),
    favoritesCount: 0,
    sharesCount: 0,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

/* ------------------------------------------------------------------ */
/* 用户会话与封禁                                                       */
/* ------------------------------------------------------------------ */

/** 按 token 查登录用户：会话须存在、未吊销、未过期；用户须存在且未被禁用。 */
export async function getUserByToken(db: D1Like, token: string | null | undefined): Promise<CommunityUser | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const sess = await db
    .prepare("SELECT user_id, expires_at, revoked_at FROM user_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: string; revoked_at: string | null }>();
  if (!sess || sess.revoked_at) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) return null;
  const user = await db
    .prepare("SELECT id, email, display_name, status FROM users WHERE id = ?")
    .bind(sess.user_id)
    .first<{ id: string; email: string | null; display_name: string; status: string }>();
  if (!user || user.status === "disabled") return null;
  return {
    id: user.id,
    email: user.email ?? "",
    displayName: user.display_name || user.email || "用户",
    status: user.status,
  };
}

/** 从 Cookie（jb8-user）读当前登录用户；未登录返回 null。 */
export async function getSessionUser(db: D1Like): Promise<CommunityUser | null> {
  const store = await cookies();
  return getUserByToken(db, store.get(USER_COOKIE)?.value);
}

/** 用户是否处于有效封禁期（revoked_at 为空且未过期）。 */
export async function isUserBanned(db: D1Like, userId: string): Promise<{ banned: boolean; reason: string; expiresAt: string | null }> {
  const row = await db
    .prepare("SELECT reason, expires_at FROM user_bans WHERE user_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at DESC LIMIT 1")
    .bind(userId, nowIso())
    .first<{ reason: string; expires_at: string | null }>();
  if (!row) return { banned: false, reason: "", expiresAt: null };
  return { banned: true, reason: row.reason, expiresAt: row.expires_at };
}

/** IP 是否被封（只存哈希；scope=write 只封写操作，all 才封只读）。 */
export async function getIpBan(db: D1Like, ipHash: string): Promise<{ banned: boolean; scope: string; reason: string }> {
  if (!ipHash) return { banned: false, scope: "", reason: "" };
  const row = await db
    .prepare("SELECT scope, reason FROM ip_bans WHERE ip_hash = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at DESC LIMIT 1")
    .bind(ipHash, nowIso())
    .first<{ scope: string; reason: string }>();
  if (!row) return { banned: false, scope: "", reason: "" };
  return { banned: true, scope: row.scope, reason: row.reason };
}

/** 封禁用户时吊销其全部登录会话（user_sessions.revoked_at）。 */
export async function revokeAllUserSessions(db: D1Like, userId: string): Promise<number> {
  const r = await db
    .prepare("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
    .bind(nowIso(), userId)
    .run();
  return r.meta?.changes ?? 0;
}

/**
 * 写一条站内通知（F2 G7：同时记录收件人语言到 notifications.locale；
 * 旧库无该列时回退无列写入。历史中文通知保持原样；新通知优先走
 * notifyUserTemplated（lib/notify.ts）按用户语言生成标题/正文）。
 */
export async function notifyUser(
  db: D1Like,
  userId: string,
  type: string,
  title: string,
  body: string,
  link = "",
): Promise<void> {
  if (!userId) return;
  const locale = await resolveRecipientLocale(db, userId);
  await insertNotification(db, { userId, type, title, body, link, locale: locale || "zh-CN" });
}

/* ------------------------------------------------------------------ */
/* 设置 / 积分规则 / 等级                                               */
/* ------------------------------------------------------------------ */

export const DEFAULT_SETTINGS: CommunitySettings = {
  reviewMode: "post",
  blockedWords: [...DEFAULT_BLOCKED_WORDS],
  bannerEnabled: false,
  bannerTitle: "",
  bannerBody: "",
  bannerImageUrl: "",
  bannerTargetUrl: "",
  bannerShowDetail: false,
  bannerStartsAt: null,
  bannerEndsAt: null,
  googleCseId: "",
  googleCseConfigured: false,
};

export async function getCommunitySettings(db: D1Like): Promise<CommunitySettings> {
  const row = await db
    .prepare("SELECT * FROM community_settings WHERE id = 'default'")
    .first<Record<string, unknown>>();
  if (!row) return { ...DEFAULT_SETTINGS };
  const mode = String(row.review_mode ?? "post");
  return {
    reviewMode: mode === "pre" ? "pre" : "post",
    blockedWords: parseJsonArray(typeof row.blocked_words === "string" ? row.blocked_words : null),
    bannerEnabled: Number(row.banner_enabled ?? 0) === 1,
    bannerTitle: String(row.banner_title ?? ""),
    bannerBody: String(row.banner_body ?? ""),
    bannerImageUrl: String(row.banner_image_url ?? ""),
    bannerTargetUrl: String(row.banner_target_url ?? ""),
    bannerShowDetail: Number(row.banner_show_detail ?? 0) === 1,
    bannerStartsAt: row.banner_starts_at ? String(row.banner_starts_at) : null,
    bannerEndsAt: row.banner_ends_at ? String(row.banner_ends_at) : null,
    googleCseId: String(row.google_cse_id ?? ""),
    googleCseConfigured: Number(row.google_cse_configured ?? 0) === 1,
  };
}

export const DEFAULT_POINTS_CONFIG: PointsConfig = {
  checkinPoints: 10,
  streakBonusPerDay: 2,
  streakBonusCap: 20,
  postPoints: 20,
  commentPoints: 5,
  likedPoints: 2,
  favoritedPoints: 3,
  recommendedPoints: 50,
  reportPenalty: 20,
  violationPenalty: 30,
  dailyCap: 100,
  postIntervalSeconds: 60,
  commentIntervalSeconds: 10,
  allowMakeupCheckin: false,
  makeupCheckinCost: 0,
  makeupCheckinMax: 0,
};

export async function getPointsConfig(db: D1Like): Promise<PointsConfig> {
  const row = await db
    .prepare("SELECT * FROM points_config WHERE id = 'default'")
    .first<Record<string, unknown>>();
  if (!row) return { ...DEFAULT_POINTS_CONFIG };
  return {
    checkinPoints: Number(row.checkin_points ?? DEFAULT_POINTS_CONFIG.checkinPoints),
    streakBonusPerDay: Number(row.streak_bonus_per_day ?? DEFAULT_POINTS_CONFIG.streakBonusPerDay),
    streakBonusCap: Number(row.streak_bonus_cap ?? DEFAULT_POINTS_CONFIG.streakBonusCap),
    postPoints: Number(row.post_points ?? DEFAULT_POINTS_CONFIG.postPoints),
    commentPoints: Number(row.comment_points ?? DEFAULT_POINTS_CONFIG.commentPoints),
    likedPoints: Number(row.liked_points ?? DEFAULT_POINTS_CONFIG.likedPoints),
    favoritedPoints: Number(row.favorited_points ?? DEFAULT_POINTS_CONFIG.favoritedPoints),
    recommendedPoints: Number(row.recommended_points ?? DEFAULT_POINTS_CONFIG.recommendedPoints),
    reportPenalty: Number(row.report_penalty ?? DEFAULT_POINTS_CONFIG.reportPenalty),
    violationPenalty: Number(row.violation_penalty ?? DEFAULT_POINTS_CONFIG.violationPenalty),
    dailyCap: Number(row.daily_cap ?? DEFAULT_POINTS_CONFIG.dailyCap),
    postIntervalSeconds: Number(row.post_interval_seconds ?? DEFAULT_POINTS_CONFIG.postIntervalSeconds),
    commentIntervalSeconds: Number(row.comment_interval_seconds ?? DEFAULT_POINTS_CONFIG.commentIntervalSeconds),
    allowMakeupCheckin: Number(row.allow_makeup_checkin ?? 0) === 1,
    makeupCheckinCost: Number(row.makeup_checkin_cost ?? 0),
    makeupCheckinMax: Number(row.makeup_checkin_max ?? 0),
  };
}

export async function getLevelConfigs(db: D1Like): Promise<LevelConfig[]> {
  const { results } = await db
    .prepare("SELECT level, min_points, name, badge, perks FROM level_config ORDER BY level ASC")
    .all<{ level: number; min_points: number; name: string; badge: string; perks: string }>();
  if (results.length === 0) {
    // migration-004 未应用时的兜底：只返回 V1，避免前台崩溃（不编造积分数据）。
    return [{ level: 1, minPoints: 0, name: "新手", badge: "🌱", perks: {} }];
  }
  return results.map((r) => ({
    level: r.level,
    minPoints: r.min_points,
    name: r.name,
    badge: r.badge,
    perks: safeParsePerks(r.perks),
  }));
}

function safeParsePerks(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** 按累计积分算出应属等级（取 min_points <= points 的最高级）。 */
export function levelForPoints(pointsTotal: number, levels: LevelConfig[]): LevelConfig {
  let cur = levels[0];
  for (const lv of levels) {
    if (pointsTotal >= lv.minPoints) cur = lv;
  }
  return cur;
}

export async function ensureUserPoints(db: D1Like, userId: string): Promise<{ pointsTotal: number; pointsAvailable: number }> {
  await db
    .prepare("INSERT OR IGNORE INTO user_points (user_id, points_total, points_available) VALUES (?, 0, 0)")
    .bind(userId)
    .run();
  const row = await db
    .prepare("SELECT points_total, points_available FROM user_points WHERE user_id = ?")
    .bind(userId)
    .first<{ points_total: number; points_available: number }>();
  return { pointsTotal: row?.points_total ?? 0, pointsAvailable: row?.points_available ?? 0 };
}

export async function getUserLevel(db: D1Like, userId: string): Promise<UserLevelInfo> {
  const points = await ensureUserPoints(db, userId);
  const levels = await getLevelConfigs(db);
  const computed = levelForPoints(points.pointsTotal, levels);
  await db
    .prepare("INSERT OR IGNORE INTO user_levels (user_id, level, manual_lock) VALUES (?, 1, 0)")
    .bind(userId)
    .run();
  const row = await db
    .prepare("SELECT level, manual_lock FROM user_levels WHERE user_id = ?")
    .bind(userId)
    .first<{ level: number; manual_lock: number }>();
  const manualLock = Number(row?.manual_lock ?? 0) === 1;
  // 未锁定且累计积分已够更高等级 → 自动升级。
  const currentLevel = row?.level ?? 1;
  const effectiveLevel = !manualLock && computed.level > currentLevel ? computed.level : currentLevel;
  if (effectiveLevel !== currentLevel) {
    await db
      .prepare("UPDATE user_levels SET level = ?, updated_at = ? WHERE user_id = ?")
      .bind(effectiveLevel, nowIso(), userId)
      .run();
    // F2 G7：升级通知按用户语言生成（zh/en 模板，其余语言回退英文并标注）。
    await notifyUserTemplated(db, userId, "level_up", "level_up", { level: effectiveLevel, points: computed.minPoints, name: computed.name }, "/zh-CN/community/mine");
  }
  const cfg = levels.find((l) => l.level === effectiveLevel) ?? computed;
  const next = levels.find((l) => l.level === effectiveLevel + 1) ?? null;
  const progress = next
    ? Math.min(1, Math.max(0, (points.pointsTotal - cfg.minPoints) / Math.max(1, next.minPoints - cfg.minPoints)))
    : 1;
  return {
    level: effectiveLevel,
    name: cfg.name,
    badge: cfg.badge,
    perks: parsePerks(JSON.stringify(cfg.perks)),
    manualLock,
    pointsTotal: points.pointsTotal,
    pointsAvailable: points.pointsAvailable,
    nextLevel: next,
    nextMinPoints: next?.minPoints ?? null,
    progress,
  };
}

export interface AwardResult {
  awarded: number;
  duplicate: boolean;
  capped: boolean;
  pointsTotal: number;
  pointsAvailable: number;
  level: number;
  leveledUp: boolean;
}

/**
 * 记积分。change > 0 为赚取（受每日上限与 ref 去重约束：同一 ref 只计一次）；
 * change < 0 为扣除（须填原因，不受上限约束，可用余额最低为 0，
 * points_total 累计值不动）。返回实际入账数与升级情况。
 */
export async function awardPoints(
  db: D1Like,
  userId: string,
  change: number,
  reason: string,
  refType = "",
  refId = "",
  opts: { bypassCap?: boolean } = {},
): Promise<AwardResult> {
  const before = await getUserLevel(db, userId);
  if (change === 0) {
    return { awarded: 0, duplicate: false, capped: false, pointsTotal: before.pointsTotal, pointsAvailable: before.pointsAvailable, level: before.level, leveledUp: false };
  }
  if (change > 0 && refType && refId) {
    const dup = await db
      .prepare("SELECT id FROM points_ledger WHERE user_id = ? AND ref_type = ? AND ref_id = ? LIMIT 1")
      .bind(userId, refType, refId)
      .first();
    if (dup) {
      return { awarded: 0, duplicate: true, capped: false, pointsTotal: before.pointsTotal, pointsAvailable: before.pointsAvailable, level: before.level, leveledUp: false };
    }
  }
  let actual = change;
  let capped = false;
  if (change > 0 && !opts.bypassCap) {
    const cfg = await getPointsConfig(db);
    const earned = await db
      .prepare("SELECT COALESCE(SUM(change_amount), 0) AS s FROM points_ledger WHERE user_id = ? AND change_amount > 0 AND ref_type != 'manual' AND substr(created_at, 1, 10) = ?")
      .bind(userId, todayStr())
      .first<{ s: number }>();
    const remaining = Math.max(0, cfg.dailyCap - (earned?.s ?? 0));
    if (remaining <= 0) {
      return { awarded: 0, duplicate: false, capped: true, pointsTotal: before.pointsTotal, pointsAvailable: before.pointsAvailable, level: before.level, leveledUp: false };
    }
    if (change > remaining) {
      actual = remaining;
      capped = true;
    }
  }
  const points = await ensureUserPoints(db, userId);
  const newTotal = change > 0 ? points.pointsTotal + actual : points.pointsTotal;
  const newAvailable = Math.max(0, points.pointsAvailable + actual);
  await db
    .prepare("INSERT INTO points_ledger (id, user_id, change_amount, reason, ref_type, ref_id) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId("pts"), userId, actual, reason, refType, refId)
    .run();
  await db
    .prepare("UPDATE user_points SET points_total = ?, points_available = ?, updated_at = ? WHERE user_id = ?")
    .bind(newTotal, newAvailable, nowIso(), userId)
    .run();
  const after = await getUserLevel(db, userId);
  return {
    awarded: actual,
    duplicate: false,
    capped,
    pointsTotal: newTotal,
    pointsAvailable: newAvailable,
    level: after.level,
    leveledUp: after.level > before.level,
  };
}

/* ------------------------------------------------------------------ */
/* 签到                                                                */
/* ------------------------------------------------------------------ */

export interface CheckinResult {
  alreadyToday: boolean;
  checkedIn: boolean;
  streak: number;
  pointsAwarded: number;
  nextReward: number;
  calendar: string[]; // 当月已签到日期 YYYY-MM-DD
}

/** 每日签到一次；连续签到额外奖励（每天 +streakBonusPerDay，上限 streakBonusCap）；断签清零。 */
export async function doCheckin(db: D1Like, userId: string, now = new Date()): Promise<CheckinResult> {
  const cfg = await getPointsConfig(db);
  const today = todayStr(now);
  const monthPrefix = today.slice(0, 7);
  const existing = await db
    .prepare("SELECT streak FROM checkins WHERE user_id = ? AND check_date = ?")
    .bind(userId, today)
    .first<{ streak: number }>();
  const { results: monthRows } = await db
    .prepare("SELECT check_date FROM checkins WHERE user_id = ? AND substr(check_date, 1, 7) = ? ORDER BY check_date ASC")
    .bind(userId, monthPrefix)
    .all<{ check_date: string }>();
  const calendar = monthRows.map((r) => r.check_date);
  if (existing) {
    return {
      alreadyToday: true,
      checkedIn: false,
      streak: existing.streak,
      pointsAwarded: 0,
      nextReward: cfg.checkinPoints + Math.min(cfg.streakBonusCap, existing.streak * cfg.streakBonusPerDay),
      calendar,
    };
  }
  const yesterday = await db
    .prepare("SELECT streak FROM checkins WHERE user_id = ? AND check_date = ?")
    .bind(userId, yesterdayStr(now))
    .first<{ streak: number }>();
  const streak = yesterday ? yesterday.streak + 1 : 1;
  const bonus = Math.min(cfg.streakBonusCap, (streak - 1) * cfg.streakBonusPerDay);
  const points = cfg.checkinPoints + bonus;
  await db
    .prepare("INSERT OR IGNORE INTO checkins (user_id, check_date, streak, points_awarded) VALUES (?, ?, ?, ?)")
    .bind(userId, today, streak, points)
    .run();
  const awarded = await awardPoints(db, userId, points, "每日签到", "checkin", today);
  const nextReward = cfg.checkinPoints + Math.min(cfg.streakBonusCap, streak * cfg.streakBonusPerDay);
  return {
    alreadyToday: false,
    checkedIn: true,
    streak,
    pointsAwarded: awarded.awarded,
    nextReward,
    calendar: [...calendar, today],
  };
}

export async function getCheckinStatus(db: D1Like, userId: string, now = new Date()): Promise<{ checkedInToday: boolean; streak: number; calendar: string[]; nextReward: number }> {
  const cfg = await getPointsConfig(db);
  const today = todayStr(now);
  const monthPrefix = today.slice(0, 7);
  const { results } = await db
    .prepare("SELECT check_date, streak FROM checkins WHERE user_id = ? AND substr(check_date, 1, 7) = ? ORDER BY check_date ASC")
    .bind(userId, monthPrefix)
    .all<{ check_date: string; streak: number }>();
  const todayRow = results.find((r) => r.check_date === today);
  const last = results[results.length - 1];
  const streak = todayRow?.streak ?? (last && last.check_date === yesterdayStr(now) ? last.streak : 0);
  return {
    checkedInToday: Boolean(todayRow),
    streak,
    calendar: results.map((r) => r.check_date),
    nextReward: cfg.checkinPoints + Math.min(cfg.streakBonusCap, streak * cfg.streakBonusPerDay),
  };
}

/* ------------------------------------------------------------------ */
/* 用户中心：积分 / 等级 / 签到摘要（F1，N02）                          */
/* ------------------------------------------------------------------ */

export interface AccountPointsSummary {
  pointsTotal: number;
  pointsAvailable: number;
  level: number;
  levelName: string;
  levelBadge: string;
  /** 下一级（无下一级时为 null，即已满级）。 */
  nextLevel: number | null;
  nextMinPoints: number | null;
  /** 距下一级的进度（0–1；满级为 1）。 */
  progress: number;
  checkedInToday: boolean;
  streak: number;
  nextCheckinReward: number;
}

/**
 * 用户中心“积分 / 等级 / 签到”区的一次性读数：读现有 user_points /
 * user_levels / checkins 三张表与已有接口（getUserLevel 会在积分
 * 已够更高等级时按既有规则自动升级并通知，与趣社区行为一致；
 * 无任何记录的新用户返回 0 分 / V1 / 未签到，不编造数据）。
 */
export async function getAccountPointsSummary(db: D1Like, userId: string): Promise<AccountPointsSummary> {
  const [level, checkin] = await Promise.all([getUserLevel(db, userId), getCheckinStatus(db, userId)]);
  return {
    pointsTotal: level.pointsTotal,
    pointsAvailable: level.pointsAvailable,
    level: level.level,
    levelName: level.name,
    levelBadge: level.badge,
    nextLevel: level.nextLevel?.level ?? null,
    nextMinPoints: level.nextMinPoints,
    progress: level.progress,
    checkedInToday: checkin.checkedInToday,
    streak: checkin.streak,
    nextCheckinReward: checkin.nextReward,
  };
}

/* ------------------------------------------------------------------ */
/* 帖子 / 评论 / 互动                                                   */
/* ------------------------------------------------------------------ */

export async function getPostById(db: D1Like, id: string): Promise<CommunityPost | null> {
  const row = await db
    .prepare("SELECT * FROM community_posts WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<Record<string, unknown>>();
  return row ? publicPostRow(row) : null;
}

/** 浏览去重：同一浏览者同一天同一帖只计一次；返回是否新计入。 */
export async function recordPostView(db: D1Like, postId: string, viewer: string): Promise<boolean> {
  const day = todayStr();
  const r = await db
    .prepare("INSERT OR IGNORE INTO community_views (post_id, viewer_hash, day) VALUES (?, ?, ?)")
    .bind(postId, viewer, day)
    .run();
  if ((r.meta?.changes ?? 0) === 0) return false;
  await db
    .prepare("UPDATE community_posts SET views_count = views_count + 1 WHERE id = ?")
    .bind(postId)
    .run();
  return true;
}

export async function getUserPostFlags(db: D1Like, postId: string, userId: string): Promise<{ liked: boolean; favorited: boolean; followed: boolean }> {
  const [like, fav, fol] = await Promise.all([
    db.prepare("SELECT id FROM community_likes WHERE target_type = 'post' AND target_id = ? AND user_key = ?").bind(postId, userId).first(),
    db.prepare("SELECT id FROM community_favorites WHERE post_id = ? AND user_id = ?").bind(postId, userId).first(),
    db.prepare("SELECT id FROM community_follows WHERE post_id = ? AND user_id = ?").bind(postId, userId).first(),
  ]);
  return { liked: Boolean(like), favorited: Boolean(fav), followed: Boolean(fol) };
}

/** 点赞切换：返回最新状态与计数；点赞时给作者记被点赞积分（每点赞者每帖只计一次）。 */
export async function togglePostLike(db: D1Like, postId: string, userId: string): Promise<{ liked: boolean; likesCount: number }> {
  const existing = await db
    .prepare("SELECT id FROM community_likes WHERE target_type = 'post' AND target_id = ? AND user_key = ?")
    .bind(postId, userId)
    .first();
  let liked: boolean;
  if (existing) {
    await db.prepare("DELETE FROM community_likes WHERE target_type = 'post' AND target_id = ? AND user_key = ?").bind(postId, userId).run();
    liked = false;
  } else {
    await db.prepare("INSERT OR IGNORE INTO community_likes (id, target_type, target_id, user_key) VALUES (?, 'post', ?, ?)").bind(newId("like"), postId, userId).run();
    liked = true;
  }
  const countRow = await db
    .prepare("SELECT COUNT(*) AS n FROM community_likes WHERE target_type = 'post' AND target_id = ?")
    .bind(postId)
    .first<{ n: number }>();
  const likesCount = countRow?.n ?? 0;
  await db.prepare("UPDATE community_posts SET likes_count = ? WHERE id = ?").bind(likesCount, postId).run();
  if (liked) {
    const post = await getPostById(db, postId);
    if (post && post.authorUserId && post.authorUserId !== userId) {
      const cfg = await getPointsConfig(db);
      await awardPoints(db, post.authorUserId, cfg.likedPoints, "帖子被点赞", "liked", `${postId}:${userId}`);
    }
  }
  return { liked, likesCount };
}

export async function toggleFavorite(db: D1Like, postId: string, userId: string): Promise<{ favorited: boolean }> {
  const existing = await db.prepare("SELECT id FROM community_favorites WHERE post_id = ? AND user_id = ?").bind(postId, userId).first();
  if (existing) {
    await db.prepare("DELETE FROM community_favorites WHERE post_id = ? AND user_id = ?").bind(postId, userId).run();
    return { favorited: false };
  }
  await db.prepare("INSERT OR IGNORE INTO community_favorites (id, post_id, user_id) VALUES (?, ?, ?)").bind(newId("fav"), postId, userId).run();
  const post = await getPostById(db, postId);
  if (post && post.authorUserId && post.authorUserId !== userId) {
    const cfg = await getPointsConfig(db);
    await awardPoints(db, post.authorUserId, cfg.favoritedPoints, "帖子被收藏", "favorited", `${postId}:${userId}`);
  }
  return { favorited: true };
}

export async function toggleFollow(db: D1Like, postId: string, userId: string): Promise<{ followed: boolean }> {
  const existing = await db.prepare("SELECT id FROM community_follows WHERE post_id = ? AND user_id = ?").bind(postId, userId).first();
  if (existing) {
    await db.prepare("DELETE FROM community_follows WHERE post_id = ? AND user_id = ?").bind(postId, userId).run();
    return { followed: false };
  }
  await db.prepare("INSERT OR IGNORE INTO community_follows (id, post_id, user_id) VALUES (?, ?, ?)").bind(newId("fol"), postId, userId).run();
  return { followed: true };
}

/** 评论树：顶级评论按时间升序，每条带回复（最多 50 条回复）。 */
export async function listComments(db: D1Like, postId: string): Promise<CommunityComment[]> {
  const { results } = await db
    .prepare("SELECT * FROM community_comments WHERE post_id = ? AND status = 'published' AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 200")
    .bind(postId)
    .all<Record<string, unknown>>();
  const map = new Map<string, CommunityComment>();
  const roots: CommunityComment[] = [];
  for (const r of results) {
    const c: CommunityComment = {
      id: String(r.id),
      postId: String(r.post_id),
      parentId: String(r.parent_id ?? ""),
      authorUserId: String(r.author_user_id ?? ""),
      authorLabel: String(r.author_label ?? ""),
      body: String(r.body ?? ""),
      status: String(r.status ?? ""),
      helpfulCount: Number(r.helpful_count ?? 0),
      createdAt: String(r.created_at ?? ""),
      replies: [],
    };
    map.set(c.id, c);
  }
  for (const c of map.values()) {
    if (c.parentId && map.has(c.parentId)) {
      const parent = map.get(c.parentId);
      if (parent && (parent.replies?.length ?? 0) < 50) parent.replies?.push(c);
    } else if (!c.parentId) {
      roots.push(c);
    }
  }
  return roots;
}

export async function refreshPostCounts(db: D1Like, postId: string): Promise<void> {
  const comments = await db
    .prepare("SELECT COUNT(*) AS n FROM community_comments WHERE post_id = ? AND status = 'published' AND deleted_at IS NULL")
    .bind(postId)
    .first<{ n: number }>();
  await db
    .prepare("UPDATE community_posts SET comments_count = ? WHERE id = ?")
    .bind(comments?.n ?? 0, postId)
    .run();
}

/* ------------------------------------------------------------------ */
/* 置顶横幅（F 组 2026-11-26，E 组 G5：统一到广告系统）                  */
/* 内容唯一来源是广告系统：广告位 COMMUNITY_BANNER（migration-009 预建）  */
/* 下 status='active' 的活动 + status='approved' 的素材，按优先级/权重/    */
/* 时间窗/语言取一条，与 lib/content.ts d1AdForSlot 同口径（此处本地写一份， */
/* 避免 content ↔ community 的导入环）。无有效投放时返回 null，前台隐藏。  */
/* community_settings.banner_* 为历史遗留字段（列保留，数据不删），自本轮起  */
/* 不再被前台读取；后台社区管理页也不再编辑它们，横幅内容只在 /admin/ads 里改。*/
/* 统计口径不变：曝光/点击写 ad_events，slot_code=COMMUNITY_BANNER。      */
/* ------------------------------------------------------------------ */

/** 趣社区置顶横幅广告位 code（广告系统 ad_slots.code）。 */
export const COMMUNITY_BANNER_SLOT_CODE = "COMMUNITY_BANNER";

export interface CommunityBanner {
  title: string;
  body: string;
  imageUrl: string;
  targetUrl: string;
  /** 命中活动的 id（仅供统计归属用，不展示）。 */
  campaignId: string;
}

export async function getCommunityBanner(db: D1Like, locale = "zh-CN"): Promise<CommunityBanner | null> {
  try {
    const slot = await db
      .prepare(`SELECT id, active FROM ad_slots WHERE code = ?`)
      .bind(COMMUNITY_BANNER_SLOT_CODE)
      .first<{ id: string; active: number }>();
    if (!slot || slot.active !== 1) return null;
    const now = nowIso();
    const row = await db
      .prepare(
        `SELECT camp.id AS campaign_id, c.title, c.body, c.image_url, c.target_url
           FROM ad_campaigns camp
           JOIN ad_creatives c ON c.id = camp.creative_id
          WHERE camp.slot_id = ? AND camp.status = 'active' AND c.status = 'approved'
            AND (camp.starts_at IS NULL OR camp.starts_at <= ?)
            AND (camp.ends_at IS NULL OR camp.ends_at >= ?)
            AND (camp.locale = '' OR camp.locale = ?)
          ORDER BY camp.priority DESC, camp.weight DESC, camp.created_at DESC
          LIMIT 1`,
      )
      .bind(slot.id, now, now, locale)
      .first<{ campaign_id: string; title: string; body: string; image_url: string; target_url: string }>();
    if (!row) return null;
    return {
      title: String(row.title ?? ""),
      body: String(row.body ?? ""),
      imageUrl: String(row.image_url ?? ""),
      targetUrl: String(row.target_url ?? ""),
      campaignId: String(row.campaign_id ?? ""),
    };
  } catch {
    // 广告表异常（旧库缺表等）时横幅隐藏，不阻塞社区页。
    return null;
  }
}

/** 横幅曝光/点击：与广告事件同口径（ad_events，viewer+day+type 去重）。 */
export async function recordBannerEvent(db: D1Like, type: "impression" | "click", viewer: string, campaignId = ""): Promise<boolean> {
  const day = todayStr();
  const dedupeKey = await sha256Hex(`community-banner|${type}|${viewer}|${day}`);
  const r = await db
    .prepare("INSERT OR IGNORE INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash) VALUES (?, ?, ?, 'COMMUNITY_BANNER', ?, ?)")
    .bind(newId("adevt"), type, campaignId || "community-banner", dedupeKey, viewer)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** 供前台页面直读：无 D1 时返回空列表，不编造。lang：帖子语言过滤
 * （P1 L-2）："" / "all" = 不过滤；其余值按 community_posts.locale
 * 精确匹配。调用方（列表页/API）负责把默认值算成界面语言。 */
export async function listPublishedPosts(
  db: D1Like | null,
  opts: { category?: string; sort?: string; tag?: string; lang?: string; limit?: number; offset?: number } = {},
): Promise<CommunityPost[]> {
  if (!db) return [];
  const { category, sort = "latest", tag, lang, limit = 20, offset = 0 } = opts;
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
  if (category === "home") {
    conds.push("(pinned_home = 1 OR official = 1)");
  }
  if (tag) {
    conds.push("tags LIKE ?");
    args.push(`%${tag}%`);
  }
  const order = sort === "hot"
    ? "ORDER BY (likes_count + comments_count * 3) DESC, created_at DESC"
    : "ORDER BY pinned_category DESC, created_at DESC";
  const { results } = await db
    .prepare(`SELECT * FROM community_posts WHERE ${conds.join(" AND ")} ${order} LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return results.map(publicPostRow);
}

/**
 * 官方帖按语言取数的回退链（C 组 2026-11-26，migration-007 的 locale 列）：
 * 请求语言 → en → 无（隐藏）。zh-CN 只取中文行；zh-TW 可读简体中文，
 * 故 zh-TW → zh-CN → en。中文行永远不作为非中文语言的回退。
 * lib/content.ts 的 d1OfficialPosts 用同一条链（两处各写一份，避免
 * content ↔ community 的导入环）。
 */
export function officialPostLocaleChain(locale: string): string[] {
  if (locale === "zh-CN") return ["zh-CN"];
  if (locale === "zh-TW") return ["zh-TW", "zh-CN", "en"];
  if (locale === "en") return ["en"];
  return [locale, "en"];
}

export async function listOfficialPosts(
  db: D1Like | null,
  limit = 10,
  locale?: string,
): Promise<CommunityPost[]> {
  if (!db) return [];
  if (locale) {
    try {
      for (const loc of officialPostLocaleChain(locale)) {
        const { results } = await db
          .prepare(
            "SELECT * FROM community_posts WHERE official = 1 AND status = 'published' AND deleted_at IS NULL AND locale = ? ORDER BY pinned_home DESC, created_at DESC LIMIT ?",
          )
          .bind(loc, limit)
          .all<Record<string, unknown>>();
        if (results.length > 0) return results.map(publicPostRow);
      }
      return [];
    } catch {
      // 旧库无 locale 列：回退不按语言过滤（迁移前的部署不 500）。
    }
  }
  const { results } = await db
    .prepare("SELECT * FROM community_posts WHERE official = 1 AND status = 'published' AND deleted_at IS NULL ORDER BY pinned_home DESC, created_at DESC LIMIT ?")
    .bind(limit)
    .all<Record<string, unknown>>();
  return results.map(publicPostRow);
}

/* ------------------------------------------------------------------ */
/* 社区分类管理（G7，C 组 2026-11-26）                                   */
/* ------------------------------------------------------------------ */

/**
 * 社区分类：表 community_categories（migration-003 已有，种子 4 行：
 * home/daily/bazaar/deals，含中英文名、排序、显隐）。
 * 前台唯一事实来源是这张表；COMMUNITY_CATEGORIES 常量只在表为空或
 * 读库失败时作回退（旧库/异常时不白屏）。
 * - slug 是主键：改名只改中英文显示名，不改 slug——帖子存的就是
 *   slug，改 slug 会让已有帖子掉分类。
 * - home 是聚合分类（pinned_home/official 聚合），不可删除、不可投稿；
 *   但可改名、排序、显隐（显隐只影响导航 pill，不影响已有帖子）。
 * - 显隐只影响导航与发帖表单；已有帖子仍可按原分类筛选、访问与搜索。
 */
export interface CommunityCategory {
  slug: string;
  nameZh: string;
  nameEn: string;
  /** 俄语名（migration-058；需母语者复核）。缺失时前台回退英文名。 */
  nameRu: string;
  sortOrder: number;
  active: boolean;
}

function communityCategoryRow(row: Record<string, unknown>): CommunityCategory {
  return {
    slug: String(row.slug ?? ""),
    nameZh: String(row.name_zh ?? ""),
    nameEn: String(row.name_en ?? ""),
    nameRu: String(row.name_ru ?? ""),
    sortOrder: Number(row.sort_order ?? 0),
    active: Number(row.active ?? 0) === 1,
  };
}

const FALLBACK_CATEGORIES: CommunityCategory[] = COMMUNITY_CATEGORIES.map((c, i) => ({
  slug: c.slug,
  nameZh: c.nameZh,
  nameEn: c.nameEn,
  nameRu: c.nameRu,
  sortOrder: i,
  active: true,
}));

/** 管理 API 序列化：与 GET 列表一致的蛇形字段。 */
export function toAdminCommunityCategory(c: CommunityCategory): {
  slug: string;
  name_zh: string;
  name_en: string;
  name_ru: string;
  sort_order: number;
  active: boolean;
} {
  return {
    slug: c.slug,
    name_zh: c.nameZh,
    name_en: c.nameEn,
    name_ru: c.nameRu,
    sort_order: c.sortOrder,
    active: c.active,
  };
}

/** 读全部分类（管理用，含已隐藏），按 sort_order 排序；表空/异常时回退常量。 */
export async function getCommunityCategories(db: D1Like): Promise<CommunityCategory[]> {
  try {
    const { results } = await db
      .prepare(
        "SELECT slug, name_zh, name_en, name_ru, sort_order, active FROM community_categories ORDER BY sort_order ASC, slug ASC",
      )
      .all<Record<string, unknown>>();
    if (results.length === 0) return [...FALLBACK_CATEGORIES];
    return results.map(communityCategoryRow);
  } catch {
    return [...FALLBACK_CATEGORIES];
  }
}

/** 前台导航/筛选用的分类（仅启用）；表空/异常时回退常量。 */
export async function getActiveCommunityCategories(db: D1Like): Promise<CommunityCategory[]> {
  return (await getCommunityCategories(db)).filter((c) => c.active);
}

/** 可直接投稿的分类（启用且非 home 聚合）。 */
export async function getPostableCommunityCategories(db: D1Like): Promise<CommunityCategory[]> {
  return (await getActiveCommunityCategories(db)).filter((c) => c.slug !== "home");
}

/** 全部已知 slug（含已隐藏；列表筛选与详情校验用，已有帖子不受显隐影响）。 */
export async function getCommunityCategorySlugs(db: D1Like): Promise<string[]> {
  return (await getCommunityCategories(db)).map((c) => c.slug);
}

export function isValidCategorySlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,29}$/.test(slug);
}

export interface CommunityCategoryInput {
  slug: string;
  nameZh: string;
  nameEn: string;
  nameRu: string;
  sortOrder: number;
  active: boolean;
}

/** 校验新建分类的请求体（slug/中英文名/排序/显隐）。 */
export function validateCommunityCategoryInput(
  body: unknown,
): { value: CommunityCategoryInput } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "请求体须为 JSON 对象" };
  }
  const b = body as Record<string, unknown>;
  const slug = typeof b.slug === "string" ? b.slug.trim().toLowerCase() : "";
  const nameZh = typeof b.name_zh === "string" ? b.name_zh.trim() : "";
  const nameEn = typeof b.name_en === "string" ? b.name_en.trim() : "";
  const nameRu = typeof b.name_ru === "string" ? b.name_ru.trim() : "";
  const sortRaw = typeof b.sort_order === "number" ? b.sort_order : Number(b.sort_order);
  const sortOrder = Number.isFinite(sortRaw) ? Math.trunc(sortRaw) : 0;
  if (!isValidCategorySlug(slug)) {
    return { error: "slug 须为 1–30 位小写字母、数字或连字符，且以字母或数字开头" };
  }
  if (!nameZh || nameZh.length > 30) return { error: "中文名必填，且不超过 30 字" };
  if (!nameEn || nameEn.length > 30) return { error: "英文名必填，且不超过 30 字" };
  if (nameRu.length > 30) return { error: "俄语名不超过 30 字" };
  if (sortOrder < 0 || sortOrder > 9999) return { error: "排序须在 0–9999 之间" };
  return {
    value: {
      slug,
      nameZh,
      nameEn,
      nameRu,
      sortOrder,
      active: b.active === undefined ? true : b.active === true || b.active === 1,
    },
  };
}

export async function createCommunityCategory(
  db: D1Like,
  input: CommunityCategoryInput,
): Promise<{ category: CommunityCategory } | { error: string }> {
  const dup = await db
    .prepare("SELECT slug FROM community_categories WHERE slug = ?")
    .bind(input.slug)
    .first<{ slug: string }>();
  if (dup) return { error: `分类 ${input.slug} 已存在` };
  await db
    .prepare(
      "INSERT INTO community_categories (slug, name_zh, name_en, name_ru, sort_order, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(input.slug, input.nameZh, input.nameEn, input.nameRu, input.sortOrder, input.active ? 1 : 0, nowIso())
    .run();
  return {
    category: {
      slug: input.slug,
      nameZh: input.nameZh,
      nameEn: input.nameEn,
      nameRu: input.nameRu,
      sortOrder: input.sortOrder,
      active: input.active,
    },
  };
}

export async function updateCommunityCategory(
  db: D1Like,
  slug: string,
  patch: { nameZh?: string; nameEn?: string; nameRu?: string; sortOrder?: number; active?: boolean },
): Promise<{ category: CommunityCategory } | { error: string }> {
  const row = await db
    .prepare("SELECT slug, name_zh, name_en, name_ru, sort_order, active FROM community_categories WHERE slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  if (!row) return { error: "分类不存在" };
  const next = communityCategoryRow(row);
  if (patch.nameZh !== undefined) {
    const v = patch.nameZh.trim();
    if (!v || v.length > 30) return { error: "中文名必填，且不超过 30 字" };
    next.nameZh = v;
  }
  if (patch.nameEn !== undefined) {
    const v = patch.nameEn.trim();
    if (!v || v.length > 30) return { error: "英文名必填，且不超过 30 字" };
    next.nameEn = v;
  }
  if (patch.nameRu !== undefined) {
    const v = patch.nameRu.trim();
    if (v.length > 30) return { error: "俄语名不超过 30 字" };
    next.nameRu = v;
  }
  if (patch.sortOrder !== undefined) {
    if (!Number.isFinite(patch.sortOrder) || patch.sortOrder < 0 || patch.sortOrder > 9999) {
      return { error: "排序须在 0–9999 之间" };
    }
    next.sortOrder = Math.trunc(patch.sortOrder);
  }
  if (patch.active !== undefined) next.active = patch.active;
  await db
    .prepare("UPDATE community_categories SET name_zh = ?, name_en = ?, name_ru = ?, sort_order = ?, active = ? WHERE slug = ?")
    .bind(next.nameZh, next.nameEn, next.nameRu, next.sortOrder, next.active ? 1 : 0, slug)
    .run();
  return { category: next };
}

/**
 * 删除分类：home 聚合分类不可删；仍有未删帖子的分类不可删（先隐藏分类，
 * 已有帖子不受影响；帖子删完/移走后方可删除）。帖子本身绝不随分类删除。
 */
export async function deleteCommunityCategory(
  db: D1Like,
  slug: string,
): Promise<{ ok: true } | { error: string }> {
  if (slug === "home") return { error: "home 为聚合分类，不可删除（可改名、排序或隐藏）" };
  const row = await db
    .prepare("SELECT slug FROM community_categories WHERE slug = ?")
    .bind(slug)
    .first<{ slug: string }>();
  if (!row) return { error: "分类不存在" };
  const count = await db
    .prepare("SELECT COUNT(*) AS n FROM community_posts WHERE category = ? AND deleted_at IS NULL")
    .bind(slug)
    .first<{ n: number }>();
  const n = count?.n ?? 0;
  if (n > 0) return { error: `该分类下还有 ${n} 条帖子，不可删除；可先隐藏分类，已有帖子不受影响` };
  await db.prepare("DELETE FROM community_categories WHERE slug = ?").bind(slug).run();
  return { ok: true };
}

export function dbOrNull(): D1Like | null {
  return getDb();
}
