/**
 * JB8.ai 文章 CMS — D1 存取层（前台与公开接口用）。
 *
 * 旧库（cms_* 表未应用）时返回空结果，不抛错——与 lib/tags.ts 的
 * 旧库回退同一口径；前台页面在无 DB（构建期）时同样返回空。
 */
import type { D1Like } from "./d1";
import type { BrandLinks, SponsorImage, UpdateLogEntry } from "./cms-articles";
import {
  TOP5_COVER_MANIFEST,
  TOP5_COVER_MANIFEST_BLACKGOLD,
  resolveTop5CoverImageUrl,
} from "./featured-covers";

export interface CmsArticleRow {
  /** 索引签名：归一化行须可作为 Record<string, unknown> 传给通用分页/响应 helper。 */
  [key: string]: unknown;
  id: string;
  slug: string;
  category: string;
  status: string;
  author: string;
  /** 专题扩展（migration-038）：编辑署名、品牌链接、相关文章、更新记录。 */
  editor: string;
  brand_links_json: string;
  related_articles_json: string;
  update_log_json: string;
  featured_image: string;
  image_alt: string;
  affiliate_disclosure: string;
  risk_disclosure: string;
  platform_card_slug: string;
  publish_at: string | null;
  scheduled_at: string | null;
  expires_at: string | null;
  last_verified_at: string | null;
  view_count: number;
  click_count: number;
  created_at: string;
  updated_at: string;
}

