/**
 * JB8.ai — 前台内容层（子代理 B）。
 *
 * 服务端直接读 D1（getDb + seedIfEmpty），无 D1 绑定或查询失败时回退
 * lib/data/* 静态种子数据。所有前台展示页（首页 / 分类 / 平台详情 /
 * 趣站 / 资讯 / 搜索 / 品牌）都经本层取数，不再直接读静态种子；
 * 种子数据只作为 D1 种子源留在 lib/data/*。
 *
 * 与 /api/content 的约定形状（子代理 A 的公开内容接口与本层一致）：
 *   getContent("platforms", { locale, category? })
 *     -> { ok: true, data: { items: ContentPlatform[] }, source: "d1" | "static" }
 *   getContent("fun_sites" | "communities" | "articles" | "ad_slots", …)
 *     -> { ok: true, data: { items: […] }, source: "d1" | "static" }
 *   其余具名 getter（getPlatforms / getSites / …）返回裸数组，供 Server Components
 *   直接使用，避免经 HTTP 自调 /api/content 的往返。
 *
 * 注意：文章在统一表 cms_articles / cms_article_translations 中（2026-11-28 合并，
 * 旧 articles / article_translations 已并入；静态 NEWS / ANNOUNCEMENTS 回退已删除，
 * 库内无已发布文章时前台显示空状态，不再显示 2026-11-19~24 的旧资讯）。
 * 后台新建的已发布文章一旦入库即优先展示。平台 / 趣站 / 社区 / 广告
 * 在 D1 可用时以 D1 为准（seedIfEmpty 保证首次即有种子数据），
 * 后台的分类、排序、上下架、启用停用改动无需重新部署即可同步
 *（页面均为 force-dynamic，每请求实时读库）。
 */
import { cache } from "react";
import { getDb, seedIfEmpty, type D1Like } from "./d1";
import { isAdsEnabled, serveAd } from "./ads";
import {
  PLATFORMS,
  type Platform,
  type PlatformCategory,
} from "./data/platforms";
import {
  SITES,
  SITE_CATEGORIES,
  type Site,
} from "./data/sites";
import { COMMUNITIES, type CommunityLink } from "./data/communities";
import { ADS_SAMPLE, AD_SLOTS, type AdSlotCode } from "./data/ads";
import type { Locale } from "./i18n";
import { localizePlatformDescription } from "./platform-i18n";
import { getPublishedCmsArticles } from "./cms-store";
import {
  isRealAffiliateUrl,
  normalizeAffiliateUrl,
} from "./link-fallback";
import {
  getStaticTagsForPlatform,
  getTagsForPlatforms,
  type PlatformTag,
} from "./tags";

export type ContentType =
  | "platforms"
  | "fun_sites"
  | "communities"
  | "articles"
  | "ad_slots";

export interface ContentPlatform {
  slug: string;
  name: string;
  category: PlatformCategory;
  tagline: string;
  description: string;
  officialUrl: string;
  affiliateUrl: string;
  /**
   * 是否持有真实 Affiliate 链接（2026-11-28 链接兜底）：
   * 占位链接（官方域名 + jb8 UTM）与空值均为 false；前台“前往平台”
   * 按钮、sponsored 标记与 Affiliate 免责文案一律以本字段为准，
   * 不再以 affiliateUrl 非空判断。affiliateUrl 本身已在映射层
   * 归一化：占位一律为空字符串。
   */
  hasAffiliate: boolean;
  brandColor: string;
  logoPath: string;
  /** Logo 来源：official = 官方发布的 Logo 资源；jb8 = JB8.ai 二次设计；
   * user = 用户提供的品牌标志文件（既非官方 Brand Kit、亦非二次设计）。 */
  logoKind: "jb8" | "official" | "user";
  /**
   * 成人内容标记（migration-015，platforms.is_adult）：true = 18+ 成人站，
   * 前台显示 18+ 徽章与成人合规区；false = 普通站（含同属 fun-web 分类的
   * ESLive 体育直播）。不再以 category='fun-web' 一刀切。
   */
  isAdult: boolean;
  featured: boolean;
  sortOrder: number;
  active: boolean;
  /** 最后更新时间（platforms.updated_at；sitemap lastmod 用，无值时不输出 lastmod）。 */
  updatedAt?: string;
  /**
   * 标签（C 组，migration-016）：按当前语言本地化后的名称；缺译时回退英文
   * 且 fallback=true（前台标注）。无 D1 时取 lib/data/tags.ts 静态打标；
   * 未打标的平台为空数组，不阻塞展示。
   */
  tags?: PlatformTag[];
}

