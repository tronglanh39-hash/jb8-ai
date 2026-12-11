/**
 * JB8.ai — 点击榜单（B 组，V3.8 §4.3 / V3.7 §4.3）。
 *
 * 数据来源：platform_clicks 真实点击事件，按
 * COUNT(DISTINCT viewer_hash || '|' || day) 聚合去重（同一浏览者同一天
 * 对同一平台只计一次）；无数据时返回空列表，前台显示“暂无数据”，绝不编造。
 * 榜单配置读 leaderboard_config（单行 id='default'），手动干预读
 * leaderboard_overrides（pin 置顶 / hide 隐藏 / exclude 排除统计）。
 */
import { cache } from "react";
import type { D1Like } from "./d1";
import { writeAudit } from "./audit";

export type LeaderboardRange = "today" | "week" | "month";
export const LEADERBOARD_RANGES: LeaderboardRange[] = ["today", "week", "month"];

/**
 * 榜单点击数最小展示样本（P1 A-3，2026-11-30；2026-12-02 CTO 决定 A：10 → 3）：
 * 某范围去重点击 < 3 时不显示具体数字，只显示排名。生产三档最高仅月 9、
 * 周 7、日 1，旧阈值 10 下全榜数字位都是“–”；降到 3 后周榜前三
 * （BC.GAME 7、Binance 6、Shuffle 5）与月榜 9 均可见，1–2 次点击仍隐藏。
 * 后台 leaderboard_config 暂无此配置项，故先写死为代码常量（后续可迁入
 * 后台配置，届时以前台常量为默认值）；阈值对 today/week/month 三档统一生效。
 */
export const LEADERBOARD_MIN_CLICKS_TO_SHOW = 3;

/**
 * 榜单下方“小样本说明”的显示边界（2026-12-02 CTO 决定 B）：
 * 某范围最大去重点击 < 10 时，榜单下方显示可见说明“样本尚小、数字仅供参考”
 * （沿用 A-3 原阈值 10：低于此的样本数字有误导性）；样本长大后说明自动消失。
 */
export const LEADERBOARD_SMALL_SAMPLE_MAX = 10;

/** 某范围点击数是否达到可展示的最小样本（P1 A-3；与上常量同一口径，组件与测试共用）。 */
export function isLeaderboardClickVisible(
  clicks: number,
  minClicks: number = LEADERBOARD_MIN_CLICKS_TO_SHOW,
): boolean {
  return Number.isFinite(clicks) && clicks >= minClicks;
}

/** 每个范围覆盖的天数（含当天）。 */
export const RANGE_DAYS: Record<LeaderboardRange, number> = {
  today: 1,
  week: 7,
  month: 30,
};

export function parseRange(v: unknown, fallback: LeaderboardRange = "week"): LeaderboardRange {
  return v === "today" || v === "week" || v === "month" ? v : fallback;
}

/** UTC 日期 YYYY-MM-DD（榜单 day 字段口径，与 /api/track/click 一致）。 */
export function dayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 某范围的起始 day（含当天往前推 RANGE_DAYS 天）。 */
export function rangeStartDay(range: LeaderboardRange, now = new Date()): string {
  const start = new Date(now.getTime() - (RANGE_DAYS[range] - 1) * 24 * 60 * 60 * 1000);
  return dayString(start);
}

/** 上一等长周期的起始 / 结束 day（增长率排序用）。 */
export function prevPeriod(range: LeaderboardRange, now = new Date()): { start: string; end: string } {
  const days = RANGE_DAYS[range];
  const end = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  return { start: dayString(start), end: dayString(end) };
}

export interface LeaderboardItem {
  slug: string;
  name: string;
  clicks: number;
  /** 相对上一等长周期的点击变化（仅 sort_rule='growth' 时填充）。 */
  growth?: number;
  /** 平台分类（W-6 白名单门控用；getLeaderboard 填充）。 */
  category?: string;
  /**
   * 榜单卡要点（W-6，CasinoGuru 式 4 条混列优缺点；getLeaderboard 仅对
   * 已审核通过的平台填充，来自 leaderboard_reviews.highlights_json）。
   * 无审核要点时为空数组——不编造要点。
   */
  highlights?: LeaderboardHighlight[];
}

