/**
 * JB8.ai — Fun Web 子类目读取层（H 组，2026-11-27，用户 2026-11-27 23:30 决定）。
 *
 * 表见 database/migration-019-funweb-subcategories.sql：
 * fun_web_subcategories + fun_web_subcategory_translations（十语言名称，
 * 惯例取 platform_translations：独立翻译表）+ platform_subcategory（归属）。
 *
 * 名称回退：当前语言无翻译行（或行为空）时回退英文标准名（name 列），
 * 并置 nameFallback = true（后台列表据此标注缺译语言；前台卡片只显示
 * 名字本身，不向访客标注回退——与分类名 categoryLabel 的静默回退一致）。
 *
 * 旧库兼容：migration-019 未应用时表不存在，查询抛错——本层一律 try/catch
 * 后返回空结果，前台退化为“无子类目展示”，绝不阻塞列表/详情页。
 * 归属只认未软删除的 fun-web 平台行（deleted_at IS NULL）。
 */
import type { D1Like } from "./d1";

export interface FunWebSubcategory {
  id: string;
  slug: string;
  /** 当前语言下的名称（无译时回退英文标准名）。 */
  name: string;
  /** 英文标准名（fun_web_subcategories.name）。 */
  nameEn: string;
  /** true = 当前语言无翻译，回退了英文。 */
  nameFallback: boolean;
  sortOrder: number;
  active: boolean;
  /** 该子类目下已关联的平台数（仅未软删除行；后台列表用）。 */
  platformCount: number;
  /** 缺译语言（后台列表用；前台不展示）。 */
  missingLocales: string[];
}

export const FUN_WEB_LOCALES = [
  "zh-CN",
  "zh-TW",
  "en",
  "ko",
  "ja",
  "ar",
  "th",
  "es",
  "fr",
  "ru",
] as const;

interface SubRow {
  id: string;
  slug: string;
  name: string;
  sort_order: number;
  active: number;
  platform_count: number;
}

interface TrRow {
  subcategory_id: string;
  locale: string;
  name: string;
}

function toSubcategory(
  row: SubRow,
  trById: Map<string, Map<string, string>>,
  locale: string,
): FunWebSubcategory {
  const tr = trById.get(row.id)?.get(locale);
  const fallback = !tr;
  const missing = FUN_WEB_LOCALES.filter(
    (l) => !(trById.get(row.id)?.get(l) ?? ""),
  );
  return {
    id: row.id,
    slug: row.slug,
    name: fallback ? row.name : (tr as string),
    nameEn: row.name,
    nameFallback: fallback && locale !== "en",
    sortOrder: row.sort_order,
    active: row.active === 1,
    platformCount: row.platform_count ?? 0,
    missingLocales: missing,
  };
}

/** 读全部子类目（默认只含启用；后台管理传 includeInactive: true 取全部）。 */
export async function getFunWebSubcategories(
  db: D1Like | null,
  locale: string,
  opts?: { includeInactive?: boolean },
): Promise<FunWebSubcategory[]> {
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        `SELECT s.id, s.slug, s.name, s.sort_order, s.active,
            (SELECT COUNT(*) FROM platform_subcategory ps
              JOIN platforms p ON p.id = ps.platform_id
             WHERE ps.subcategory_id = s.id AND p.deleted_at IS NULL) AS platform_count
           FROM fun_web_subcategories s
          ${opts?.includeInactive ? "" : "WHERE s.active = 1"}
          ORDER BY s.sort_order, s.slug`,
      )
      .all<SubRow>();
    const tr = await db
      .prepare(
        `SELECT subcategory_id, locale, name FROM fun_web_subcategory_translations
          WHERE status = 'published' AND name != ''`,
      )
      .all<TrRow>();
    const trById = new Map<string, Map<string, string>>();
    for (const r of tr.results ?? []) {
      if (!trById.has(r.subcategory_id)) trById.set(r.subcategory_id, new Map());
      trById.get(r.subcategory_id)?.set(r.locale, r.name);
    }
    return (results ?? []).map((row) => toSubcategory(row, trById, locale));
  } catch {
    // 旧库（migration-019 未应用）无表：返回空，前台退化展示。
    return [];
  }
}

/** 按 slug 取单个子类目（含停用；不存在返回 null）。 */
export async function getFunWebSubcategoryBySlug(
  db: D1Like | null,
  slug: string,
  locale: string,
): Promise<FunWebSubcategory | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare(
        `SELECT s.id, s.slug, s.name, s.sort_order, s.active,
            (SELECT COUNT(*) FROM platform_subcategory ps
              JOIN platforms p ON p.id = ps.platform_id
             WHERE ps.subcategory_id = s.id AND p.deleted_at IS NULL) AS platform_count
           FROM fun_web_subcategories s WHERE s.slug = ?`,
      )
      .bind(slug)
      .first<SubRow>();
    if (!row) return null;
    const tr = await db
      .prepare(
        `SELECT subcategory_id, locale, name FROM fun_web_subcategory_translations
          WHERE subcategory_id = ? AND status = 'published' AND name != ''`,
      )
      .bind(row.id)
      .all<TrRow>();
    const trById = new Map<string, Map<string, string>>();
    for (const r of tr.results ?? []) {
      if (!trById.has(r.subcategory_id)) trById.set(r.subcategory_id, new Map());
      trById.get(r.subcategory_id)?.set(r.locale, r.name);
    }
    return toSubcategory(row, trById, locale);
  } catch {
    return null;
  }
}

/**
 * 批量取若干平台（按 slug）的所属子类目（仅启用子类目、仅未软删除平台）。
 * 返回 Map<platformSlug, FunWebSubcategory[]>；无归属的平台不在 Map 里。
 * 与 C 组的标签系统无关：子类目前台用独立 UI 元素展示，不读标签表。
 */
export async function getPlatformSubcategories(
  db: D1Like | null,
  slugs: string[],
  locale: string,
): Promise<Map<string, FunWebSubcategory[]>> {
  const out = new Map<string, FunWebSubcategory[]>();
  if (!db || slugs.length === 0) return out;
  try {
    const placeholders = slugs.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT p.slug AS platform_slug, s.id, s.slug, s.name, s.sort_order, s.active, 0 AS platform_count
           FROM platform_subcategory ps
           JOIN platforms p ON p.id = ps.platform_id
           JOIN fun_web_subcategories s ON s.id = ps.subcategory_id
          WHERE p.slug IN (${placeholders}) AND p.deleted_at IS NULL AND s.active = 1
          ORDER BY s.sort_order, s.slug`,
      )
      .bind(...slugs)
      .all<SubRow & { platform_slug: string }>();
    if (!results || results.length === 0) return out;
    const ids = [...new Set(results.map((r) => r.id))];
    const tr = await db
      .prepare(
        `SELECT subcategory_id, locale, name FROM fun_web_subcategory_translations
          WHERE subcategory_id IN (${ids.map(() => "?").join(",")}) AND status = 'published' AND name != ''`,
      )
      .bind(...ids)
      .all<TrRow>();
    const trById = new Map<string, Map<string, string>>();
    for (const r of tr.results ?? []) {
      if (!trById.has(r.subcategory_id)) trById.set(r.subcategory_id, new Map());
      trById.get(r.subcategory_id)?.set(r.locale, r.name);
    }
    for (const r of results) {
      const list = out.get(r.platform_slug) ?? [];
      list.push(toSubcategory(r, trById, locale));
      out.set(r.platform_slug, list);
    }
    return out;
  } catch {
    return out;
  }
}
