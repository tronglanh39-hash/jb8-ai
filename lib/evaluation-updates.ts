/**
 * 六维评测“最新动态”数据层（迁移 066）。
 * 契约见 docs 方案 UPDATES_PLAN.md §6.4：公开读只返回已发布动态，
 * 迁移未应用时回退空态，绝不 500。
 *
 * 游标格式：`published_at|sort_order|id`（三段；前端视为不透明字符串，
 * 原样回传即可）。方案 §6.4 写的是 `published_at|id`，但 §6.3 规定
 * “同时间按 sort_order DESC, id DESC”——两段游标无法精确定位
 * sort_order 不同的同时间条目（会跳条），故游标多带一段 sort_order；
 * 解析时兼容两段旧格式（sort_order 缺省为 0）。
 *
 * 首屏置顶规则：首屏（无游标）先取置顶（is_pinned=1，已发布，
 * 最多 MAX_PINNED=3 条），再取时间流（is_pinned=0，已发布，
 * limit 条）；置顶不计入 limit（方案 §6.4“置顶项在首屏单独取”）。
 * 后续页只走时间流（置顶项已在首屏出现，不再重复进入时间流）。
 * nextCursor 为末条时间项的游标；时间流不足 limit 条时为 null。
 */
import type { D1Like } from "./d1";
import { isMissingColumnError } from "./d1";
import { isResearchDaily } from "./featured-feed";
import type { ModuleId } from "./evaluation";

/** 契约文件 re-export ModuleId：公开 API 与 Feed 组件可直接从此处取类型。 */
export type { ModuleId } from "./evaluation";

export const UPDATE_CHANNELS = [
  "x",
  "telegram",
  "youtube",
  "blog",
  "discord",
  "medium",
  "reddit",
  "other",
] as const;
export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

export type UpdateKind = "official" | "hot";
export type UpdateStatus = "draft" | "published" | "archived";

/** 置顶上限（方案 §4.2：置顶数建议上限 3 条；pin 路由强制执行）。 */
export const MAX_PINNED = 3;

export interface UpdateItem {
  id: number;
  platformSlug: string;
  module: ModuleId;
  channel: UpdateChannel;
  kind: UpdateKind;
  title: string;
  summary: string | null;
  url: string;
  mediaUrl: string | null;
  publishedAt: string; // ISO
  isPinned: boolean;
  accountHandle: string | null;
  /**
   * 研报日报（展示层判定，与首页动态流同口径，见 lib/featured-feed.ts
   * isResearchDaily）：标题 "X Research:" + 摘要含 "daily"，用入库原文判定。
   * UpdateCard 据此打“日报 · 昨日回顾”徽章 + 标覆盖日；不参与排序。
   */
  isResearchDaily?: boolean;
}

export interface UpdatesPage {
  items: UpdateItem[];
  nextCursor: string | null;
}

export interface ListPublishedUpdatesOpts {
  module?: ModuleId;
  brand?: string;
  channel?: UpdateChannel;
  kind?: UpdateKind;
  limit?: number;
  cursor?: string | null;
  /**
   * 请求语言：非中文时账号 handle 按品牌域 `account_handle:<accountId>`
   * 译文行覆盖（evaluation_translations，迁移 074），缺译文回退中文原文。
   * 不传 / zh-CN 时不查译文，行为不变。
   */
  locale?: string | null;
}

const FEED_SELECT = `SELECT u.id, u.platform_slug AS platformSlug, u.module, u.channel,
  u.kind, u.title, u.summary, u.url, u.media_url AS mediaUrl,
  u.published_at AS publishedAt, u.sort_order AS sortOrder, u.is_pinned AS isPinned,
  u.account_id AS accountId,
  a.handle AS accountHandle
FROM evaluation_updates u LEFT JOIN evaluation_accounts a ON a.id = u.account_id`;

/** 迁移 066 未应用（缺表）时返回 true：调用方回退空态，不 500。 */
export function isUpdatesUnavailableError(e: unknown): boolean {
  if (isMissingColumnError(e)) return true;
  const m = e instanceof Error ? e.message : String(e);
  return /no such table: evaluation_(accounts|updates)/i.test(m);
}

