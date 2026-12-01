/**
 * JB8.ai — 平台标签读取层（C 组，2026-11-27，第二轮调整）。
 *
 * 表结构见 database/migration-016-tags.sql：
 *   tags（id、slug 唯一、sort_order、active）
 *   tag_translations（tag_id、locale、name）—— 按 platform_translations
 *     的惯例，名称按语言行存放，不用 JSON 列；后台按语言逐行编辑，
 *     与平台简介翻译同一套做法。
 *   platform_tags（platform_id + tag_id 唯一）—— 平台与 Fun Web 站点
 *     共用同一张关联表，靠 platform_id 关联。
 *
 * 回退规则（与 lib/rewards.ts withFallback 同款口径）：
 *   请求语言有名称行 → native；没有 → 英文名 + fallback=true（前台标注
 *   “暂显示英文”）；英文也没有 → 用 slug 本身 + fallback=true。
 * 旧库（未应用 migration-016）查询失败时返回空，不抛错、不阻塞前台。
 */
import type { D1Like } from "./d1";
import {
  TAG_ASSIGNMENTS,
  TAG_DEFINITIONS,
  tagId,
  type TagDefinition,
} from "./data/tags";

export interface PlatformTag {
  slug: string;
  name: string;
  /** true = 当前语言无译名，显示的是英文回退（前台须标注）。 */
  fallback: boolean;
}

export interface TagAdminRow {
  id: string;
  slug: string;
  sortOrder: number;
  active: boolean;
  /** 全部语言名称（缺失的语言为空字符串，后台表单据此标“未填”）。 */
  names: Record<string, string>;
  /** 打标的平台/站点数。 */
  usageCount: number;
  /** 打标的平台 slug（供删除拦截提示与后台查看）。 */
  platformSlugs: string[];
}

interface TagRow {
  tag_slug: string;
  tag_order: number;
  name: string | null;
  en_name: string | null;
}

/** 名称归一化（P1 L-6 去重比较用）：小写、标点转空格、词尾单复数归一
 *（exchanges → exchange）；中文/阿拉伯文等非拉丁文字只做空白规范化。 */
export function normalizeTagName(name: string): string {
  return (name ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[&.,;:!?()'"\/\-_]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .join(" ");
}

/**
 * 标签去重（P1 L-6）：去掉与分类名/子类目名重复的标签
 *（归一化后相等，如分类 "Decentralized Exchange" 与标签
 * "Decentralized exchanges"），再按 slug 去重；保留原顺序。
 * excludeNames 为空时只做 slug 去重。
 */
export function dedupeTags(
  tags: PlatformTag[],
  excludeNames: Array<string | null | undefined>,
): PlatformTag[] {
  const excluded = new Set(
    excludeNames.filter((n): n is string => typeof n === "string" && Boolean(n.trim())).map(normalizeTagName),
  );
  const seen = new Set<string>();
  const out: PlatformTag[] = [];
  for (const t of tags) {
    if (!t || seen.has(t.slug)) continue;
    seen.add(t.slug);
    if (excluded.has(normalizeTagName(t.name))) continue;
    out.push(t);
  }
  return out;
}

/** 文本是否以某名称开头（归一化后按词边界比较；P1 L-6 分类卡片用：
 * 描述已含分类名时不再单列分类名，如 "Decentralized exchanges &
 * wallets" 已含 "Decentralized Exchange"。 */
export function startsWithNormalizedName(text: string, name: string): boolean {
  const a = normalizeTagName(text);
  const b = normalizeTagName(name);
  if (!a || !b) return false;
  return a === b || a.startsWith(`${b} `);
}

export function resolveTagName(
  def: Pick<TagDefinition, "slug" | "names">,
  locale: string,
): PlatformTag {
  const wanted = (def.names as Record<string, string>)[locale];
  if (wanted) return { slug: def.slug, name: wanted, fallback: false };
  const en = (def.names as Record<string, string>).en;
  if (en) return { slug: def.slug, name: en, fallback: true };
  return { slug: def.slug, name: def.slug, fallback: true };
}

/** 静态回退（无 D1 时）：按 lib/data/tags.ts 的打标表取数。 */
export function getStaticTagsForPlatform(slug: string, locale: string): PlatformTag[] {
  const assigned = TAG_ASSIGNMENTS[slug] ?? [];
  const out: PlatformTag[] = [];
  for (const tagSlug of assigned) {
    const def = TAG_DEFINITIONS.find((d) => d.slug === tagSlug);
    if (def) out.push(resolveTagName(def, locale));
  }
  return out;
}

/** 静态回退：全部标签定义（分类页筛选芯片在无 D1 时也可用）。 */
export function getStaticAllTags(locale: string): PlatformTag[] {
  return [...TAG_DEFINITIONS]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug))
    .map((def) => resolveTagName(def, locale));
}

function rowToTag(row: TagRow): PlatformTag {
  if (row.name) return { slug: row.tag_slug, name: row.name, fallback: false };
  if (row.en_name) return { slug: row.tag_slug, name: row.en_name, fallback: true };
  return { slug: row.tag_slug, name: row.tag_slug, fallback: true };
}

/**
 * 批量取一批平台的标签（key = 平台 slug）。一张查询解决 N+1；
 * 表不存在（旧库）或查询失败时返回空 Map，不抛错。
 */