export interface LeaderboardOverride {
  platform_slug: string;
  action: "pin" | "hide" | "exclude";
  sort_order: number;
}

export interface LeaderboardConfig {
  enabled: boolean;
  limitCount: number;
  defaultRange: LeaderboardRange;
  sortRule: "clicks" | "growth";
  position: "right" | "bottom" | "hidden";
}

export const DEFAULT_LEADERBOARD_CONFIG: LeaderboardConfig = {
  enabled: true,
  limitCount: 10,
  defaultRange: "week",
  sortRule: "clicks",
  position: "right",
};

/** 纯函数：把手动干预应用到已按点击量排好的榜单上。pin 置顶（按 sort_order），hide/exclude 移除。 */
export function applyOverrides(
  items: LeaderboardItem[],
  overrides: LeaderboardOverride[],
  limit: number,
): LeaderboardItem[] {
  const bySlug = new Map(overrides.map((o) => [o.platform_slug, o]));
  const kept = items.filter((it) => {
    const o = bySlug.get(it.slug);
    return !o || o.action === "pin";
  });
  const pinned = kept
    .filter((it) => bySlug.get(it.slug)?.action === "pin")
    .sort(
      (a, b) =>
        (bySlug.get(a.slug)?.sort_order ?? 0) - (bySlug.get(b.slug)?.sort_order ?? 0) ||
        b.clicks - a.clicks,
    );
  const rest = kept.filter((it) => bySlug.get(it.slug)?.action !== "pin");
  return [...pinned, ...rest].slice(0, Math.max(1, limit));
}

/**
 * 读榜单配置；无行或读失败时返回默认值（不抛错、不编造数据）。
 *
 * 包一层 React cache()（2026-12-11 1102-nonpaid）：同一请求内页面与
 * getLeaderboard() 各读一次（/en/apps 总览页、类目页、/api/leaderboard
 * 均有此重复），未缓存时每次都是一次 D1 往返；/en/apps 单次渲染本就
 * 约 17 次 D1 往返、逼近 Workers 免费版 10ms CPU 上限，重复查询是
 * 可直接砍掉的固定成本。配置是单行静态数据，请求内去重无正确性风险；
 * 跨请求仍每次重读，后台改配置下一请求即生效（与 getDictionary /
 * getSiteTexts 同款写法；请求外调用退化为不去重、不报错）。
 */
export const getLeaderboardConfig = cache(
  async (db: D1Like): Promise<LeaderboardConfig> => {
    try {
      const row = await db
        .prepare(
          "SELECT enabled, limit_count, default_range, sort_rule, position FROM leaderboard_config WHERE id = 'default' LIMIT 1",
        )
        .first<{
          enabled: number;
          limit_count: number;
          default_range: string;
          sort_rule: string;
          position: string;
        }>();
      if (!row) return { ...DEFAULT_LEADERBOARD_CONFIG };
      return {
        enabled: row.enabled === 1,
        limitCount: Math.min(20, Math.max(1, row.limit_count ?? 10)),
        defaultRange: parseRange(row.default_range, "week"),
        sortRule: row.sort_rule === "growth" ? "growth" : "clicks",
        position: row.position === "bottom" || row.position === "hidden" ? row.position : "right",
      };
    } catch {
      return { ...DEFAULT_LEADERBOARD_CONFIG };
    }
  },
);

export async function getLeaderboardOverrides(db: D1Like): Promise<LeaderboardOverride[]> {
  try {
    const { results } = await db
      .prepare("SELECT platform_slug, action, sort_order FROM leaderboard_overrides ORDER BY sort_order ASC")
      .all<{ platform_slug: string; action: string; sort_order: number }>();
    return results
      .filter((r) => r.action === "pin" || r.action === "hide" || r.action === "exclude")
      .map((r) => ({
        platform_slug: r.platform_slug,
        action: r.action as LeaderboardOverride["action"],
        sort_order: r.sort_order ?? 0,
      }));
  } catch {
    return [];
  }
}

/**
 * 取榜单。返回 { items, updatedAt }；无点击数据时 items 为 []。
 * sortRule='growth' 时按（本期点击 − 上期点击）排序并填充 growth。
 */
