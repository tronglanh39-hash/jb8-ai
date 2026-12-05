/**
 * 平台详情页“平台动向”左列“重大事件”数据层（迁移 071）。
 * 契约见 docs/PLATFORM_UPDATES_DESIGN_20261201.md §3.1：公开读只返回
 * 已发布事件，迁移未应用时回退空态，绝不 500。
 *
 * 排序与游标与 listPublishedUpdates（lib/evaluation-updates.ts）完全一致：
 * 置顶（is_pinned=1，已发布，首屏最多 MAX_PINNED=3 条，不计入 limit）→
 * published_at DESC, sort_order DESC, id DESC；游标 `published_at|sort_order|id`
 * （三段，兼容两段旧格式）。
 *
 * 过滤（设计文档 §2.4 第 4 层 + §3.1）：
 * status='published' + source_url 非空 + 平台未下架（platforms.deleted_at
 * IS NULL，二次查询；平台行不存在或 platforms 表不存在时视为未下架，
 * 事件照常展示——创建时 API 层已校验 slug 存在，见 §3.3）。
 *
 * MajorEventItem 形状由本文件定死（设计文档 §3.1）：Lane B（后台管理）
 * 与 Lane C（实时推送）不许改。
 *
 * 多语种（迁移 076）：translations_json 存 {locale: {title, summary}}；
 * listPublishedMajorEvents 可传 locale，非中文语种优先读译文、缺译文
 * 回退中文原文；076 未应用（缺列）时重试无译文列查询，仍返回中文原文。
 */
import type { D1Like } from "./d1";
import { isMissingColumnError } from "./d1";
import { MAX_PINNED } from "./evaluation-updates";

/** 事件类型枚举（D4 一次定准，10 项；新增类型须再发迁移）。 */
export const MAJOR_EVENT_TYPES = [
  "listing",
  "delisting",
  "partnership",
  "product_launch",
  "security_incident",
  "regulatory",
  "funding",
  "rebrand",
  "maintenance",
  "other",
] as const;
export type MajorEventType = (typeof MAJOR_EVENT_TYPES)[number];

export type MajorEventStatus = "draft" | "published" | "archived";

/**
 * 重大事件公开读形状（定死，B/C lane 不许改）。
 * sourceUrl 为前台“查看原文”出站链接（新标签页，不走 Affiliate、
 * 不标 sponsored，与 UpdateCard 同规则）。
 */
export interface MajorEventItem {
  id: number;
  platformSlug: string;
  title: string;
  summary: string | null;
  eventType: string; // listing | delisting | … | other（见 MAJOR_EVENT_TYPES）
  sourceName: string;
  sourceUrl: string;
  publishedAt: string; // ISO
  isPinned: boolean;
}

export interface MajorEventsPage {
  items: MajorEventItem[];
  nextCursor: string | null;
}

export interface ListPublishedMajorEventsOpts {
  brand: string;
  limit?: number;
  cursor?: string | null;
  /**
   * 请求语言（迁移 076）：非中文语种优先读 translations_json 对应语种
   * 译文，缺译文回退中文原文（与 evaluation evidence 回退口径一致）。
   * 不传 / zh-CN 时直接用中文原文。
   */
  locale?: string | null;
}

/** 译文 JSON 形状：{ [locale]: { title?: string; summary?: string; sourceName?: string } }。 */
export type MajorEventTranslations = Record<
  string,
  { title?: string; summary?: string; sourceName?: string }
>;

function parseTranslationsJson(raw: unknown): MajorEventTranslations | null {
  if (raw == null) return null;
  try {
    const v: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    return v as MajorEventTranslations;
  } catch {
    return null; // 非法 JSON → 回退中文原文，不 500。
  }
}

/**
 * 按 locale 取译文标题/摘要：有该语种且 title 非空即用译文，缺译文或
 * 译文为空时逐字段回退中文原文。zh-CN（及无 locale）直接用原文。
 */
export function localizeMajorEvent(
  title: string,
  summary: string | null,
  translationsJson: unknown,
  locale?: string | null,
): { title: string; summary: string | null } {
  if (!locale || locale === "zh-CN") return { title, summary };
  const t = parseTranslationsJson(translationsJson)?.[locale];
  if (!t || typeof t !== "object") return { title, summary };
  const locTitle = typeof t.title === "string" && t.title.trim() ? t.title : title;
  const locSummary =
    typeof t.summary === "string" && t.summary.trim() ? t.summary : summary;
  return { title: locTitle, summary: locSummary };
}

/**
 * 按 locale 取译文来源名：translations_json.<locale>.sourceName 非空即用，
 * 缺译文回退中文原文（与 title/summary 逐字段回退口径一致；localizeMajorEvent
 * 只管标题/摘要，来源名单独取——其既有测试断言返回形状为 {title, summary}）。
 */
export function localizeSourceName(
  sourceName: string,
  translationsJson: unknown,
  locale?: string | null,
): string {
  if (!locale || locale === "zh-CN") return sourceName;
  const t = parseTranslationsJson(translationsJson)?.[locale];
  if (!t || typeof t !== "object") return sourceName;
  const loc = t.sourceName;
  return typeof loc === "string" && loc.trim() ? loc : sourceName;
}

const FEED_SELECT = `SELECT e.id, e.platform_slug AS platformSlug,
  e.title, e.summary, e.event_type AS eventType,
  e.source_name AS sourceName, e.source_url AS sourceUrl,
  e.published_at AS publishedAt, e.sort_order AS sortOrder, e.is_pinned AS isPinned,
  e.translations_json AS translationsJson
FROM platform_major_events e`;