export async function getTagsForPlatforms(
  db: D1Like,
  platformSlugs: string[],
  locale: string,
): Promise<Map<string, PlatformTag[]>> {
  const out = new Map<string, PlatformTag[]>();
  if (platformSlugs.length === 0) return out;
  try {
    const placeholders = platformSlugs.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT p.slug AS platform_slug, t.slug AS tag_slug, t.sort_order AS tag_order,
                tl.name AS name, te.name AS en_name
           FROM platform_tags pt
           JOIN platforms p ON p.id = pt.platform_id
           JOIN tags t ON t.id = pt.tag_id AND t.active = 1
           LEFT JOIN tag_translations tl ON tl.tag_id = t.id AND tl.locale = ?
           LEFT JOIN tag_translations te ON te.tag_id = t.id AND te.locale = 'en'
          WHERE p.slug IN (${placeholders})
          ORDER BY p.slug, t.sort_order, t.slug`,
      )
      .bind(locale, ...platformSlugs)
      .all<TagRow & { platform_slug: string }>();
    for (const row of results) {
      const list = out.get(row.platform_slug) ?? [];
      list.push(rowToTag(row));
      out.set(row.platform_slug, list);
    }
  } catch {
    return new Map();
  }
  return out;
}

/** 单平台标签（详情页用；内部走批量查询，失败时为空数组）。 */
export async function getTagsForPlatform(
  db: D1Like,
  platformSlug: string,
  locale: string,
): Promise<PlatformTag[]> {
  const map = await getTagsForPlatforms(db, [platformSlug], locale);
  return map.get(platformSlug) ?? [];
}

/**
 * 全部启用中的标签（分类页筛选芯片 / 前台校验用）。
 * 旧库（无表）返回空数组；无 D1 的调用方应改用 getStaticAllTags。
 */
export async function getAllTags(db: D1Like, locale: string): Promise<PlatformTag[]> {
  try {
    const { results } = await db
      .prepare(
        `SELECT t.slug AS tag_slug, t.sort_order AS tag_order,
                tl.name AS name, te.name AS en_name
           FROM tags t
           LEFT JOIN tag_translations tl ON tl.tag_id = t.id AND tl.locale = ?
           LEFT JOIN tag_translations te ON te.tag_id = t.id AND te.locale = 'en'
          WHERE t.active = 1
          ORDER BY t.sort_order, t.slug`,
      )
      .bind(locale)
      .all<TagRow>();
    return results.map(rowToTag);
  } catch {
    return [];
  }
}

/**
 * 解析 ?tag= 参数：是已知标签 slug 则返回它，否则返回 null（调用方不过滤，
 * 避免分享链接带已删除标签时分类页变空白页）。
 * db 为 null 时用静态定义校验。
 */
export async function resolveTagFilter(
  db: D1Like | null,
  tagParam: string,
  locale: string,
): Promise<string | null> {
  const tag = (tagParam ?? "").trim();
  if (!tag) return null;
  if (!db) {
    return TAG_DEFINITIONS.some((d) => d.slug === tag) ? tag : null;
  }
  const known = await getAllTags(db, locale);
  return known.some((t) => t.slug === tag) ? tag : null;
}

/** 前台/接口共用的标签过滤（items 须已带 tags；未知标签不过滤，由调用方先校验）。 */
export function filterPlatformsByTag<T extends { tags?: PlatformTag[] }>(
  items: T[],
  tagSlug: string | null,
): T[] {
  if (!tagSlug) return items;
  return items.filter((p) => (p.tags ?? []).some((t) => t.slug === tagSlug));
}

/* ------------------------------------------------------------------ */
/* 后台管理（app/api/admin/tags/* 与平台打标接口用）                   */
/* ------------------------------------------------------------------ */

/** 后台标签列表：全部标签（含停用）+ 九语言名称 + 使用计数。 */
export async function listTagsAdmin(db: D1Like): Promise<TagAdminRow[]> {
  const { results: tags } = await db
    .prepare(
      `SELECT t.id AS id, t.slug AS slug, t.sort_order AS sort_order, t.active AS active,
              COUNT(pt.platform_id) AS usage_count
         FROM tags t
         LEFT JOIN platform_tags pt ON pt.tag_id = t.id
        GROUP BY t.id
        ORDER BY t.sort_order, t.slug`,
    )
    .all<{ id: string; slug: string; sort_order: number; active: number; usage_count: number }>();
  const { results: names } = await db
    .prepare(`SELECT tag_id, locale, name FROM tag_translations`)
    .all<{ tag_id: string; locale: string; name: string }>();
  const { results: used } = await db
    .prepare(
      `SELECT pt.tag_id AS tag_id, p.slug AS slug
         FROM platform_tags pt JOIN platforms p ON p.id = pt.platform_id
        ORDER BY p.slug`,
    )
    .all<{ tag_id: string; slug: string }>();
  const namesByTag = new Map<string, Record<string, string>>();
  for (const n of names) {
    const m = namesByTag.get(n.tag_id) ?? {};
    m[n.locale] = n.name;
    namesByTag.set(n.tag_id, m);
  }
  const slugsByTag = new Map<string, string[]>();
  for (const u of used) {
    const list = slugsByTag.get(u.tag_id) ?? [];
    list.push(u.slug);
    slugsByTag.set(u.tag_id, list);
  }
  return tags.map((t) => ({
    id: t.id,
    slug: t.slug,
    sortOrder: t.sort_order,
    active: t.active === 1,
    names: namesByTag.get(t.id) ?? {},
    usageCount: t.usage_count ?? 0,
    platformSlugs: slugsByTag.get(t.id) ?? [],
  }));
}

/** 标签 id（D1 主键）由 slug 派生，与 lib/data/tags.ts 的 tagId 同款口径。 */
export { tagId };
