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
 * 注意：articles 在 D1 种子流程中没有种子行（seedIfEmpty 只种子平台 /
 * 趣站 / 广告 / 社区），因此 D1 articles 为空时回退静态 NEWS；
 * 后台新建的已发布文章一旦入库即优先展示。平台 / 趣站 / 社区 / 广告
 * 在 D1 可用时以 D1 为准（seedIfEmpty 保证首次即有种子数据），
 * 后台的分类、排序、上下架、启用停用改动无需重新部署即可同步
 *（页面均为 force-dynamic，每请求实时读库）。
 */
import { getDb, seedIfEmpty, type D1Like } from "./d1";
import {
  PLATFORMS,
  type Platform,
  type PlatformCategory,
} from "./data/platforms";
import {
  ANNOUNCEMENTS,
  NEWS,
  SITES,
  SITE_CATEGORIES,
  type Site,
  type NewsArticle,
} from "./data/sites";
import { COMMUNITIES, type CommunityLink } from "./data/communities";
import { ADS_SAMPLE, AD_SLOTS, type AdSlotCode } from "./data/ads";
import type { Locale } from "./i18n";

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
  brandColor: string;
  logoPath: string;
  featured: boolean;
  sortOrder: number;
  active: boolean;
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
  featured: number;
  sort_order: number;
  active: number;
  t_name?: string | null;
  t_tagline?: string | null;
  t_description?: string | null;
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
}

interface ArticleRow {
  slug: string;
  title: string;
  body: string;
  category: string;
  published_at: string | null;
  t_title?: string | null;
  t_body?: string | null;
}

interface AdSlotRow {
  code: string;
  name: string;
  placement: string;
  sizes: string;
  active: number;
}

interface AdCreativeRow {
  id: string;
  advertiser: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  slot_code: string;
}

/* ------------------------------------------------------------------ */
/* 静态回退（lib/data/*，仅作 D1 种子源与无库时的兜底）               */
/* ------------------------------------------------------------------ */

function staticPlatforms(category?: PlatformCategory): ContentPlatform[] {
  return PLATFORMS.filter((p) => !category || p.category === category).map(
    (p: Platform): ContentPlatform => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tagline: p.tagline,
      description: p.description,
      officialUrl: p.officialUrl,
      affiliateUrl: p.affiliateUrl ?? "",
      brandColor: p.brandColor,
      logoPath: `/platforms/${p.slug}.svg`,
      featured: p.featured,
      sortOrder: p.sortOrder,
      active: p.active,
    }),
  );
}

function staticPlatform(slug: string): ContentPlatform | null {
  const p = PLATFORMS.find((x) => x.slug === slug);
  return p ? staticPlatforms().find((x) => x.slug === slug) ?? null : null;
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
      }),
    );
}

/** 静态资讯：NEWS 为文章主体；ANNOUNCEMENTS 以公告分类并入同一列表。 */
function staticArticles(): ContentArticle[] {
  const news: ContentArticle[] = NEWS.map(
    (n: NewsArticle): ContentArticle => ({
      slug: n.slug,
      title: n.title,
      summary: n.summary,
      body: n.summary,
      category: "news",
      source: n.source,
      author: n.author,
      publishedAt: n.publishedAt,
    }),
  );
  const announcements: ContentArticle[] = ANNOUNCEMENTS.map((a) => ({
    slug: a.slug,
    title: a.title,
    summary: a.summary,
    body: a.summary,
    category: "announcements",
    source: "官方公告",
    author: "JB8.ai 编辑部",
    publishedAt: a.publishedAt,
  }));
  return [...news, ...announcements].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );
}

