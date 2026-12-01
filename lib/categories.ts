/**
 * JB8.ai — 平台分类名 / 描述解析（F1，N03）。
 *
 * 事实来源：后台 D1 `platform_categories` 为准，`locales/*.json` 的
 * `category` / `categoryDesc` 只作回退（此前相反：词典优先，导
 * 致后台改名/改描述后前台不动；新增分类在总览页回退 ""，名称
 * 可能为空）。
 *
 * D1 的 `name` / `description`（TEXT 列，不改表结构）有两种形态：
 * - 纯文本：全语言同一值（历史行与新建分类默认形态，如 "Crypto CEX"）；
 * - locale→文本 的 JSON 对象：`{"zh-CN": "中心化交易所", "en": "Centralized Exchange", ...}`
 *   （后台分类编辑“改名 / 翻译”写入；品牌名按 locale → en 回退，
 *   短名/描述缺失某语言时回退词典，名称永不为空）。
 *
 * 展示分两个槽位（与总览页现有设计一致）：
 * - 品牌名（大标题）：D1 名（JSON 按语言解析或纯文本）→ 内置品牌名 → slug；
 * - 本地化短名（副标题/面包屑/卡片 chip）：D1 名的当语言 JSON 值 → 词典
 *   `category.<slug>` → D1 纯文本/en 回退 → slug；
 * - 描述：D1 描述的当语言 JSON 值 → 词典 `categoryDesc.<slug>` → D1
 *   纯文本/en 回退 → ""（描述可为空，名称不可为空）。
 */
import { LOCALES, type Dictionary, type Locale } from "./i18n";
import { categoryDescription, categoryLabel } from "./apps-strings";
import type { D1Like } from "./d1";

/** 四个已知分类的内置品牌名（英文，全语言一致；仅作 D1 缺失时的回退）。 */
export const CATEGORY_BRAND_NAMES: Record<string, string> = {
  cex: "Crypto CEX",
  dex: "Chain DEX",
  casino: "We3 Betting",
  "fun-web": "Fun Web",
};

/** 尝试把值解析为 locale→文本 的 JSON 对象；非对象 JSON 或纯文本返回 null。 */
function parseLocaleJson(value: string): Record<string, string> | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return null;
  }
}

/** JSON 对象里当语言的值（仅当语言，无回退；缺失时由调用方回退词典）。 */
export function localizedJsonValue(value: string | null | undefined, locale: Locale): string | null {
  if (!value) return null;
  const obj = parseLocaleJson(value);
  if (!obj) return null;
  return obj[locale] ?? null;
}

/**
 * 解析 D1 文本为当语言的值：纯文本直接返回；JSON 对象按 locale → en
 * 回退；空值 / JSON 里两语言皆无时返回 null（由调用方继续回退）。
 */
export function parseLocalizedText(value: string | null | undefined, locale: Locale): string | null {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  const obj = parseLocaleJson(trimmed);
  if (!obj) return trimmed;
  return obj[locale] ?? obj.en ?? null;
}

/**
 * 把各语言名编码回 D1 TEXT 列：只剩一个语言时存纯文本（库里可读）；
 * 多语言时存 JSON 对象（键按 LOCALES 顺序固定，输出稳定）。
 * 空对象返回 ""（调用方须先校验非空再保存）。
 */
export function encodeLocalizedText(names: Record<string, string>): string {
  const entries: Array<[string, string]> = [];
  for (const locale of LOCALES) {
    const v = names[locale];
    if (typeof v === "string" && v.trim()) entries.push([locale, v.trim()]);
  }
  for (const [k, v] of Object.entries(names)) {
    if (!(LOCALES as readonly string[]).includes(k) && typeof v === "string" && v.trim()) {
      entries.push([k, v.trim()]);
    }
  }
  if (entries.length === 0) return "";
  if (entries.length === 1) return entries[0][1];
  return JSON.stringify(Object.fromEntries(entries));
}

