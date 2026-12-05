/**
 * JB8.ai — 用户积分 / 等级 / 签到读数（用户中心能力，非社区帖子能力）。
 *
 * 2026-12-05 趣社区下架阶段 1：从 lib/community.ts 迁出（原定义位置，
 * 逐行搬运、行为不变）。积分余额与流水是用户资产（D-03：社区积分停发，
 * 余额/流水保留）；签到积分保留。社区侧的发帖/评论/点赞记分
 * （awardPoints / doCheckin）仍在 lib/community.ts，随阶段 2 删除；
 * 本文件只留“读数”：等级、签到状态、用户中心摘要。
 */
import { nowIso, type D1Like } from "./d1";
import { notifyUserTemplated } from "./notify";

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

export function todayStr(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function yesterdayStr(date = new Date()): string {
  return new Date(date.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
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
    await notifyUserTemplated(db, userId, "level_up", "level_up", { level: effectiveLevel, points: computed.minPoints, name: computed.name }, "/zh-CN/account");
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