export interface ContentSite {
  slug: string;
  title: string;
  summary: string;
  url: string;
  category: string;
  coverColor: string;
  views: number;
  likes: number;
  featured: boolean;
  sortOrder: number;
}

export interface ContentCommunity {
  slug: string;
  name: string;
  url: string | null;
  enabled: boolean;
  sortOrder: number;
  /** 图标地址：D1 communities.icon；为空时前台用 /communities/<slug>.svg。 */
  icon: string;
}

export interface ContentArticle {
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: string;
  source: string;
  author: string;
  publishedAt: string;
  /** 最后更新时间（cms_articles.updated_at；sitemap lastmod 用，优先于 publishedAt）。 */
  updatedAt: string;
}

export interface ContentAdSlot {
  code: string;
  name: string;
  placement: string;
  sizes: string[];
  active: boolean;
}

export interface ContentAd {
  id: string;
  advertiser: string;
  title: string;
  body: string;
  imageUrl: string;
  targetUrl: string;
  slotCode: AdSlotCode;
}

/** D1 行 -> 前台展示对象的字段映射（D1 列为 snake_case）。 */
interface PlatformRow {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  official_url: string;
  affiliate_url: string;
  brand_color: string;
  logo_path: string;
  logo_kind?: string | null;
  /** migration-015：成人内容标记；旧库无该列时查询不返回本字段。 */
  is_adult?: number | null;
  featured: number;
  sort_order: number;
  active: number;
  /** platforms.updated_at（sitemap lastmod 用；旧库无该列时查询不返回本字段）。 */
  updated_at?: string | null;
  t_name?: string | null;
  t_tagline?: string | null;
  t_description?: string | null;
  /** migration-006：按语言的官方 / 推广链接（空 = 沿用 platforms 主链接）。 */
  t_official_url?: string | null;
  t_affiliate_url?: string | null;
}

interface FunSiteRow {
  slug: string;
  title: string;
  summary: string;
  url: string;
  category: string;
  cover_color: string;
  views: number;
  likes: number;
  featured: number;
  sort_order: number;
  t_title?: string | null;
  t_summary?: string | null;
}

interface CommunityRow {
  slug: string;
  name: string;
  url: string | null;
  enabled: number;
  sort_order: number;
  icon: string | null;
}

interface ArticleRow {
  slug: string;
  category: string;
  publish_at: string | null;
  updated_at: string | null;
  author: string | null;
  t_h1?: string | null;
  t_seo_title?: string | null;
  t_body_markdown?: string | null;
  t_meta_description?: string | null;
}

interface AdSlotRow {
  code: string;
  name: string;
  placement: string;
  sizes: string;
  active: number;
}

/* ------------------------------------------------------------------ */
/* 静态回退（lib/data/*，仅作 D1 种子源与无库时的兜底）               */
/* ------------------------------------------------------------------ */

/**
 * 静态回退的平台描述也要本地化（A 组，V3.8 本地化修复）：
 * D1 不可用时静态种子描述是中文原文，非中文语言按 lib/platform-i18n.ts
 * 的翻译表直译展示；D1 路径的同款处理见 d1Platforms/d1Platform。
 */
function staticPlatforms(
  category?: PlatformCategory,
  locale: Locale = "zh-CN",
): ContentPlatform[] {
  // 下线平台（p.active === false）不进列表：与 d1Platforms 的
  // WHERE p.active = 1 AND p.deleted_at IS NULL 口径一致；D1 不可用
  // 回退静态时也不得复活（2026-12-06 lane platform-active-fallback-fix）。
  return PLATFORMS.filter((p) => p.active && (!category || p.category === category)).map(
    (p: Platform): ContentPlatform => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tagline: p.tagline,
      description: localizePlatformDescription(p.slug, p.description, locale),
      officialUrl: p.officialUrl,
      affiliateUrl: normalizeAffiliateUrl(p.affiliateUrl ?? "", p.officialUrl),
      hasAffiliate: isRealAffiliateUrl(p.affiliateUrl ?? "", p.officialUrl),
      brandColor: p.brandColor,
      logoPath: p.logoPath ?? `/platforms/${p.slug}.svg`,
      logoKind: p.logoKind ?? "jb8",
      // 静态种子无 fun-web 行；有朝一日补静态行时按分类回退（旧口径）。
      isAdult: p.category === "fun-web",
      featured: p.featured,
      sortOrder: p.sortOrder,
      active: p.active,
      tags: getStaticTagsForPlatform(p.slug, locale),
    }),
  );
}