function staticArticle(slug: string): ContentArticle | null {
  return staticArticles().find((a) => a.slug === slug) ?? null;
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

function staticAdForSlot(code: AdSlotCode): ContentAd | null {
  const slot = AD_SLOTS.find((s) => s.code === code);
  if (!slot?.active) return null;
  const ad = ADS_SAMPLE.find(
    (a) => a.slotCode === code && a.status === "approved",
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

async function d1Platforms(
  db: D1Like,
  locale: Locale,
  category?: PlatformCategory,
): Promise<ContentPlatform[]> {
  const rows = await db
    .prepare(
      `SELECT p.slug, p.name, p.category, p.tagline, p.description,
              p.official_url, p.affiliate_url, p.brand_color, p.logo_path,
              p.featured, p.sort_order, p.active,
              t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description
         FROM platforms p
         LEFT JOIN platform_translations t
           ON t.platform_id = p.id AND t.locale = ? AND t.status = 'published'
        WHERE p.active = 1 AND p.deleted_at IS NULL
          ${category ? "AND p.category = ?" : ""}
        ORDER BY p.category, p.sort_order, p.slug`,
    )
    .bind(locale, ...(category ? [category] : []))
    .all<PlatformRow>();
  return rows.results.map((r) => ({
    slug: r.slug,
    name: r.t_name || r.name,
    category: r.category as PlatformCategory,
    tagline: r.t_tagline || r.tagline,
    description: r.t_description || r.description,
    officialUrl: r.official_url,
    affiliateUrl: r.affiliate_url,
    brandColor: r.brand_color,
    logoPath: r.logo_path || `/platforms/${r.slug}.svg`,
    featured: r.featured === 1,
    sortOrder: r.sort_order,
    active: r.active === 1,
  }));
}

async function d1Platform(
  db: D1Like,
  locale: Locale,
  slug: string,
): Promise<ContentPlatform | null> {
  const row = await db
    .prepare(
      `SELECT p.slug, p.name, p.category, p.tagline, p.description,
              p.official_url, p.affiliate_url, p.brand_color, p.logo_path,
              p.featured, p.sort_order, p.active,
              t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description
         FROM platforms p
         LEFT JOIN platform_translations t
           ON t.platform_id = p.id AND t.locale = ? AND t.status = 'published'
        WHERE p.slug = ? AND p.active = 1 AND p.deleted_at IS NULL`,
    )
    .bind(locale, slug)
    .first<PlatformRow>();
  if (!row) return null;
  return {
    slug: row.slug,
    name: row.t_name || row.name,
    category: row.category as PlatformCategory,
    tagline: row.t_tagline || row.tagline,
    description: row.t_description || row.description,
    officialUrl: row.official_url,
    affiliateUrl: row.affiliate_url,
    brandColor: row.brand_color,
    logoPath: row.logo_path || `/platforms/${row.slug}.svg`,
    featured: row.featured === 1,
    sortOrder: row.sort_order,
    active: row.active === 1,
  };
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
      `SELECT slug, name, url, enabled, sort_order FROM communities
        ORDER BY sort_order, slug`,
    )
    .all<CommunityRow>();
  return rows.results.map((r) => ({
    slug: r.slug,
    name: r.name,
    url: r.url,
    enabled: r.enabled === 1,
    sortOrder: r.sort_order,
  }));
}

async function d1Articles(
  db: D1Like,
  locale: Locale,
): Promise<ContentArticle[]> {
  const rows = await db
    .prepare(
      `SELECT a.slug, a.title, a.body, a.category, a.published_at,
              t.title AS t_title, t.body AS t_body
         FROM articles a
         LEFT JOIN article_translations t
           ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
        WHERE a.status = 'published' AND a.deleted_at IS NULL
        ORDER BY a.published_at DESC, a.slug`,
    )
    .bind(locale)
    .all<ArticleRow>();
  return rows.results.map((r) => {
    const title = r.t_title || r.title;
    const body = r.t_body || r.body;
    return {
      slug: r.slug,
      title,
      summary: body.slice(0, 200),
      body,
      category: r.category,
      source: r.category === "announcements" ? "官方公告" : "JB8.ai 编辑部",
      author: "JB8.ai 编辑部",
      publishedAt: r.published_at ?? "",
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
      `SELECT a.slug, a.title, a.body, a.category, a.published_at,
              t.title AS t_title, t.body AS t_body
         FROM articles a
         LEFT JOIN article_translations t
           ON t.article_id = a.id AND t.locale = ? AND t.status = 'published'
        WHERE a.slug = ? AND a.status = 'published' AND a.deleted_at IS NULL`,
    )
    .bind(locale, slug)
    .first<ArticleRow>();
  if (!row) return null;
  const title = row.t_title || row.title;
  const body = row.t_body || row.body;
  return {
    slug: row.slug,
    title,
    summary: body.slice(0, 200),
    body,
    category: row.category,
    source: row.category === "announcements" ? "官方公告" : "JB8.ai 编辑部",
    author: "JB8.ai 编辑部",
    publishedAt: row.published_at ?? "",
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

async function d1AdForSlot(
  db: D1Like,
  code: AdSlotCode,
  locale: Locale,
): Promise<ContentAd | null> {
  const slot = await db
    .prepare(`SELECT code, active FROM ad_slots WHERE code = ?`)
    .bind(code)
    .first<{ code: string; active: number }>();
  if (!slot || slot.active !== 1) return null;
  const now = new Date().toISOString();
  const rows = await db
    .prepare(
      `SELECT c.id, c.advertiser, c.title, c.body, c.image_url, c.target_url,
              s.code AS slot_code
         FROM ad_campaigns camp
         JOIN ad_creatives c ON c.id = camp.creative_id
         JOIN ad_slots s ON s.id = camp.slot_id
        WHERE s.code = ? AND camp.status = 'active' AND c.status = 'approved'
          AND (camp.starts_at IS NULL OR camp.starts_at <= ?)
          AND (camp.ends_at IS NULL OR camp.ends_at >= ?)
          AND (camp.locale = '' OR camp.locale = ?)
        ORDER BY camp.priority DESC, camp.weight DESC, camp.created_at DESC
        LIMIT 1`,
    )
    .bind(code, now, now, locale)
    .all<AdCreativeRow>();
  const ad = rows.results[0];
  if (!ad) return null;
  return {
    id: ad.id,
    advertiser: ad.advertiser,
    title: ad.title,
    body: ad.body,
    imageUrl: ad.image_url,
    targetUrl: ad.target_url,
    slotCode: ad.slot_code as AdSlotCode,
  };
}

/* ------------------------------------------------------------------ */
/* 对外接口（Server Components 调用；禁止在 Client Component 中调用）   */
/* ------------------------------------------------------------------ */

export async function getPlatforms(
  locale: Locale,
  category?: PlatformCategory,
): Promise<ContentPlatform[]> {
  const db = await getSeededDb();
  if (!db) return staticPlatforms(category);
  try {
    return await d1Platforms(db, locale, category);
  } catch {
    return staticPlatforms(category);
  }
}

export async function getPlatform(
  locale: Locale,
  slug: string,
): Promise<ContentPlatform | null> {
  const db = await getSeededDb();
  if (!db) return staticPlatform(slug);
  try {
    // D1 可用时以 D1 为准：查不到即不存在/已下架，不回退静态数据。
    return await d1Platform(db, locale, slug);
  } catch {
    return staticPlatform(slug);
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
  if (!db) return staticArticles();
  try {
    const rows = await d1Articles(db, locale);
    // D1 种子不含文章：库内无已发布文章时回退静态 NEWS/公告，
    // 后台新建文章入库后即优先展示。
    return rows.length > 0 ? rows : staticArticles();
  } catch {
    return staticArticles();
  }
}

export async function getArticle(
  locale: Locale,
  slug: string,
): Promise<ContentArticle | null> {
  const db = await getSeededDb();
  if (!db) return staticArticle(slug);
  try {
    // D1 可用且库内已有文章时以 D1 为准；库内无文章时回退静态 NEWS。
    const row = await d1Article(db, locale, slug);
    if (row) return row;
    const any = await d1Articles(db, locale);
    return any.length > 0 ? null : staticArticle(slug);
  } catch {
    return staticArticle(slug);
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

export async function getAdForSlot(
  code: AdSlotCode,
  locale: Locale,
): Promise<ContentAd | null> {
  const db = await getSeededDb();
  if (!db) return staticAdForSlot(code);
  try {
    // D1 可用时以 D1 投放为准：无有效投放即无广告，不回退示例广告。
    return await d1AdForSlot(db, code, locale);
  } catch {
    return staticAdForSlot(code);
  }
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