/** 076 未应用（缺 translations_json 列）时的旧查询：只取中文原文。 */
const FEED_SELECT_LEGACY = `SELECT e.id, e.platform_slug AS platformSlug,
  e.title, e.summary, e.event_type AS eventType,
  e.source_name AS sourceName, e.source_url AS sourceUrl,
  e.published_at AS publishedAt, e.sort_order AS sortOrder, e.is_pinned AS isPinned
FROM platform_major_events e`;

/** 迁移 071 未应用（缺表）时返回 true：调用方回退空态，不 500。 */
export function isMajorEventsUnavailableError(e: unknown): boolean {
  if (isMissingColumnError(e)) return true;
  const m = e instanceof Error ? e.message : String(e);
  return /no such table: platform_major_events/i.test(m);
}

function isMissingPlatformsTableError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /no such table: platforms/i.test(m);
}

function toMajorEventItem(r: Record<string, unknown>, locale?: string | null): MajorEventItem {
  const { title, summary } = localizeMajorEvent(
    String(r.title),
    r.summary == null ? null : String(r.summary),
    r.translationsJson,
    locale,
  );
  return {
    id: Number(r.id),
    platformSlug: String(r.platformSlug),
    title,
    summary,
    eventType: String(r.eventType),
    sourceName: localizeSourceName(String(r.sourceName), r.translationsJson, locale),
    sourceUrl: String(r.sourceUrl),
    publishedAt: String(r.publishedAt),
    isPinned: Number(r.isPinned) === 1,
  };
}

function cursorOf(r: Record<string, unknown>): string {
  return `${String(r.publishedAt)}|${Number(r.sortOrder ?? 0)}|${Number(r.id)}`;
}

/**
 * 解析游标。接受三段 `published_at|sort_order|id` 与两段
 * `published_at|id`（sort_order 缺省 0）；非法游标返回 null（当作首屏）。
 * 与 listPublishedUpdates 的解析规则一致。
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

/**
 * 平台是否已下架。platforms 行不存在 → 视为未下架（事件照常展示）；
 * platforms 表本身不存在（如旧库 / scratch 库）→ 同样视为未下架。
 */
async function isPlatformDelisted(db: D1Like, brand: string): Promise<boolean> {
  try {
    const row = await db
      .prepare("SELECT deleted_at AS deletedAt FROM platforms WHERE slug = ?")
      .bind(brand)
      .first<{ deletedAt: string | null }>();
    return row !== null && row.deletedAt !== null;
  } catch (e) {
    if (isMissingPlatformsTableError(e)) return false;
    throw e;
  }
}

/** 已发布重大事件流（公开读）。迁移未应用时返回空页，不抛错。 */
export async function listPublishedMajorEvents(
  db: D1Like,
  opts: ListPublishedMajorEventsOpts,
): Promise<MajorEventsPage> {
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? 5) || 5, 1), 50);
  const firstPage = !opts.cursor;
  const run = async (select: string): Promise<MajorEventsPage> => {
    // 平台已下架 → 整列按空处理（事件行保留在库里，仅公开读过滤）。
    if (await isPlatformDelisted(db, opts.brand)) {
      return { items: [], nextCursor: null };
    }
    // 筛选条件（同一组条件，外层用 e. 前缀，置顶子查询用无前缀列名）。
    const conds = (prefix: string): { sql: string[]; args: unknown[] } => {
      const sql: string[] = [
        `${prefix}status = 'published'`,
        // §2.4 第 4 层兜底：无来源链接的行即使进了库，前台也绝不渲染。
        `${prefix}source_url IS NOT NULL AND ${prefix}source_url <> ''`,
        `${prefix}platform_slug = ?`,
      ];
      return { sql, args: [opts.brand] };
    };
    const outer = conds("e.");
    const inner = conds("");
    const order = "ORDER BY e.published_at DESC, e.sort_order DESC, e.id DESC";
    const innerOrder = "ORDER BY published_at DESC, sort_order DESC, id DESC";
    // 置顶子查询：首屏展示的前 MAX_PINNED 条置顶（时间流须排除它们，避免重复；
    // 第 4 条及以后的置顶仍进时间流——公开流首屏只取前 3 条置顶）。
    const pinnedSub = `e.id NOT IN (SELECT id FROM platform_major_events WHERE ${inner.sql.join(" AND ")} AND is_pinned = 1 ${innerOrder} LIMIT ${MAX_PINNED})`;

    let pinned: Record<string, unknown>[] = [];
    if (firstPage) {
      const { results } = await db
        .prepare(
          `${select} WHERE ${outer.sql.join(" AND ")} AND e.is_pinned = 1 ${order} LIMIT ?`,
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
        `(e.published_at < ? OR (e.published_at = ? AND e.sort_order < ?) OR (e.published_at = ? AND e.sort_order = ? AND e.id < ?))`,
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
        `${select} WHERE ${timeConds.join(" AND ")} ${order} LIMIT ?`,
      )
      .bind(...timeArgs, limit)
      .all<Record<string, unknown>>();

    const items = [...pinned, ...timeRows].map((r) => toMajorEventItem(r, opts.locale));
    const nextCursor =
      timeRows.length === limit ? cursorOf(timeRows[timeRows.length - 1]) : null;
    return { items, nextCursor };
  };
  try {
    return await run(FEED_SELECT);
  } catch (e) {
    // 076 未应用（缺 translations_json 列）→ 用无译文列的查询重试，
    // 标题/摘要按中文原文返回（旧库兼容，不 500、不空列）。
    if (isMissingColumnError(e)) {
      try {
        return await run(FEED_SELECT_LEGACY);
      } catch (e2) {
        if (isMajorEventsUnavailableError(e2)) return { items: [], nextCursor: null };
        throw e2;
      }
    }
    if (isMajorEventsUnavailableError(e)) return { items: [], nextCursor: null };
    throw e;
  }
}
