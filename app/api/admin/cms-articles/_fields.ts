/**
 * 文章 CMS — 后台共用字段清单与分级回退查询（migration-038，2026-11-28）。
 *
 * 038 新增列（editor / brand_links_json / related_articles_json / update_log_json /
 * subtitle / sponsor_images_json）只在已应用 038 的库上存在；其他轮次的测试库
 * 与旧库只应用了 001 + 030。后台查询先试全列，列缺失时回退旧列并由
 * lib/cms-store.ts 的 normalize* 补默认值——与 getCmsPlatformCard 同一口径。
 * 写操作不做静默回退：请求体实际携带新字段而库缺列时，调用方须返回明确错误，
 * 不得悄悄丢数据（见各路由的 insertArticle/insertTranslation 回退规则）。
 */
import type { D1Like } from "@/lib/d1";
import { normalizeArticleRow, normalizeTranslationRow } from "@/lib/cms-store";

export const ARTICLE_SELECT_FULL =
  "id, slug, category, status, author, editor, brand_links_json, related_articles_json, update_log_json, featured_image, image_alt, affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, scheduled_at, expires_at, last_verified_at, view_count, click_count, deleted_at, created_by, updated_by, created_at, updated_at";
export const ARTICLE_SELECT_LEGACY =
  "id, slug, category, status, author, featured_image, image_alt, affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, scheduled_at, expires_at, last_verified_at, view_count, click_count, deleted_at, created_by, updated_by, created_at, updated_at";
export const TRANSLATION_SELECT_FULL =
  "article_id, locale, seo_title, meta_description, h1, subtitle, sponsor_images_json, body_markdown, faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent, status, reviewed_by, reviewed_at, updated_at";
export const TRANSLATION_SELECT_LEGACY =
  "article_id, locale, seo_title, meta_description, h1, body_markdown, faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent, status, reviewed_by, reviewed_at, updated_at";

/** SQLite/D1 的“列不存在”错误特征：SELECT 报 no such column；INSERT/UPDATE 报 table … has no column named …。 */
export function isMissingColumnError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /no such column|has no column named/i.test(msg);
}

/** 按 id 取文章行（全列 → 旧列回退，归一化补默认值）。 */
export async function selectArticleById(db: D1Like, id: string): Promise<Record<string, unknown> | null> {
  for (const sel of [ARTICLE_SELECT_FULL, ARTICLE_SELECT_LEGACY]) {
    try {
      const row = await db
        .prepare(`SELECT ${sel} FROM cms_articles WHERE id = ?`)
        .bind(id)
        .first<Record<string, unknown>>();
      return row ? normalizeArticleRow(row) : null;
    } catch (e) {
      if (sel === ARTICLE_SELECT_LEGACY || !isMissingColumnError(e)) throw e;
    }
  }
  return null;
}

/** 取某文章全部翻译行（全列 → 旧列回退）。 */
export async function selectTranslations(db: D1Like, articleId: string): Promise<Array<Record<string, unknown>>> {
  for (const sel of [TRANSLATION_SELECT_FULL, TRANSLATION_SELECT_LEGACY]) {
    try {
      const { results } = await db
        .prepare(`SELECT ${sel} FROM cms_article_translations WHERE article_id = ? ORDER BY locale`)
        .bind(articleId)
        .all<Record<string, unknown>>();
      return results.map(normalizeTranslationRow);
    } catch (e) {
      if (sel === TRANSLATION_SELECT_LEGACY || !isMissingColumnError(e)) throw e;
    }
  }
  return [];
}

/** 取某文章某语言翻译行（全列 → 旧列回退）。 */
export async function selectTranslation(
  db: D1Like,
  articleId: string,
  locale: string,
): Promise<Record<string, unknown> | null> {
  for (const sel of [TRANSLATION_SELECT_FULL, TRANSLATION_SELECT_LEGACY]) {
    try {
      const row = await db
        .prepare(`SELECT ${sel} FROM cms_article_translations WHERE article_id = ? AND locale = ?`)
        .bind(articleId, locale)
        .first<Record<string, unknown>>();
      return row ? normalizeTranslationRow(row) : null;
    } catch (e) {
      if (sel === TRANSLATION_SELECT_LEGACY || !isMissingColumnError(e)) throw e;
    }
  }
  return null;
}