export async function getLeaderboard(
  db: D1Like,
  opts: { range?: LeaderboardRange; limit?: number; now?: Date } = {},
): Promise<{ items: LeaderboardItem[]; updatedAt: string; range: LeaderboardRange; config: LeaderboardConfig }> {
  const config = await getLeaderboardConfig(db);
  const range = opts.range ?? config.defaultRange;
  const limit = opts.limit ?? config.limitCount;
  const now = opts.now ?? new Date();
  const start = rangeStartDay(range, now);
  const updatedAt = new Date().toISOString();
  if (!config.enabled) {
    return { items: [], updatedAt, range, config };
  }
  const { results } = await db
    .prepare(
      `SELECT c.platform_slug AS slug, p.name AS name, p.category AS category,
              COUNT(DISTINCT c.viewer_hash || '|' || c.day) AS clicks
         FROM platform_clicks c
         JOIN platforms p ON p.slug = c.platform_slug
        WHERE c.day >= ? AND p.active = 1 AND p.deleted_at IS NULL
        GROUP BY c.platform_slug, p.name, p.category
        ORDER BY clicks DESC`,
    )
    .bind(start)
    .all<{ slug: string; name: string; category: string; clicks: number }>();
  let items: LeaderboardItem[] = results.map((r) => ({
    slug: r.slug,
    name: r.name,
    category: r.category,
    clicks: r.clicks,
    highlights: [],
  }));
  if (config.sortRule === "growth") {
    const prev = prevPeriod(range, now);
    const { results: prevRows } = await db
      .prepare(
        `SELECT platform_slug AS slug, COUNT(DISTINCT viewer_hash || '|' || day) AS clicks
           FROM platform_clicks WHERE day >= ? AND day <= ? GROUP BY platform_slug`,
      )
      .bind(prev.start, prev.end)
      .all<{ slug: string; clicks: number }>();
    const prevMap = new Map(prevRows.map((r) => [r.slug, r.clicks]));
    items = items
      .map((it) => ({ ...it, growth: it.clicks - (prevMap.get(it.slug) ?? 0) }))
      .sort((a, b) => (b.growth ?? 0) - (a.growth ?? 0) || b.clicks - a.clicks);
  }
  const overrides = await getLeaderboardOverrides(db);
  // W-6 门控（白名单 + 审核）：在手动干预之前过滤，置顶不能复活未通过
  // 审核的平台。表不存在（迁移 053 未应用）时返回 null，门控跳过、按旧
  // 行为放行；表存在但为空时门控收紧（白名单空 = 全禁；无通过记录 = 全禁）。
  items = await applyLeaderboardGates(db, items);
  items = applyOverrides(items, overrides, limit);
  return { items, updatedAt, range, config };
}