function toUpdateItem(r: Record<string, unknown>, handleTranslations?: Map<string, string>): UpdateItem {
  const accountHandle = r.accountHandle == null ? null : String(r.accountHandle);
  // 账号 handle 译文覆盖：key 为 `${platformSlug}|${accountId}`；无译文回退原文。
  const translated =
    handleTranslations && r.accountId != null && accountHandle !== null
      ? handleTranslations.get(`${String(r.platformSlug)}|${Number(r.accountId)}`)
      : undefined;
  return {
    id: Number(r.id),
    platformSlug: String(r.platformSlug),
    module: r.module as ModuleId,
    channel: r.channel as UpdateChannel,
    kind: r.kind as UpdateKind,
    title: String(r.title),
    summary: r.summary == null ? null : String(r.summary),
    url: String(r.url),
    mediaUrl: r.mediaUrl == null ? null : String(r.mediaUrl),
    publishedAt: String(r.publishedAt),
    isPinned: Number(r.isPinned) === 1,
    accountHandle: translated ?? accountHandle,
    // 研报日报判定用入库原文（翻译前），与首页动态流同一口径。
    isResearchDaily: isResearchDaily(
      String(r.title),
      r.summary == null ? null : String(r.summary),
    ),
  };
}

/**
 * 账号 handle 按语言译文（evaluation_translations 品牌域行，
 * field = `account_handle:<accountId>`）。
 * 迁移 074 的 CHECK 只允许 brand / fund_risk / history_snapshot 三种
 * entity_type，account 无法单独建实体——账号本身挂在品牌下
 * （evaluation_accounts.platform_slug），故译文行挂 brand 域，key 含
 * accountId 以区分同一品牌下的多个账号。
 * 无 locale / zh-CN / 无行 / 表未建时返回空 Map，调用方回退原文，不抛错。
 */
export async function getAccountHandleTranslations(
  db: D1Like,
  locale: string | null | undefined,
  keys: Array<{ brand: string; accountId: number }>,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!db || !locale || locale === "zh-CN" || keys.length === 0) return out;
  const brands = [...new Set(keys.map((k) => k.brand))];
  try {
    const placeholders = brands.map(() => "?").join(", ");
    const { results } = await db
      .prepare(
        `SELECT entity_key, field, text FROM evaluation_translations
         WHERE status = 'published' AND locale = ? AND entity_type = 'brand'
         AND field LIKE 'account_handle:%' AND entity_key IN (${placeholders})`,
      )
      .bind(locale, ...brands)
      .all<Record<string, unknown>>();
    for (const r of results) {
      const accountId = Number(String(r.field).slice("account_handle:".length));
      if (!Number.isFinite(accountId)) continue;
      out.set(`${String(r.entity_key)}|${accountId}`, String(r.text));
    }
  } catch {
    return out;
  }
  return out;
}

/**
 * 原始行 → UpdateItem（locale 非中文时覆盖 accountHandle 译文；公开 API
 * 与 SSE 流共用同一口径）。rows 须含 FEED_SELECT 的 accountId 列。
 */
export async function toLocalizedUpdateItems(
  db: D1Like,
  locale: string | null | undefined,
  rows: Array<Record<string, unknown>>,
): Promise<UpdateItem[]> {
  const translations = await getAccountHandleTranslations(
    db,
    locale,
    rows
      .filter((r) => r.accountId != null)
      .map((r) => ({ brand: String(r.platformSlug), accountId: Number(r.accountId) })),
  );
  return rows.map((r) => toUpdateItem(r, translations));
}

function cursorOf(r: Record<string, unknown>): string {
  return `${String(r.publishedAt)}|${Number(r.sortOrder ?? 0)}|${Number(r.id)}`;
}

/**
 * 解析游标。接受三段 `published_at|sort_order|id` 与两段
 * `published_at|id`（sort_order 缺省 0）；非法游标返回 null（当作首屏）。
 */