/**
 * 校验 D1 name 字段：纯文本非空即合法；JSON 对象须至少含一个非空
 * 语言值；空串 / 全空 JSON / 非法 JSON 对象均不合法。
 * （POST / PATCH 分类接口共用：新增与改名都不得存入空名称。）
 */
export function isValidLocalizedText(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return true;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    return Object.values(parsed as Record<string, unknown>).some(
      (v) => typeof v === "string" && v.trim(),
    );
  } catch {
    return false;
  }
}

/** 品牌名（大标题）：D1 名 → 内置品牌名 → slug，永不为空。 */
export function resolveCategoryName(
  dbName: string | null | undefined,
  slug: string,
  locale: Locale,
): string {
  return parseLocalizedText(dbName, locale) ?? CATEGORY_BRAND_NAMES[slug] ?? slug;
}

/** 本地化短名：D1 名的当语言 JSON 值 → 词典 → D1 名（纯文本/en 回退）→ slug，永不为空。 */
export function resolveCategoryLabel(
  dbName: string | null | undefined,
  dict: Dictionary,
  slug: string,
  locale: Locale,
): string {
  const jsonValue = localizedJsonValue(dbName, locale);
  if (jsonValue) return jsonValue;
  const dictValue = categoryLabel(dict, slug, "");
  if (dictValue) return dictValue;
  return parseLocalizedText(dbName, locale) ?? slug;
}

/** 描述：D1 描述的当语言 JSON 值 → 词典 → D1 描述（纯文本/en 回退）→ ""。 */
export function resolveCategoryDescription(
  dbDescription: string | null | undefined,
  dict: Dictionary,
  slug: string,
  locale: Locale,
): string {
  const jsonValue = localizedJsonValue(dbDescription, locale);
  if (jsonValue) return jsonValue;
  const dictValue = categoryDescription(dict, slug, "");
  if (dictValue) return dictValue;
  return parseLocalizedText(dbDescription, locale) ?? "";
}

export interface CategoryDisplay {
  /** 品牌名（大标题）。 */
  brand: string;
  /** 本地化短名（副标题 / chip / 面包屑）。 */
  label: string;
  /** 描述。 */
  description: string;
}

/**
 * 一次读出全部 D1 分类的三槽位展示值（供总览页、分类页、详情页、
 * 品牌页、搜索页共用）。无 D1 或查询失败时返回空 Map，调用方
 * 按 slug 回退词典/内置名，页面永不因分类读不到而空白。
 */
export async function getCategoryDisplayMap(
  db: D1Like | null,
  locale: Locale,
  dict: Dictionary,
): Promise<Map<string, CategoryDisplay>> {
  const out = new Map<string, CategoryDisplay>();
  if (!db) return out;
  try {
    const { results } = await db
      .prepare(`SELECT slug, name, description FROM platform_categories ORDER BY sort_order ASC`)
      .all<{ slug: string; name: string; description: string }>();
    for (const row of results) {
      if (!row || typeof row.slug !== "string" || !row.slug) continue;
      out.set(row.slug, {
        brand: resolveCategoryName(row.name ?? "", row.slug, locale),
        label: resolveCategoryLabel(row.name ?? "", dict, row.slug, locale),
        description: resolveCategoryDescription(row.description ?? "", dict, row.slug, locale),
      });
    }
  } catch {
    return new Map();
  }
  return out;
}

/** 单个分类的展示值（无 D1 行时按 slug 回退词典/内置名）。 */
export function categoryDisplayFallback(
  slug: string,
  locale: Locale,
  dict: Dictionary,
): CategoryDisplay {
  return {
    brand: CATEGORY_BRAND_NAMES[slug] ?? slug,
    label: categoryLabel(dict, slug, "") || CATEGORY_BRAND_NAMES[slug] || slug,
    description: categoryDescription(dict, slug, ""),
  };
}