function staticPlatform(slug: string, locale: Locale = "zh-CN"): ContentPlatform | null {
  const p = PLATFORMS.find((x) => x.slug === slug);
  return p ? staticPlatforms(undefined, locale).find((x) => x.slug === slug) ?? null : null;
}

function staticSites(category?: string): ContentSite[] {
  return SITES.filter(
    (s) => s.status === "approved" && (!category || s.category === category),
  ).map(
    (s: Site): ContentSite => ({
      slug: s.slug,
      title: s.title,
      summary: s.summary,
      url: s.url,
      category: s.category,
      coverColor: s.coverColor,
      views: s.views,
      likes: s.likes,
      featured: s.featured,
      sortOrder: 0,
    }),
  );
}

function staticSite(slug: string): ContentSite | null {
  return staticSites().find((s) => s.slug === slug) ?? null;
}

function staticCommunities(): ContentCommunity[] {
  return [...COMMUNITIES]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(
      (c: CommunityLink): ContentCommunity => ({
        slug: c.slug,
        name: c.name,
        url: c.url,
        enabled: c.enabled,
        sortOrder: c.sortOrder,
        icon: c.icon,
      }),
    );
}

/** 正文 Markdown 粗略去标记后截取摘要（避免把 ## / ** 截进摘要）。 */
function plainSummary(text: string, maxLen = 200): string {
  return text
    .replace(/[#>*`_[\]()!]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function staticAdSlots(): ContentAdSlot[] {
  return AD_SLOTS.map((s) => ({
    code: s.code,
    name: s.name,
    placement: s.placement,
    sizes: s.sizes,
    active: s.active,
  }));
}

function staticAdForSlot(code: AdSlotCode, excludeCreativeIds: string[] = []): ContentAd | null {
  // 缺口③封死（2026-12-05，ads-fallback-3 lane）：静态示例回退同样
  // 受广告总开关约束。serveAd / 曝光点击接口
  // 均已在第一行查 isAdsEnabled()，唯独本函数两路调用方（无 D1 绑定、
  // D1 查询抛错回退）绕过 serveAd 直接取 ADS_SAMPLE。开关关闭时一律
  // 返回 null，不回退任何示例广告。现 ADS_SAMPLE 为空数组（2026-11-25
  // 质量审计已清空），本行是纵深防御：日后若有人重加示例广告，仍须
  // 遵守总开关，不会悄悄恢复投放。
  if (!isAdsEnabled()) return null;
  const slot = AD_SLOTS.find((s) => s.code === code);
  if (!slot?.active) return null;
  const ad = ADS_SAMPLE.find(
    (a) => a.slotCode === code && a.status === "approved" && !excludeCreativeIds.includes(a.id),
  );
  if (!ad) return null;
  return {
    id: ad.id,
    advertiser: ad.advertiser,
    title: ad.title,
    body: ad.description,
    imageUrl: "",
    targetUrl: ad.targetUrl,
    slotCode: ad.slotCode,
  };
}

/* ------------------------------------------------------------------ */
/* D1 读取                                                              */
/* ------------------------------------------------------------------ */

/** 取 D1 连接并确保种子数据已写入；无绑定或失败时返回 null（走静态回退）。 */
async function getSeededDb(): Promise<D1Like | null> {
  const db = getDb();
  if (!db) return null;
  try {
    await seedIfEmpty(db);
    return db;
  } catch {
    return null;
  }
}

/** D1 行 → 前台平台对象。按语言链接优先（migration-006），为空时沿用主链接。 */
function mapPlatformRow(
  r: PlatformRow,
  locale: Locale,
  tagsBySlug?: Map<string, PlatformTag[]>,
): ContentPlatform {
  const officialUrl = r.t_official_url || r.official_url;
  const rawAffiliateUrl = r.t_affiliate_url || r.affiliate_url;
  return {
    slug: r.slug,
    name: r.t_name || r.name,
    category: r.category as PlatformCategory,
    tagline: r.t_tagline || r.tagline,
    description:
      r.t_description ||
      localizePlatformDescription(r.slug, r.description, locale),
    officialUrl,
    // 2026-11-28 链接兜底：占位 Affiliate 链接归一化为空，前台不再
    // 渲染占位链接；hasAffiliate 标记真实链接，供按钮/文案区分显示。
    affiliateUrl: normalizeAffiliateUrl(rawAffiliateUrl, officialUrl),
    hasAffiliate: isRealAffiliateUrl(rawAffiliateUrl, officialUrl),
    brandColor: r.brand_color,
    logoPath: r.logo_path || `/platforms/${r.slug}.svg`,
    logoKind:
      r.logo_kind === "official" ? "official" : r.logo_kind === "user" ? "user" : "jb8",
    // migration-015：is_adult 列为准；旧库无该列时按旧口径（fun-web 即成人）回退。
    isAdult: r.is_adult === 1 || (r.is_adult == null && r.category === "fun-web"),
    featured: r.featured === 1,
    sortOrder: r.sort_order,
    active: r.active === 1,
    updatedAt: r.updated_at ?? undefined,
    tags: tagsBySlug?.get(r.slug) ?? [],
  };
}

/**
 * 平台列表查询。先按 migration-015 后的结构查（platforms.is_adult 列）；
 * 未应用 migration-015 的旧库会报错，此时回退到无 is_adult 的查询（18+
 * 按旧口径 fun-web 分类回退，见 mapPlatformRow）；未应用 migration-006
 * 的更旧库再回退到旧结构查询（按语言链接不可用，只用主链接），绝不因此丢数据。
 */
async function d1Platforms(
  db: D1Like,
  locale: Locale,
  category?: PlatformCategory,
): Promise<ContentPlatform[]> {
  const withLocaleUrls = `SELECT p.slug, p.name, p.category, p.tagline, p.description,
              p.official_url, p.affiliate_url, p.brand_color, p.logo_path, p.logo_kind, p.is_adult, p.updated_at,
              p.featured, p.sort_order, p.active,
              t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description,
              t.official_url AS t_official_url, t.affiliate_url AS t_affiliate_url
         FROM platforms p
         LEFT JOIN platform_translations t
           ON t.platform_id = p.id AND t.locale = ? AND t.status = 'published'
        WHERE p.active = 1 AND p.deleted_at IS NULL
          ${category ? "AND p.category = ?" : ""}
        ORDER BY p.category, p.sort_order, p.slug`;
  const withoutAdult = withLocaleUrls.replace(", p.is_adult", "");
  const legacy = withoutAdult.replace(
    ",\n              t.official_url AS t_official_url, t.affiliate_url AS t_affiliate_url",
    "",
  );
  const run = async (sql: string) =>
    (
      await db
        .prepare(sql)
        .bind(locale, ...(category ? [category] : []))
        .all<PlatformRow>()
    ).results;
  let rows: PlatformRow[];
  try {
    rows = await run(withLocaleUrls);
  } catch {
    try {
      rows = await run(withoutAdult);
    } catch {
      rows = await run(legacy);
    }
  }
  // 标签：一次批量查询挂到各平台行上；旧库（无标签表）返回空 Map，不阻塞列表。
  const tagsBySlug = await getTagsForPlatforms(
    db,
    rows.map((r) => r.slug),
    locale,
  );
  return rows.map((r) => mapPlatformRow(r, locale, tagsBySlug));
}

async function d1Platform(
  db: D1Like,
  locale: Locale,
  slug: string,
): Promise<ContentPlatform | null> {
  const withLocaleUrls = `SELECT p.slug, p.name, p.category, p.tagline, p.description,
              p.official_url, p.affiliate_url, p.brand_color, p.logo_path, p.logo_kind, p.is_adult, p.updated_at,
              p.featured, p.sort_order, p.active,
              t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description,
              t.official_url AS t_official_url, t.affiliate_url AS t_affiliate_url
         FROM platforms p
         LEFT JOIN platform_translations t
           ON t.platform_id = p.id AND t.locale = ? AND t.status = 'published'
        WHERE p.slug = ? AND p.active = 1 AND p.deleted_at IS NULL`;
  const withoutAdult = withLocaleUrls.replace(", p.is_adult", "");
  const legacy = withoutAdult.replace(
    ",\n              t.official_url AS t_official_url, t.affiliate_url AS t_affiliate_url",
    "",
  );
  const run = async (sql: string) =>
    db.prepare(sql).bind(locale, slug).first<PlatformRow>();
  let row: PlatformRow | null;
  try {
    row = await run(withLocaleUrls);
  } catch {
    try {
      row = await run(withoutAdult);
    } catch {
      row = await run(legacy);
    }
  }
  if (!row) return null;
  const tagsBySlug = await getTagsForPlatforms(db, [row.slug], locale);
  return mapPlatformRow(row, locale, tagsBySlug);
}

async function d1Sites(
  db: D1Like,
  locale: Locale,
  category?: string,
): Promise<ContentSite[]> {
  const rows = await db
    .prepare(
      `SELECT s.slug, s.title, s.summary, s.url, s.category, s.cover_color,
              s.views, s.likes, s.featured, s.sort_order,
              t.title AS t_title, t.summary AS t_summary
         FROM fun_sites s
         LEFT JOIN fun_site_translations t
           ON t.site_id = s.id AND t.locale = ? AND t.status = 'published'
        WHERE s.status = 'approved' AND s.deleted_at IS NULL
          ${category ? "AND s.category = ?" : ""}
        ORDER BY s.featured DESC, s.sort_order, s.slug`,
    )
    .bind(locale, ...(category ? [category] : []))
    .all<FunSiteRow>();
  return rows.results.map((r) => ({
    slug: r.slug,
    title: r.t_title || r.title,
    summary: r.t_summary || r.summary,
    url: r.url,
    category: r.category,
    coverColor: r.cover_color,
    views: r.views,
    likes: r.likes,
    featured: r.featured === 1,
    sortOrder: r.sort_order,
  }));
}

async function d1Site(
  db: D1Like,
  locale: Locale,
  slug: string,
): Promise<ContentSite | null> {
  const row = await db
    .prepare(
      `SELECT s.slug, s.title, s.summary, s.url, s.category, s.cover_color,
              s.views, s.likes, s.featured, s.sort_order,
              t.title AS t_title, t.summary AS t_summary
         FROM fun_sites s
         LEFT JOIN fun_site_translations t
           ON t.site_id = s.id AND t.locale = ? AND t.status = 'published'
        WHERE s.slug = ? AND s.status = 'approved' AND s.deleted_at IS NULL`,
    )
    .bind(locale, slug)
    .first<FunSiteRow>();
  if (!row) return null;
  return {
    slug: row.slug,
    title: row.t_title || row.title,
    summary: row.t_summary || row.summary,
    url: row.url,
    category: row.category,
    coverColor: row.cover_color,
    views: row.views,
    likes: row.likes,
    featured: row.featured === 1,
    sortOrder: row.sort_order,
  };
}

async function d1Communities(db: D1Like): Promise<ContentCommunity[]> {
  const rows = await db
    .prepare(
      `SELECT slug, name, url, enabled, sort_order, icon FROM communities
        ORDER BY sort_order, slug`,
    )
    .all<CommunityRow>();
  return rows.results.map((r) => ({
    slug: r.slug,
    name: r.name,
    url: r.url,
    enabled: r.enabled === 1,
    sortOrder: r.sort_order,
    icon: r.icon ?? "",
  }));
}

async function d1Articles(
  db: D1Like,
  locale: Locale,
): Promise<ContentArticle[]> {
  const rows = await db
    .prepare(
      `SELECT a.slug, a.category, a.publish_at, a.updated_at, a.author,
              t.h1 AS t_h1, t.seo_title AS t_seo_title,
              t.body_markdown AS t_body_markdown, t.meta_description AS t_meta_description
         FROM cms_articles a
         LEFT JOIN cms_article_translations t
           ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
        WHERE a.status = 'published' AND a.deleted_at IS NULL AND a.category != 'legal'
        ORDER BY a.publish_at DESC, a.slug`,
    )
    .bind(locale)
    .all<ArticleRow>();
  return rows.results.map((r) => {
    const title = r.t_h1 || r.t_seo_title || r.slug;
    const body = r.t_body_markdown || "";
    return {
      slug: r.slug,
      title,
      summary: r.t_meta_description || plainSummary(body),
      body,
      category: r.category,
      source: r.category === "announcements" ? "官方公告" : "JB8.ai 编辑部",
      author: r.author ?? "",
      publishedAt: r.publish_at ?? "",
      updatedAt: r.updated_at ?? "",
    };
  });
}

async function d1Article(
  db: D1Like,
  locale: Locale,
  slug: string,
): Promise<ContentArticle | null> {
  const row = await db
    .prepare(
      `SELECT a.slug, a.category, a.publish_at, a.updated_at, a.author,
              t.h1 AS t_h1, t.seo_title AS t_seo_title,
              t.body_markdown AS t_body_markdown, t.meta_description AS t_meta_description
         FROM cms_articles a
         LEFT JOIN cms_article_translations t
           ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
        WHERE a.slug = ? AND a.status = 'published' AND a.deleted_at IS NULL AND a.category != 'legal'`,
    )
    .bind(locale, slug)
    .first<ArticleRow>();
  if (!row) return null;
  const title = row.t_h1 || row.t_seo_title || row.slug;
  const body = row.t_body_markdown || "";
  return {
    slug: row.slug,
    title,
    summary: row.t_meta_description || plainSummary(body),
    body,
    category: row.category,
    source: row.category === "announcements" ? "官方公告" : "JB8.ai 编辑部",
    author: row.author ?? "",
    publishedAt: row.publish_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

async function d1AdSlots(db: D1Like): Promise<ContentAdSlot[]> {
  const rows = await db
    .prepare(
      `SELECT code, name, placement, sizes, active FROM ad_slots ORDER BY code`,
    )
    .all<AdSlotRow>();
  return rows.results.map((r) => ({
    code: r.code,
    name: r.name,
    placement: r.placement,
    sizes: JSON.parse(r.sizes || "[]") as string[],
    active: r.active === 1,
  }));
}

/**
 * AD-B：前台取数统一走 lib/ads.ts serveAd（设备端 + 上限 + 每日频次
 * 校验 + 跨插槽去重），不再各写一套查询。旧版的独立 SQL（无设备过滤、
 * 无 max_impressions/max_clicks/freq_cap 校验）已删除。
 * freq_cap_per_day / max_impressions / max_clicks 为 NULL 时 serveAd
 * 视为未设置、默认不限（全库现为 NULL，回填值由用户/运营定）。
 */
async function d1AdForSlot(
  db: D1Like,
  code: AdSlotCode,
  locale: Locale,
  opts: { device?: "desktop" | "mobile" | "all"; excludeCreativeIds?: string[] } = {},
): Promise<ContentAd | null> {
  const served = await serveAd(db, code, {
    locale,
    device: opts.device,
    excludeCreativeIds: opts.excludeCreativeIds,
  });
  if (!served) return null;
  return {
    id: served.creativeId,
    advertiser: served.advertiser,
    title: served.title,
    body: served.body,
    imageUrl: served.imageUrl,
    targetUrl: served.targetUrl,
    slotCode: code,
  };
}

/**
 * AD-B：同一请求内各插槽已投放的创意（slotCode → creativeId）。
 * React cache() 按请求隔离（Next.js RSC 渲染同一请求共享同一实例）：
 * 同一页面先渲染的插槽登记创意，后续插槽跳过该创意、取次优；同一
 * 插槽重复取数（浏览器详情页 hasAdA 预检 + AdSlot 二次取数）不互相
 * 排除，避免单创意插槽预检后渲染取不到广告。
 * 注意：cache() 只在 React 请求上下文内共享；请求外调用（如单元
 * 测试、路由处理器）时每次调用取到独立实例，去重不生效（但不报错，
 * 退化为无去重的正常取数）。跨插槽去重的端到端验证须在真机/预发布
 * 环境做（同一页两个插槽共用一个创意）。
 */
const getClaimedCreatives = cache((): Map<string, string> => new Map<string, string>());

/* ------------------------------------------------------------------ */
/* 对外接口（Server Components 调用；禁止在 Client Component 中调用）   */
/* ------------------------------------------------------------------ */

export async function getPlatforms(
  locale: Locale,
  category?: PlatformCategory,
): Promise<ContentPlatform[]> {
  const db = await getSeededDb();
  if (!db) return staticPlatforms(category, locale);
  try {
    return await d1Platforms(db, locale, category);
  } catch {
    return staticPlatforms(category, locale);
  }
}

export async function getPlatform(
  locale: Locale,
  slug: string,
): Promise<ContentPlatform | null> {
  const db = await getSeededDb();
  if (!db) return staticPlatform(slug, locale);
  try {
    // D1 可用时以 D1 为准：查不到即不存在/已下架，不回退静态数据。
    return await d1Platform(db, locale, slug);
  } catch {
    return staticPlatform(slug, locale);
  }
}

export async function getSites(
  locale: Locale,
  category?: string,
): Promise<ContentSite[]> {
  const db = await getSeededDb();
  if (!db) return staticSites(category);
  try {
    return await d1Sites(db, locale, category);
  } catch {
    return staticSites(category);
  }
}

export async function getSite(
  locale: Locale,
  slug: string,
): Promise<ContentSite | null> {
  const db = await getSeededDb();
  if (!db) return staticSite(slug);
  try {
    // D1 可用时以 D1 为准：查不到即未审核通过/已下架，不回退静态数据。
    return await d1Site(db, locale, slug);
  } catch {
    return staticSite(slug);
  }
}

export async function getCommunities(): Promise<ContentCommunity[]> {
  const db = await getSeededDb();
  if (!db) return staticCommunities();
  try {
    return await d1Communities(db);
  } catch {
    return staticCommunities();
  }
}

export async function getArticles(locale: Locale): Promise<ContentArticle[]> {
  const db = await getSeededDb();
  if (!db) return [];
  try {
    // 合并后唯一事实来源为统一表；库内无已发布文章时返回空（前台显示空状态），
    // 不再回退静态 NEWS/公告（静态回退已随合并删除）。
    return await d1Articles(db, locale);
  } catch {
    return [];
  }
}

export async function getArticle(
  locale: Locale,
  slug: string,
): Promise<ContentArticle | null> {
  const db = await getSeededDb();
  if (!db) return null;
  try {
    return await d1Article(db, locale, slug);
  } catch {
    return null;
  }
}

export interface ContentOfficialPost {
  id: string;
  title: string;
  summary: string;
  category: string;
  createdAt: string;
  /**
   * 首页置顶标记。CMS 文章无置顶到首页机制，本字段恒为 0（原置顶帖
   * 2026-12-02 起已全部取消置顶，静态置顶卡片本就为空）；字段保留只为
   * OfficialSection 的静态置顶渲染路径不用改签名，阶段 2 再定最终形态。
   */
  pinnedHome: number;
}

/**
 * 首页“资讯精选”官方区（2026-12-05 阶段 1 改源）：
 * 走 CMS 文章（category='announcements' 站内公告，已发布；语言回退与
 * getPublishedCmsArticles 同口径：请求语言 → en，中文语言再经 zh-CN）。
 * id 取文章 slug（首页静态卡片不渲染本字段为帖子链接，见 OfficialSection）；
 * 无公告时返回 []，首页该区隐藏，绝不编造。
 */
async function d1OfficialPosts(db: D1Like, limit: number, locale?: Locale): Promise<ContentOfficialPost[]> {
  // total 不用（只取帖子），skipTotal 跳过 COUNT(*)（D1 压量）。
  const { items } = await getPublishedCmsArticles(db, locale ?? "zh-CN", {
    category: "announcements",
    limit,
    skipTotal: true,
  });
  const out: ContentOfficialPost[] = [];
  for (const { article, translation } of items) {
    const title = (translation?.h1 || translation?.seo_title || "").trim();
    if (!title) continue;
    out.push({
      id: article.slug,
      title,
      summary: translation?.meta_description ?? "",
      category: article.category,
      createdAt: article.publish_at ?? article.created_at ?? "",
      pinnedHome: 0,
    });
  }
  return out;
}

export async function getOfficialPosts(limit = 4, locale?: Locale): Promise<ContentOfficialPost[]> {
  const db = await getSeededDb();
  if (!db) return [];
  try {
    return await d1OfficialPosts(db, limit, locale);
  } catch {
    return [];
  }
}

/**
 * 首页一次取数（V3.8 P0-5 性能：精简首页 D1 查询）。
 * 一次 seedIfEmpty + 一次并行查询取齐平台 / 社区 / 官方帖，
 * 取代原来每区各调一次 getSeededDb（每次都做 COUNT(*) 种子检查）
 * 与分三次查平台的做法；无 D1 时回退静态种子（官方帖无静态回退）。
 */
export async function getHomeData(locale: Locale): Promise<{
  platforms: ContentPlatform[];
  communities: ContentCommunity[];
  officialPosts: ContentOfficialPost[];
}> {
  const db = await getSeededDb();
  if (!db) {
    return {
      platforms: staticPlatforms(undefined, locale),
      communities: staticCommunities(),
      officialPosts: [],
    };
  }
  try {
    const [platforms, communities, officialPosts] = await Promise.all([
      d1Platforms(db, locale),
      d1Communities(db),
      d1OfficialPosts(db, 4, locale),
    ]);
    return { platforms, communities, officialPosts };
  } catch {
    return {
      platforms: staticPlatforms(undefined, locale),
      communities: staticCommunities(),
      officialPosts: [],
    };
  }
}

export async function getAdSlots(): Promise<ContentAdSlot[]> {
  const db = await getSeededDb();
  if (!db) return staticAdSlots();
  try {
    return await d1AdSlots(db);
  } catch {
    return staticAdSlots();
  }
}

/**
 * AD-B：前台广告统一入口。D1 路径走 serveAd（设备端 + 上限 + 每日频次
 * 校验）；跨插槽去重：同一请求内其他插槽已投放的创意自动排除、取次优。
 * 设备端：只用 opts.device 显式值，绝不读请求头 UA——
 * 详情页 headers() 根治（2026-12-03）：旧的 UA 设备检测读 headers() 曾让
 * 静态预渲染的详情页在运行时缓存未命中重渲染时抛
 * "Page changed from static to dynamic at runtime" 而 500（8dd336da 回滚）。
 * try/catch 挡不住（构建期 bailout 被吞，Next 误判全静态；运行期再调即抛）。
 * opts.device 不传时 serveAd 不过滤设备（device=undefined 的既定回退）；
 * 生产核实：194 个真实活动全为 device='all'，唯一 mobile-only 是 slot E
 * 测试活动，slot G 本就无投放——不检测设备零行为影响。
 */
export async function getAdForSlot(
  code: AdSlotCode,
  locale: Locale,
  opts: { device?: "desktop" | "mobile" | "all"; excludeCreativeIds?: string[] } = {},
): Promise<ContentAd | null> {
  const db = await getSeededDb();
  // 静态安全：渲染期绝不读 headers()；device 未显式指定即不过滤设备。
  const device = opts.device;
  // 跨插槽去重：排除其他插槽在本请求已登记的创意（不含本插槽自身，
  // 见 getClaimedCreatives 注释）与调用方显式排除的创意。
  const claimed = getClaimedCreatives();
  const exclude = new Set<string>(opts.excludeCreativeIds ?? []);
  for (const [slot, creativeId] of claimed) {
    if (slot !== code) exclude.add(creativeId);
  }
  const excludeList = [...exclude];
  let ad: ContentAd | null;
  if (!db) {
    ad = staticAdForSlot(code, excludeList);
  } else {
    try {
      // D1 可用时以 D1 投放为准：无有效投放即无广告，不回退示例广告。
      ad = await d1AdForSlot(db, code, locale, { device, excludeCreativeIds: excludeList });
    } catch {
      ad = staticAdForSlot(code, excludeList);
    }
  }
  if (ad) claimed.set(code, ad.id);
  return ad;
}

/** 与 /api/content 一致的通用入口：按 type 取数，返回同一信封形状。 */
export interface ContentEnvelope<T> {
  ok: true;
  data: { items: T[] };
  source: "d1" | "static";
}

export async function getContent(
  type: ContentType,
  opts: { locale?: Locale; category?: string } = {},
): Promise<
  | ContentEnvelope<ContentPlatform>
  | ContentEnvelope<ContentSite>
  | ContentEnvelope<ContentCommunity>
  | ContentEnvelope<ContentArticle>
  | ContentEnvelope<ContentAdSlot>
> {
  const locale: Locale = opts.locale ?? "zh-CN";
  const source: "d1" | "static" = (await getSeededDb()) ? "d1" : "static";
  switch (type) {
    case "platforms":
      return {
        ok: true,
        data: {
          items: await getPlatforms(
            locale,
            opts.category as PlatformCategory | undefined,
          ),
        },
        source,
      };
    case "fun_sites":
      return {
        ok: true,
        data: { items: await getSites(locale, opts.category) },
        source,
      };
    case "communities":
      return { ok: true, data: { items: await getCommunities() }, source };
    case "articles":
      return { ok: true, data: { items: await getArticles(locale) }, source };
    case "ad_slots":
      return { ok: true, data: { items: await getAdSlots() }, source };
  }
}

/** 趣站分类（静态分类法，后台分类如需改动由子代理 A 的接口提供）。 */
export { SITE_CATEGORIES };