export interface CmsTranslationRow {
  /** 索引签名：同 CmsArticleRow，归一化行须可作为 Record<string, unknown> 传递。 */
  [key: string]: unknown;
  article_id: string;
  locale: string;
  seo_title: string;
  meta_description: string;
  h1: string;
  /** 专题扩展（migration-038）：副标题、赞助图片（caption 按语言本地化）。 */
  subtitle: string;
  sponsor_images_json: string;
  body_markdown: string;
  faq_json: string;
  keywords_json: string;
  longtail_json: string;
  internal_links_json: string;
  external_sources_json: string;
  search_intent: string;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface CmsArticlePublic {
  article: CmsArticleRow;
  translation: CmsTranslationRow | null;
  /** 翻译缺失时回退的语言（null = 本语言有翻译）。 */
  fallbackLocale: string | null;
}

const ARTICLE_SELECT =
  "id, slug, category, status, author, editor, brand_links_json, related_articles_json, update_log_json, featured_image, image_alt, affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, scheduled_at, expires_at, last_verified_at, view_count, click_count, created_at, updated_at";
/** migration-038 未应用时的旧列清单（与 getCmsPlatformCard 的分级回退同一口径）。 */
const ARTICLE_SELECT_LEGACY =
  "id, slug, category, status, author, featured_image, image_alt, affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, scheduled_at, expires_at, last_verified_at, view_count, click_count, created_at, updated_at";
const TRANSLATION_SELECT =
  "article_id, locale, seo_title, meta_description, h1, subtitle, sponsor_images_json, body_markdown, faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent, status, reviewed_by, reviewed_at";
const TRANSLATION_SELECT_LEGACY =
  "article_id, locale, seo_title, meta_description, h1, body_markdown, faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent, status, reviewed_by, reviewed_at";

/** 旧库行补齐新字段默认值（migration-038 未应用时走旧列查询的归一化）。 */
export function normalizeArticleRow(row: Record<string, unknown>): CmsArticleRow {
  return {
    ...(row as unknown as CmsArticleRow),
    editor: typeof row.editor === "string" ? row.editor : "",
    brand_links_json: typeof row.brand_links_json === "string" ? row.brand_links_json : "{}",
    related_articles_json: typeof row.related_articles_json === "string" ? row.related_articles_json : "[]",
    update_log_json: typeof row.update_log_json === "string" ? row.update_log_json : "[]",
  };
}

export function normalizeTranslationRow(row: Record<string, unknown>): CmsTranslationRow {
  return {
    ...(row as unknown as CmsTranslationRow),
    subtitle: typeof row.subtitle === "string" ? row.subtitle : "",
    sponsor_images_json: typeof row.sponsor_images_json === "string" ? row.sponsor_images_json : "[]",
  };
}

function parseJsonObject(text: string | null | undefined): Record<string, string> {
  try {
    const v: unknown = JSON.parse(text ?? "{}");
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** 品牌链接（{m88, bk8, fun88, pinnacle, mk} 五家官网公开链接，后台可编辑）。 */
export function brandLinksOf(a: CmsArticleRow | null): BrandLinks {
  if (!a) return {};
  const o = parseJsonObject(a.brand_links_json);
  const out: BrandLinks = {};
  for (const k of ["m88", "bk8", "fun88", "pinnacle", "mk"] as const) {
    if (typeof o[k] === "string" && o[k]) out[k] = o[k];
  }
  return out;
}

export function relatedArticlesOf(a: CmsArticleRow | null): string[] {
  if (!a) return [];
  try {
    const v: unknown = JSON.parse(a.related_articles_json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function updateLogOf(a: CmsArticleRow | null): UpdateLogEntry[] {
  if (!a) return [];
  try {
    const v: unknown = JSON.parse(a.update_log_json ?? "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((x) => ({ date: String(x.date ?? ""), note: String(x.note ?? "") }))
      .filter((x) => x.date && x.note);
  } catch {
    return [];
  }
}

/** 赞助图片（caption 按语言本地化，见翻译行）。 */
export function sponsorImagesOf(t: CmsTranslationRow | null): SponsorImage[] {
  if (!t) return [];
  try {
    const v: unknown = JSON.parse(t.sponsor_images_json ?? "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((x) => ({
        brand: String(x.brand ?? ""),
        image_url: String(x.image_url ?? ""),
        caption: String(x.caption ?? ""),
        source_url: String(x.source_url ?? ""),
        license_status: String(x.license_status ?? "pending"),
      }))
      .filter((x) => x.brand && x.image_url) as SponsorImage[];
  } catch {
    return [];
  }
}

function parseJsonArray(text: string | null | undefined): Array<Record<string, string>> {
  try {
    const v: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(v) ? (v as Array<Record<string, string>>) : [];
  } catch {
    return [];
  }
}

export function faqOf(t: CmsTranslationRow | null): Array<{ q: string; a: string }> {
  if (!t) return [];
  return parseJsonArray(t.faq_json).map((f) => ({ q: String(f.q ?? ""), a: String(f.a ?? "") }));
}

export function linksOf(t: CmsTranslationRow | null, field: "internal_links_json" | "external_sources_json") {
  if (!t) return [];
  return parseJsonArray(t[field]);
}

export function keywordsOf(t: CmsTranslationRow | null): string[] {
  if (!t) return [];
  try {
    const v: unknown = JSON.parse(t.keywords_json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** 已发布文章列表（前台/公开接口）：按 publish_at 倒序，可按分类筛选。
 * skipTotal=true 时跳过 COUNT(*)（D1 压量：COUNT 每次扫约 90 已发布行；
 * 首页三路调用均只取 items、total 直接丢弃，分页页与公开 API 仍需 total，
 * 不传本选项）。 */
export async function getPublishedCmsArticles(
  db: D1Like,
  locale: string,
  opts: { category?: string; limit?: number; offset?: number; skipTotal?: boolean } = {},
): Promise<{ items: CmsArticlePublic[]; total: number }> {
  try {
    const conds = ["a.status = 'published'", "a.deleted_at IS NULL", "a.category != 'legal'"];
    const args: unknown[] = [];
    if (opts.category) {
      conds.push("a.category = ?");
      args.push(opts.category);
    }
    const where = `WHERE ${conds.join(" AND ")}`;
    const totalRow = opts.skipTotal
      ? null
      : await db
          .prepare(`SELECT COUNT(*) AS n FROM cms_articles a ${where}`)
          .bind(...args)
          .first<{ n: number }>();
    // migration-038 新列缺失时回退旧列查询（normalize 补默认值）。
    let results: CmsArticleRow[] = [];
    for (const sel of [ARTICLE_SELECT, ARTICLE_SELECT_LEGACY]) {
      try {
        const r = await db
          .prepare(
            `SELECT a.${sel.replace(/, /g, ", a.")}
               FROM cms_articles a ${where}
              ORDER BY a.publish_at DESC, a.slug
              LIMIT ? OFFSET ?`,
          )
          .bind(...args, opts.limit ?? 20, opts.offset ?? 0)
          .all<Record<string, unknown>>();
        results = r.results.map(normalizeArticleRow);
        break;
      } catch {
        // 列缺失时试下一级；最后一级失败由外层 catch 兜底为空列表。
        if (sel === ARTICLE_SELECT_LEGACY) throw new Error("cms_articles 查询失败");
      }
    }
    const items: CmsArticlePublic[] = [];
    for (const article of results) {
      const translation = await getPublishedTranslation(db, article.id, locale);
      items.push({ article, translation: translation.row, fallbackLocale: translation.fallbackLocale });
    }
    return { items, total: totalRow?.n ?? 0 };
  } catch {
    return { items: [], total: 0 };
  }
}

/** 取某文章在某语言的已发布翻译；缺失时回退 en（2026-11-30 俄语轮决定：
 * 非中文语言回退链为 [locale, "en"]，不经过 zh-CN，避免俄语用户看到中文
 * 文章；中文语言（zh-CN / zh-TW）仍为 [locale, "zh-CN", "en"]）。 */
export async function getPublishedTranslation(
  db: D1Like,
  articleId: string,
  locale: string,
): Promise<{ row: CmsTranslationRow | null; fallbackLocale: string | null }> {
  const isChinese = locale === "zh-CN" || locale === "zh-TW";
  const locales = (isChinese ? [locale, "zh-CN", "en"] : [locale, "en"]).filter(
    (l, i, arr) => arr.indexOf(l) === i,
  );
  for (const l of locales) {
    // migration-038 新列缺失时回退旧列查询（normalize 补默认值）。
    for (const sel of [TRANSLATION_SELECT, TRANSLATION_SELECT_LEGACY]) {
      try {
        const row = await db
          .prepare(
            `SELECT ${sel} FROM cms_article_translations
              WHERE article_id = ? AND locale = ? AND status = 'published'`,
          )
          .bind(articleId, l)
          .first<Record<string, unknown>>();
        if (row) return { row: normalizeTranslationRow(row), fallbackLocale: l === locale ? null : l };
        break;
      } catch {
        if (sel === TRANSLATION_SELECT_LEGACY) return { row: null, fallbackLocale: null };
      }
    }
  }
  return { row: null, fallbackLocale: null };
}

/** 已发布文章详情（按 slug）。未发布/不存在返回 null。 */
export async function getPublishedCmsArticleBySlug(
  db: D1Like,
  slug: string,
  locale: string,
): Promise<CmsArticlePublic | null> {
  try {
    // migration-038 新列缺失时回退旧列查询（normalize 补默认值）。
    let article: CmsArticleRow | null = null;
    for (const sel of [ARTICLE_SELECT, ARTICLE_SELECT_LEGACY]) {
      try {
        const row = await db
          .prepare(`SELECT ${sel} FROM cms_articles WHERE slug = ? AND status = 'published' AND deleted_at IS NULL AND category != 'legal'`)
          .bind(slug)
          .first<Record<string, unknown>>();
        if (row) article = normalizeArticleRow(row);
        break;
      } catch {
        if (sel === ARTICLE_SELECT_LEGACY) throw new Error("cms_articles 查询失败");
      }
    }
    if (!article) return null;
    const translation = await getPublishedTranslation(db, article.id, locale);
    return { article, translation: translation.row, fallbackLocale: translation.fallbackLocale };
  } catch {
    return null;
  }
}

/**
 * 首页资讯精选的文章卡片（P2-2）：只取已发布文章（publish_at 倒序），
 * 与旧的单篇 TOP5 取数不同——新文章发布后自动出现，不再只认一个 slug。
 * 铁律：只读 published 行，未批准的草稿绝不出现；无已发布翻译（无标题）
 * 的行跳过，不用 slug 充数。
 */
export interface FeaturedArticleCard {
  slug: string;
  title: string;
  summary: string;
  date: string;
  category: string;
  /** 文章 featured_image（封面）；无图为空串时为 null。 */
  imageUrl: string | null;
}

/** 按 slug 去重（保留首次出现顺序）：同一篇文章在首页只出现一次。 */
export function dedupeBySlug<T extends { slug: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item?.slug || seen.has(item.slug)) continue;
    seen.add(item.slug);
    out.push(item);
  }
  return out;
}

export async function getFeaturedArticleCards(
  db: D1Like,
  locale: string,
  limit = 4,
): Promise<FeaturedArticleCard[]> {
  // 多取几行再按标题过滤：排在前面的已发布文章可能缺当前语言翻译，
  // 不能让一条无标题行挤掉后面的有效文章。
  // total 不用（只取卡片），skipTotal 跳过 COUNT(*)（D1 压量）。
  const { items } = await getPublishedCmsArticles(db, locale, { limit: limit + 4, skipTotal: true });
  const cards: FeaturedArticleCard[] = [];
  for (const { article, translation } of items) {
    const title = translation?.h1 || translation?.seo_title || "";
    if (!title) continue;
    cards.push({
      slug: article.slug,
      title,
      summary: translation?.meta_description ?? "",
      date: article.publish_at?.slice(0, 10) ?? "",
      category: article.category,
      // Top-5 封面多语言（黑金系）：黑金变体 → 紫系变体 → 原 featured_image。
      imageUrl: resolveTop5CoverImageUrl(
        article.slug,
        locale,
        article.featured_image && article.featured_image.trim() !== ""
          ? article.featured_image.trim()
          : null,
        TOP5_COVER_MANIFEST_BLACKGOLD,
        TOP5_COVER_MANIFEST,
      ),
    });
    if (cards.length >= limit) break;
  }
  return dedupeBySlug(cards);
}

/**
 * 按 slug 列表取已发布文章卡片（B3 置顶换文 2026-12-02：静态例外文章
 * 按 slug 直取，不受 publish_at 倒序窗口限制——老文章不会被新文章
 * 挤出静态区。生产实测：2026-12-02 起 top-4 倒序窗口已全是 16 篇
 * 新评测，3 篇 top-5 与 3 篇置顶评测都不在窗口内，只靠倒序取数
 * 静态区会变空）。
 * 口径与 getFeaturedArticleCards 一致：只读 published 行，未发布/
 * 不存在/无已发布翻译（无标题）的行跳过，不用 slug 充数；返回顺序
 * 即传入的 slug 顺序（调用方按静态集顺序传）。
 */
export async function getFeaturedArticleCardsBySlugs(
  db: D1Like,
  locale: string,
  slugs: readonly string[],
): Promise<FeaturedArticleCard[]> {
  const cards: FeaturedArticleCard[] = [];
  for (const slug of slugs) {
    const pub = await getPublishedCmsArticleBySlug(db, slug, locale);
    if (!pub) continue;
    const title = pub.translation?.h1 || pub.translation?.seo_title || "";
    if (!title) continue;
    cards.push({
      slug: pub.article.slug,
      title,
      summary: pub.translation?.meta_description ?? "",
      date: pub.article.publish_at?.slice(0, 10) ?? "",
      category: pub.article.category,
      // Top-5 封面多语言（黑金系）：黑金变体 → 紫系变体 → 原 featured_image。
      // 首页资讯精选静态区（三篇 Top-5）走此函数取数。
      imageUrl: resolveTop5CoverImageUrl(
        pub.article.slug,
        locale,
        pub.article.featured_image && pub.article.featured_image.trim() !== ""
          ? pub.article.featured_image.trim()
          : null,
        TOP5_COVER_MANIFEST_BLACKGOLD,
        TOP5_COVER_MANIFEST,
      ),
    });
  }
  return dedupeBySlug(cards);
}

/**
 * 官方帖与专题文章同题时只留文章卡片：同一篇内容在首页只出现一次。
 * 帖子链向 /community、文章链向 /articles，标题是两者唯一的共同信号，
 * 故按去空白小写后的标题比对（大小写/首尾空白不敏感）。
 */
export function excludePostsMatchingArticles<T extends { title: string }>(
  posts: readonly T[],
  articles: readonly { title: string }[],
): T[] {
  if (articles.length === 0) return [...posts];
  const titles = new Set(articles.map((a) => a.title.trim().toLowerCase()));
  return posts.filter((p) => !titles.has(p.title.trim().toLowerCase()));
}

export interface CmsPlatformCard {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  logoPath: string;
  category: string;
  isAdult: boolean;
}

/**
 * 专题《2026年亚洲五大在线赌场》新 JSON 字段（后台组建字段；旧库缺列时回退 null）。
 * 文章级 brand_links_json / related_articles_json / update_log_json；
 * 翻译级 subtitle / sponsor_images_json。读路径遇缺列绝不 500。
 */
export interface Top5ExtraFields {
  brand_links_json: string | null;
  related_articles_json: string | null;
  update_log_json: string | null;
  subtitle: string | null;
  sponsor_images_json: string | null;
}

export async function getTop5ExtraFields(
  db: D1Like,
  articleId: string,
  locale: string,
): Promise<Top5ExtraFields | null> {
  try {
    const article = await db
      .prepare(
        "SELECT brand_links_json, related_articles_json, update_log_json FROM cms_articles WHERE id = ?",
      )
      .bind(articleId)
      .first<{ brand_links_json: string | null; related_articles_json: string | null; update_log_json: string | null }>();
    if (!article) return null;
    let tr: { subtitle: string | null; sponsor_images_json: string | null } | null = null;
    try {
      tr = await db
        .prepare(
          "SELECT subtitle, sponsor_images_json FROM cms_article_translations WHERE article_id = ? AND locale = ?",
        )
        .bind(articleId, locale)
        .first<{ subtitle: string | null; sponsor_images_json: string | null }>();
    } catch {
      tr = null;
    }
    return {
      brand_links_json: article.brand_links_json ?? null,
      related_articles_json: article.related_articles_json ?? null,
      update_log_json: article.update_log_json ?? null,
      subtitle: tr?.subtitle ?? null,
      sponsor_images_json: tr?.sponsor_images_json ?? null,
    };
  } catch {
    return null;
  }
}

/** 平台收录卡片数据（复用 PlatformCard 组件）：读 platforms + 翻译行。 */
export async function getCmsPlatformCard(
  db: D1Like,
  slug: string,
  locale: string,
): Promise<CmsPlatformCard | null> {
  // is_adult 列由 migration-015 引入；旧库回退到无该列的查询（与 _lib.ts
  // PLATFORM_ADMIN_SELECT 三级回退同一做法）。
  const selects = [
    `SELECT p.slug, p.name, p.category, p.logo_path, p.is_adult,
            t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description
       FROM platforms p
       LEFT JOIN platform_translations t ON t.platform_id = p.id AND t.locale = ?
      WHERE p.slug = ? AND p.active = 1 AND p.deleted_at IS NULL`,
    `SELECT p.slug, p.name, p.category, p.logo_path,
            t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description
       FROM platforms p
       LEFT JOIN platform_translations t ON t.platform_id = p.id AND t.locale = ?
      WHERE p.slug = ? AND p.active = 1 AND p.deleted_at IS NULL`,
  ];
  for (const sql of selects) {
    try {
      const row = await db
        .prepare(sql)
        .bind(locale, slug)
        .first<Record<string, unknown>>();
      if (!row) return null;
      return {
        slug: String(row.slug),
        name: String((row.t_name as string | null) ?? row.name ?? ""),
        tagline: String((row.t_tagline as string | null) ?? ""),
        description: String((row.t_description as string | null) ?? ""),
        logoPath: String((row.logo_path as string | null) ?? ""),
        category: String(row.category ?? ""),
        isAdult: row.is_adult === 1,
      };
    } catch {
      // 列缺失时试下一级回退；最后一级失败则返回 null。
    }
  }
  return null;
}