/** 某批平台在某范围内的去重点击数（类目页“热度”排序用）。 */
export async function getClickCounts(
  db: D1Like,
  slugs: string[],
  range: LeaderboardRange = "week",
  now = new Date(),
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const s of slugs) out.set(s, 0);
  if (slugs.length === 0) return out;
  try {
    const placeholders = slugs.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT platform_slug AS slug, COUNT(DISTINCT viewer_hash || '|' || day) AS clicks
           FROM platform_clicks WHERE platform_slug IN (${placeholders}) AND day >= ?
          GROUP BY platform_slug`,
      )
      .bind(...slugs, rangeStartDay(range, now))
      .all<{ slug: string; clicks: number }>();
    for (const r of results) out.set(r.slug, r.clicks);
  } catch {
    // 读失败返回全 0，不阻塞列表展示。
  }
  return out;
}

// ---------------------------------------------------------------------------
// W-6：点击榜单白名单 + 内容安全审核（2026-11-30，五阶段整改第二批 W-F）。
// 对标：CasinoGuru 榜单卡 4 条要点混列优缺点（含 "No live chat" 这类缺点
// 直写）、AskGamblers 投诉统计卡。表结构见
// database/migration-053-leaderboard-whitelist-20261130.sql（只写未执行）。
//
// 门控语义（getLeaderboard 内生效）：
//   1. 白名单：平台 category 须在 leaderboard_whitelist 内；
//   2. 审核：平台须在 leaderboard_reviews 有一条 status='approved' 的记录；
//      无记录 / pending / rejected 一律不展示（新上榜与改动后重新送审时
//      状态回 pending，即自动下榜，直到再次通过）。
//   3. 榜单卡要点：仅已通过平台附带 highlights（审核时提交的 4 条要点）。
//
// “表不存在”与“表存在但为空”必须区分：前者是迁移 053 未应用的旧库，
// 门控跳过、保持旧行为（否则旧库/旧测试一部署即空榜）；后者是迁移已应用
// 且管理员尚未放行任何内容，门控收紧、榜单如实为空。读失败（非缺表错误）
// 同样跳过门控、不阻塞榜单展示，与本文件既有的读失败回退口径一致。
// ---------------------------------------------------------------------------

/** 白名单允许的分类（与 platforms.category 口径一致，另含 fun-web）。 */
export const LEADERBOARD_WHITELIST_CATEGORIES = ["cex", "dex", "casino", "fun-web"] as const;
export type LeaderboardWhitelistCategory = (typeof LEADERBOARD_WHITELIST_CATEGORIES)[number];

/** 榜单卡要点种类：优点 pro / 缺点 con（缺点直写，不只写优点）。 */
export type LeaderboardHighlightKind = "pro" | "con";

export interface LeaderboardHighlight {
  kind: LeaderboardHighlightKind;
  text: string;
}

/** 榜单卡要点条数（CasinoGuru 式：每卡 4 条，混列优缺点）。 */
export const LEADERBOARD_CARD_HIGHLIGHT_COUNT = 4;

/** 单条要点文字上限（防超长文案撑爆榜单卡）。 */
export const LEADERBOARD_HIGHLIGHT_MAX_LENGTH = 120;

export type LeaderboardReviewStatus = "pending" | "approved" | "rejected";

export interface LeaderboardReview {
  platform_slug: string;
  status: LeaderboardReviewStatus;
  reason: string;
  highlights: LeaderboardHighlight[];
  submitted_by: string;
  reviewed_by: string;
  updated_at: string;
}

export interface LeaderboardReviewQueueItem {
  slug: string;
  name: string;
  category: string;
  /** 近 30 天去重点击（送审队列排序用；无点击但有审核记录时为 0）。 */
  clicks: number;
  /** 无审核记录时为 null（= 待送审，同样不展示）。 */
  status: LeaderboardReviewStatus | null;
  updated_at: string | null;
}

/** 审核写操作的调用方身份（与 lib/audit.ts writeAudit 的 actor 口径一致）。 */
export interface LeaderboardActor {
  id?: string;
  email: string;
}

/** 是否“表不存在”错误（迁移 053 未应用的旧库；与 lib/d1.ts 的缺列回退同理）。 */
function isMissingTableError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /no such table/i.test(m);
}

/**
 * 读一行：区分“表不存在”（返回 { missing: true }）、“无记录”（row null）
 * 与“其他读错误”（返回 { error }）。写操作入口用它，勿把缺表误判为无记录。
 */
async function readRow<T>(
  query: Promise<T | null>,
): Promise<{ row: T | null } | { missing: true } | { error: string }> {
  try {
    return { row: await query };
  } catch (e) {
    if (isMissingTableError(e)) return { missing: true };
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

const MISSING_TABLE_MESSAGE = "白名单/审核表不存在：请先应用 migration-053。";

/**
 * 校验榜单卡要点：须正好 4 条，每条有 pro/con 标注与非空文字（≤120 字），
 * 且优缺点混列——至少 1 条优点与至少 1 条缺点。返回 { highlights } 或 { error }，
 * error 为面向管理员的中文说明（后台 UI 直接展示）。
 */
export function validateCardHighlights(
  input: unknown,
): { highlights: LeaderboardHighlight[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "榜单卡要点须为 4 条（优点与缺点混列）。" };
  if (input.length !== LEADERBOARD_CARD_HIGHLIGHT_COUNT) {
    return { error: `榜单卡要点须正好 ${LEADERBOARD_CARD_HIGHLIGHT_COUNT} 条，当前为 ${input.length} 条。` };
  }
  const highlights: LeaderboardHighlight[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return { error: "每条要点须含种类（优点/缺点）与文字。" };
    const kind = (item as { kind?: unknown }).kind;
    const text = String((item as { text?: unknown }).text ?? "").trim();
    if (kind !== "pro" && kind !== "con") return { error: "每条要点须标注优点（pro）或缺点（con）。" };
    if (!text) return { error: "要点文字不可为空。" };
    if (text.length > LEADERBOARD_HIGHLIGHT_MAX_LENGTH) {
      return { error: `单条要点不超过 ${LEADERBOARD_HIGHLIGHT_MAX_LENGTH} 字。` };
    }
    highlights.push({ kind, text });
  }
  const pros = highlights.filter((h) => h.kind === "pro").length;
  const cons = highlights.length - pros;
  if (pros === 0 || cons === 0) {
    return { error: "4 条要点须混列优缺点：至少 1 条优点与至少 1 条缺点（含缺点直写，不只写优点）。" };
  }
  return { highlights };
}

/** 安全解析存库的 highlights_json：非法/不合规时返回 []，不抛错、不编造要点。 */
export function parseCardHighlights(json: unknown): LeaderboardHighlight[] {
  try {
    const value = typeof json === "string" ? JSON.parse(json) : json;
    const checked = validateCardHighlights(value);
    return "highlights" in checked ? checked.highlights : [];
  } catch {
    return [];
  }
}

/**
 * 读白名单分类。返回 null = 表不存在（迁移 053 未应用）；返回 [] = 表存在
 * 但白名单为空（ fail closed：榜单为空）。调用方须区分两者。
 */
export async function getLeaderboardWhitelist(db: D1Like): Promise<string[] | null> {
  try {
    const { results } = await db
      .prepare("SELECT category FROM leaderboard_whitelist ORDER BY category ASC")
      .all<{ category: string }>();
    return results.map((r) => r.category);
  } catch (e) {
    if (isMissingTableError(e)) return null;
    return null;
  }
}

/** 读全部审核记录（按平台 slug 索引）。返回 null = 表不存在（迁移 053 未应用）。 */
export async function getLeaderboardReviews(db: D1Like): Promise<Map<string, LeaderboardReview> | null> {
  try {
    const { results } = await db
      .prepare(
        "SELECT platform_slug, status, reason, highlights_json, submitted_by, reviewed_by, updated_at FROM leaderboard_reviews ORDER BY updated_at DESC",
      )
      .all<{
        platform_slug: string;
        status: string;
        reason: string;
        highlights_json: string;
        submitted_by: string;
        reviewed_by: string;
        updated_at: string;
      }>();
    const map = new Map<string, LeaderboardReview>();
    for (const r of results) {
      if (r.status !== "pending" && r.status !== "approved" && r.status !== "rejected") continue;
      map.set(r.platform_slug, {
        platform_slug: r.platform_slug,
        status: r.status,
        reason: r.reason ?? "",
        highlights: parseCardHighlights(r.highlights_json ?? "[]"),
        submitted_by: r.submitted_by ?? "",
        reviewed_by: r.reviewed_by ?? "",
        updated_at: r.updated_at ?? "",
      });
    }
    return map;
  } catch (e) {
    if (isMissingTableError(e)) return null;
    return null;
  }
}

/**
 * 对已按点击量排好的榜单应用 W-6 门控（白名单 + 审核），并给已通过平台
 * 附带榜单卡要点。任一表不存在时对应门控跳过（旧库兼容，见文件头注释）。
 */
export async function applyLeaderboardGates(
  db: D1Like,
  items: LeaderboardItem[],
): Promise<LeaderboardItem[]> {
  const whitelist = await getLeaderboardWhitelist(db);
  const reviews = await getLeaderboardReviews(db);
  if (whitelist === null && reviews === null) return items;
  return items
    .filter((it) => {
      if (whitelist !== null && !whitelist.includes(it.category ?? "")) return false;
      if (reviews !== null) {
        const review = reviews.get(it.slug);
        if (!review || review.status !== "approved") return false;
      }
      return true;
    })
    .map((it) => ({
      ...it,
      highlights:
        reviews !== null && reviews.get(it.slug)?.status === "approved"
          ? (reviews.get(it.slug)?.highlights ?? [])
          : [],
    }));
}

/** 白名单：加入一个分类。重复加入为 no-op（仍记一条审计，便于追溯重复操作）。 */
export async function setWhitelistCategory(
  db: D1Like,
  category: string,
  actor: LeaderboardActor,
): Promise<{ ok: true } | { error: string }> {
  if (!(LEADERBOARD_WHITELIST_CATEGORIES as readonly string[]).includes(category)) {
    return { error: `分类不在白名单可选范围：${LEADERBOARD_WHITELIST_CATEGORIES.join(" / ")}。` };
  }
  const beforeRes = await readRow(
    db
      .prepare("SELECT category, added_by, added_at FROM leaderboard_whitelist WHERE category = ?")
      .bind(category)
      .first<Record<string, unknown>>(),
  );
  if ("missing" in beforeRes) return { error: MISSING_TABLE_MESSAGE };
  if ("error" in beforeRes) return { error: `读取白名单失败：${beforeRes.error}` };
  const before = beforeRes.row;
  await db
    .prepare("INSERT OR IGNORE INTO leaderboard_whitelist (category, added_by) VALUES (?, ?)")
    .bind(category, actor.email)
    .run();
  const after = await db
    .prepare("SELECT category, added_by, added_at FROM leaderboard_whitelist WHERE category = ?")
    .bind(category)
    .first<Record<string, unknown>>();
  await writeAudit(db, actor, "leaderboard.whitelist.add", "leaderboard_whitelist", category, before ?? null, after ?? null);
  return { ok: true };
}

/** 白名单：移除一个分类（移除后该分类平台立即从榜单消失，记审计）。 */
export async function removeWhitelistCategory(
  db: D1Like,
  category: string,
  actor: LeaderboardActor,
): Promise<{ ok: true } | { error: string }> {
  const beforeRes = await readRow(
    db
      .prepare("SELECT category, added_by, added_at FROM leaderboard_whitelist WHERE category = ?")
      .bind(category)
      .first<Record<string, unknown>>(),
  );
  if ("missing" in beforeRes) return { error: MISSING_TABLE_MESSAGE };
  if ("error" in beforeRes) return { error: `读取白名单失败：${beforeRes.error}` };
  const before = beforeRes.row;
  if (!before) return { error: `分类 ${category} 不在白名单中，无需移除。` };
  await db.prepare("DELETE FROM leaderboard_whitelist WHERE category = ?").bind(category).run();
  await writeAudit(db, actor, "leaderboard.whitelist.remove", "leaderboard_whitelist", category, before, null);
  return { ok: true };
}

/**
 * 送审：平台上榜审核（新上榜 / 改动后重新送审都走这里）。
 * 提交即 status='pending'——已通过的平台重新送审后也先下榜，直到再次通过。
 * highlights 须通过 validateCardHighlights（正好 4 条、优缺点混列）。
 */
export async function submitLeaderboardReview(
  db: D1Like,
  platformSlug: string,
  highlightsInput: unknown,
  actor: LeaderboardActor,
): Promise<{ ok: true } | { error: string }> {
  const slug = platformSlug.trim();
  if (!slug) return { error: "platform_slug 为必填。" };
  const checked = validateCardHighlights(highlightsInput);
  if ("error" in checked) return { error: checked.error };
  const platformRes = await readRow(
    db.prepare("SELECT slug, name FROM platforms WHERE slug = ?").bind(slug).first<{ slug: string; name: string }>(),
  );
  if ("missing" in platformRes) return { error: "平台表不存在，无法送审。" };
  if ("error" in platformRes) return { error: `读取平台失败：${platformRes.error}` };
  if (!platformRes.row) return { error: `平台不存在：${slug}。` };
  const beforeRes = await readRow(
    db
      .prepare("SELECT * FROM leaderboard_reviews WHERE platform_slug = ?")
      .bind(slug)
      .first<Record<string, unknown>>(),
  );
  if ("missing" in beforeRes) return { error: MISSING_TABLE_MESSAGE };
  if ("error" in beforeRes) return { error: `读取审核记录失败：${beforeRes.error}` };
  const before = beforeRes.row;
  await db
    .prepare(
      `INSERT INTO leaderboard_reviews (platform_slug, status, reason, highlights_json, submitted_by, reviewed_by, updated_at)
       VALUES (?, 'pending', '', ?, ?, '', datetime('now'))
       ON CONFLICT(platform_slug) DO UPDATE SET status = 'pending', reason = '',
         highlights_json = excluded.highlights_json, submitted_by = excluded.submitted_by,
         reviewed_by = '', updated_at = datetime('now')`,
    )
    .bind(slug, JSON.stringify(checked.highlights), actor.email)
    .run();
  const after = await db
    .prepare("SELECT * FROM leaderboard_reviews WHERE platform_slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  await writeAudit(db, actor, "leaderboard.review.submit", "leaderboard_reviews", slug, before ?? null, after ?? null);
  return { ok: true };
}

/**
 * 审核决定：通过 / 驳回。须已有送审记录；通过时该记录须带有合规的 4 条要点
 * （送审时已校验，此处再验一次防旧数据）；驳回时 reason 必填。
 */
export async function decideLeaderboardReview(
  db: D1Like,
  platformSlug: string,
  decision: "approved" | "rejected",
  reason: string,
  actor: LeaderboardActor,
): Promise<{ ok: true } | { error: string }> {
  const slug = platformSlug.trim();
  if (!slug) return { error: "platform_slug 为必填。" };
  if (decision !== "approved" && decision !== "rejected") return { error: "decision 须为 approved 或 rejected。" };
  const cleanReason = reason.trim();
  if (decision === "rejected" && !cleanReason) return { error: "驳回须填写原因（记审计）。" };
  const beforeRes = await readRow(
    db
      .prepare("SELECT * FROM leaderboard_reviews WHERE platform_slug = ?")
      .bind(slug)
      .first<Record<string, unknown>>(),
  );
  if ("missing" in beforeRes) return { error: MISSING_TABLE_MESSAGE };
  if ("error" in beforeRes) return { error: `读取审核记录失败：${beforeRes.error}` };
  const before = beforeRes.row;
  if (!before) return { error: `该平台没有送审记录：${slug}，请先提交送审（含 4 条要点）。` };
  if (decision === "approved" && parseCardHighlights((before as { highlights_json?: string }).highlights_json ?? "[]").length === 0) {
    return { error: "通过前须先提交合规的 4 条要点（含至少 1 条缺点），请先重新送审。" };
  }
  await db
    .prepare(
      "UPDATE leaderboard_reviews SET status = ?, reason = ?, reviewed_by = ?, updated_at = datetime('now') WHERE platform_slug = ?",
    )
    .bind(decision, cleanReason, actor.email, slug)
    .run();
  const after = await db
    .prepare("SELECT * FROM leaderboard_reviews WHERE platform_slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  await writeAudit(
    db,
    actor,
    decision === "approved" ? "leaderboard.review.approve" : "leaderboard.review.reject",
    "leaderboard_reviews",
    slug,
    before,
    after ?? null,
  );
  return { ok: true };
}

/**
 * 审核队列：近 30 天有去重点击的平台 + 已有审核记录的平台（即使 30 天内
 * 无点击），按点击量倒序。供后台审核页做首轮/日常审核通过用；返回 null =
 * 审核表不存在（迁移 053 未应用），调用方据此显示“迁移未应用”提示。
 */
export async function getLeaderboardReviewQueue(
  db: D1Like,
  now = new Date(),
): Promise<LeaderboardReviewQueueItem[] | null> {
  try {
    const start = rangeStartDay("month", now);
    const { results } = await db
      .prepare(
        `SELECT p.slug AS slug, p.name AS name, p.category AS category,
                COUNT(DISTINCT c.viewer_hash || '|' || c.day) AS clicks,
                r.status AS status, r.updated_at AS updated_at
           FROM platforms p
           LEFT JOIN platform_clicks c ON c.platform_slug = p.slug AND c.day >= ?
           LEFT JOIN leaderboard_reviews r ON r.platform_slug = p.slug
          WHERE p.active = 1 AND p.deleted_at IS NULL
          GROUP BY p.slug, p.name, p.category, r.status, r.updated_at
         HAVING clicks > 0 OR status IS NOT NULL
          ORDER BY clicks DESC, slug ASC`,
      )
      .bind(start)
      .all<{ slug: string; name: string; category: string; clicks: number; status: string | null; updated_at: string | null }>();
    return results.map((r) => ({
      slug: r.slug,
      name: r.name,
      category: r.category,
      clicks: r.clicks ?? 0,
      status: r.status === "pending" || r.status === "approved" || r.status === "rejected" ? r.status : null,
      updated_at: r.updated_at,
    }));
  } catch (e) {
    if (isMissingTableError(e)) return null;
    return null;
  }
}