function parseCursor(cursor: string | null | undefined): {
  publishedAt: string;
  sortOrder: number;
  id: number;
} | null {
  if (!cursor) return null;
  const parts = cursor.split("|");
  if (parts.length === 2) {
    const id = Number(parts[1]);
    if (!parts[0] || !Number.isFinite(id)) return null;
    return { publishedAt: parts[0], sortOrder: 0, id };
  }
  if (parts.length === 3) {
    const sortOrder = Number(parts[1]);
    const id = Number(parts[2]);
    if (!parts[0] || !Number.isFinite(sortOrder) || !Number.isFinite(id)) return null;
    return { publishedAt: parts[0], sortOrder, id };
  }
  return null;
}

/** 已发布动态流（公开读）。迁移未应用时返回空页，不抛错。 */
export async function listPublishedUpdates(
  db: D1Like,
  opts: ListPublishedUpdatesOpts,
): Promise<UpdatesPage> {
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? 10) || 10, 1), 50);
  const firstPage = !opts.cursor;
  try {
    // 筛选条件（同一组条件，外层用 u. 前缀，置顶子查询用无前缀列名）。
    const conds = (prefix: string): { sql: string[]; args: unknown[] } => {
      const sql: string[] = [`${prefix}status = 'published'`];
      const args: unknown[] = [];
      if (opts.module) {
        sql.push(`${prefix}module = ?`);
        args.push(opts.module);
      }
      if (opts.brand) {
        sql.push(`${prefix}platform_slug = ?`);
        args.push(opts.brand);
      }
      if (opts.channel) {
        sql.push(`${prefix}channel = ?`);
        args.push(opts.channel);
      }
      if (opts.kind) {
        sql.push(`${prefix}kind = ?`);
        args.push(opts.kind);
      }
      return { sql, args };
    };
    const outer = conds("u.");
    const inner = conds("");
    const order = "ORDER BY u.published_at DESC, u.sort_order DESC, u.id DESC";
    const innerOrder = "ORDER BY published_at DESC, sort_order DESC, id DESC";
    // 置顶子查询：首屏展示的前 MAX_PINNED 条置顶（时间流须排除它们，避免重复；
    // 第 4 条及以后的置顶仍进时间流——公开流首屏只取前 3 条置顶，见 §4.2）。
    const pinnedSub = `u.id NOT IN (SELECT id FROM evaluation_updates WHERE ${inner.sql.join(" AND ")} AND is_pinned = 1 ${innerOrder} LIMIT ${MAX_PINNED})`;

    let pinned: Record<string, unknown>[] = [];
    if (firstPage) {
      const { results } = await db
        .prepare(
          `${FEED_SELECT} WHERE ${outer.sql.join(" AND ")} AND u.is_pinned = 1 ${order} LIMIT ?`,
        )
        .bind(...outer.args, MAX_PINNED)
        .all<Record<string, unknown>>();
      pinned = results;
    }

    const timeConds = [...outer.sql, pinnedSub];
    const timeArgs: unknown[] = [...outer.args, ...inner.args];
    const cur = parseCursor(opts.cursor);
    if (cur) {
      timeConds.push(
        `(u.published_at < ? OR (u.published_at = ? AND u.sort_order < ?) OR (u.published_at = ? AND u.sort_order = ? AND u.id < ?))`,
      );
      timeArgs.push(
        cur.publishedAt,
        cur.publishedAt,
        cur.sortOrder,
        cur.publishedAt,
        cur.sortOrder,
        cur.id,
      );
    }
    const { results: timeRows } = await db
      .prepare(
        `${FEED_SELECT} WHERE ${timeConds.join(" AND ")} ${order} LIMIT ?`,
      )
      .bind(...timeArgs, limit)
      .all<Record<string, unknown>>();

    const items = await toLocalizedUpdateItems(db, opts.locale, [...pinned, ...timeRows]);
    const nextCursor =
      timeRows.length === limit ? cursorOf(timeRows[timeRows.length - 1]) : null;
    return { items, nextCursor };
  } catch (e) {
    if (isUpdatesUnavailableError(e)) return { items: [], nextCursor: null };
    throw e;
  }
}
