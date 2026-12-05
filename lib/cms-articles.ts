/**
 * JB8.ai 文章 CMS — 纯逻辑层（内容运营第一阶段，2026-11-28）。
 *
 * 不依赖 D1 / Next，可直接单元测试。DB 存取见 lib/cms-store.ts，
 * 后台 API 见 app/api/admin/cms-articles/**。
 *
 * 命名：库里已有旧 `articles`（站内公告）表，本轮新表一律 `cms_` 前缀，
 * 详见 docs/CMS_GAP_ASSESSMENT.md §0。
 */

export const CMS_STATUSES = ["draft", "in_review", "scheduled", "published", "withdrawn", "rejected"] as const;
export type CmsStatus = (typeof CMS_STATUSES)[number];

/**
 * 文章分类（合并后，2026-11-28）：原 7 个内容运营分类 + `announcements`（旧站内公告
 * 并入）+ `legal`（法律页，动态法律页依赖该分类，见 docs/ARTICLE_MERGE_PLAN.md §1.4）。
 * `legal` 不进前台文章列表/详情（由 /legal/<slug> 承载），见 CMS_PUBLIC_CATEGORIES。
 *
 * 旧值（2026-12-02 migration-077 起）：分类定义迁 DB 表 cms_categories，
 * 主题频道（casino/exchange/dex/web3/news/tutorial/security/community/
 * announcements/legal）为准，见 lib/cms-categories.ts。本常量仅作旧库回退
 *（cms_categories 表不存在时写操作校验与既有测试仍认旧值）；新代码
 * 读分类一律走 lib/cms-categories.ts，不许再以本常量为准。
 */
export const CMS_CATEGORIES = [
  "news",
  "cex-review",
  "dex-review",
  "casino-review",
  "exchange-review",
  "fun-web-review",
  "platform-review",
  "tutorial",
  "community-feature",
  "announcements",
  "legal",
] as const;
export type CmsCategory = (typeof CMS_CATEGORIES)[number];

export const CMS_CATEGORY_LABELS: Record<CmsCategory, string> = {
  news: "资讯",
  "cex-review": "CEX 评测",
  "dex-review": "DEX 评测",
  "casino-review": "赌场评测",
  "exchange-review": "交易所评测",
  "fun-web-review": "趣站评测",
  "platform-review": "平台评测",
  tutorial: "教程",
  "community-feature": "社区精选",
  announcements: "站内公告",
  legal: "法律页",
};

/** 前台文章列表/详情可见的分类（排除 legal：法律页由 /legal/<slug> 承载）。 */
export const CMS_PUBLIC_CATEGORIES = CMS_CATEGORIES.filter((c) => c !== "legal");

/** 内容生产语言组（九语言；2026-11-30 俄语轮：文章俄语翻译排第三阶段，
 * 本阶段 CMS_LOCALES 暂不加 ru——/ru 文章页走 getPublishedTranslation
 * 的 [ru, "en"] 回退；第三阶段翻文章时再把 ru 加进本表与后台表单）。 */
export const CMS_LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"] as const;
export type CmsLocale = (typeof CMS_LOCALES)[number];
export const CMS_TRANSLATION_STATUSES = ["draft", "reviewed", "published"] as const;

export const CMS_TOPIC_STATUSES = ["idea", "researching", "drafting", "review", "published", "dropped"] as const;

/**
 * 状态机：草稿 → 待审 → 已排期 → 已发布 → 已撤回；退回可回草稿重走。
 * published → withdrawn 是唯一撤回路径；withdrawn/rejected 只能回 draft。
 */
const TRANSITIONS: Record<CmsStatus, CmsStatus[]> = {
  draft: ["in_review"],
  in_review: ["scheduled", "published", "rejected", "draft"],
  scheduled: ["published", "withdrawn", "draft"],
  published: ["withdrawn"],
  withdrawn: ["draft"],
  rejected: ["draft"],
};

/* ---------------- 分级审核（决策包第 5 项，2026-12-05，Lane A） ---------------- */

/**
 * 常规类（自动发）：提交审核（draft → in_review）时由服务端同步自动批准，
 * 与手动审核同门禁（≥1 已发布翻译行 + 原创检测关；未来排期进 scheduled）。
 * 分类名与 lib/cms-categories.ts 的 DB 频道对齐：DB 频道 `community`
 * 是旧值 `community-feature` 的后继（同一“社区精选”频道），两者都认；
 * `news` / `tutorial` 新旧一致。
 * 未列入本表的所有分类一律走人工审核（默认人工，fail closed），包括
 * security / web3 等未在 D-A1 点名的频道。
 */
export const AUTO_APPROVE_CATEGORIES = ["news", "tutorial", "community-feature", "community"] as const;

/**
 * 人工审保留：评测类、法律页、站内公告。旧评测分类值（cex-review /
 * dex-review / casino-review / exchange-review / fun-web-review /
 * platform-review）与 DB 频道（casino / exchange / dex / web3，
 * migration-077 合并口径：cex-review + exchange-review → exchange）
 * 都列出，旧库数据与新频道数据同口径。本表只作说明与后台展示用；
 * 是否自动批准只以 AUTO_APPROVE_CATEGORIES 为准，不以本表为准。
 */
export const MANUAL_REVIEW_CATEGORIES = [
  "cex-review",
  "dex-review",
  "casino-review",
  "exchange-review",
  "fun-web-review",
  "platform-review",
  "casino",
  "exchange",
  "dex",
  "web3",
  "announcements",
  "legal",
] as const;

/** 自动批准写入 cms_article_reviews 的 reviewer 标记（系统自动，非真人）。 */
export const AUTO_APPROVE_REVIEWER = "system:auto";

/** 批次抽查比例：自动发布中确定性抽取 10% 为抽查样本（见 isAutoApproveSample）。 */
export const AUTO_SAMPLE_RATE = 10;

/** 该分类是否走自动批准（常规类）。 */
export function isAutoApproveCategory(category: string): boolean {
  return (AUTO_APPROVE_CATEGORIES as readonly string[]).includes(category);
}

/**
 * 确定性抽查：以文章 id 的 FNV-1a 哈希取模，不引入随机状态，同一文章
 * 每次判定结果相同。样本查找方式：审核记录 comment 含“抽查样本”，
 * 或审计日志 action = `cms_article.auto_sample`。
 */
export function isAutoApproveSample(articleId: string): boolean {
  let hash = 0x811c9dc5;
  for (let i = 0; i < articleId.length; i++) {
    hash ^= articleId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return Math.abs(hash) % AUTO_SAMPLE_RATE === 0;
}

export function canTransition(from: CmsStatus, to: CmsStatus): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}

export function isCmsStatus(v: unknown): v is CmsStatus {
  return typeof v === "string" && (CMS_STATUSES as readonly string[]).includes(v);
}

/** 定时发布：状态为 scheduled 且排期时间已到（<= now）。 */
export function isDueForPublish(status: string, scheduledAt: string | null | undefined, now: Date = new Date()): boolean {
  if (status !== "scheduled" || !scheduledAt) return false;
  const t = Date.parse(scheduledAt);
  return Number.isFinite(t) && t <= now.getTime();
}

/** 是否已过失效日（expires_at 已到且仍为 published）。 */
export function isExpired(status: string, expiresAt: string | null | undefined, now: Date = new Date()): boolean {
  if (status !== "published" || !expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t <= now.getTime();
}

/** 是否超 90 天未核验（已发布文章的失效提醒口径，见评估文档 §2 #11）。 */
export function isStaleVerification(
  status: string,
  lastVerifiedAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (status !== "published") return false;
  if (!lastVerifiedAt) return true;
  const t = Date.parse(lastVerifiedAt);
  if (!Number.isFinite(t)) return true;
  return now.getTime() - t > 90 * 24 * 60 * 60 * 1000;
}

export function isRtlLocale(locale: string): boolean {
  return locale === "ar";
}

export interface FaqItem {
  q: string;
  a: string;
}

/* ---------------- 专题文章扩展字段（migration-038，2026-11-28） ---------------- */

/** 品牌链接键：专题五家（M88、BK8、FUN88、Pinnacle 平博、MK体育）。 */
export const BRAND_LINK_KEYS = ["m88", "bk8", "fun88", "pinnacle", "mk"] as const;
export type BrandLinkKey = (typeof BRAND_LINK_KEYS)[number];
export type BrandLinks = Partial<Record<BrandLinkKey, string>>;

/** 赞助图片版权状态：official 官方提供 / licensed 已授权 / cc0 公共领域 / pending 待补充。 */
export const SPONSOR_LICENSE_STATUSES = ["official", "licensed", "cc0", "pending"] as const;
export type SponsorLicenseStatus = (typeof SPONSOR_LICENSE_STATUSES)[number];

export interface SponsorImage {
  brand: BrandLinkKey;
  image_url: string;
  caption: string;
  source_url: string;
  license_status: SponsorLicenseStatus;
}

export interface UpdateLogEntry {
  date: string;
  note: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 品牌链接校验：键须为五家之一，值须为 http(s) URL 或空（空 = 未填）。 */
export function validateBrandLinks(v: unknown): { links: BrandLinks; errors: string[] } {
  const errors: string[] = [];
  if (v === undefined || v === null) return { links: {}, errors };
  if (typeof v !== "object" || Array.isArray(v)) return { links: {}, errors: ["brand_links 须为对象"] };
  const links: BrandLinks = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (!(BRAND_LINK_KEYS as readonly string[]).includes(k)) {
      errors.push(`brand_links.${k} 不在五家品牌内（m88、bk8、fun88、pinnacle、mk）`);
      continue;
    }
    const url = typeof val === "string" ? val.trim() : "";
    if (url && !isHttpUrl(url)) errors.push(`brand_links.${k} 须为 http(s) URL`);
    else if (url) links[k as BrandLinkKey] = url;
  }
  return { links, errors };
}

/** 相关文章校验：slug 数组，不超过 10 个，去重。 */
export function validateRelatedArticles(v: unknown): { slugs: string[]; errors: string[] } {
  const errors: string[] = [];
  if (v === undefined || v === null) return { slugs: [], errors };
  if (!Array.isArray(v)) return { slugs: [], errors: ["related_articles 须为数组"] };
  const slugs: string[] = [];
  for (const [i, s] of v.entries()) {
    if (typeof s !== "string" || !SLUG_RE.test(s.trim())) {
      errors.push(`related_articles[${i}] 须为合法 slug`);
      continue;
    }
    if (!slugs.includes(s.trim())) slugs.push(s.trim());
  }
  if (slugs.length > 10) errors.push("related_articles 不超过 10 篇");
  return { slugs, errors };
}

/** 更新记录校验：[{date: YYYY-MM-DD, note: 非空}]，不超过 50 条。 */
export function validateUpdateLog(v: unknown): { entries: UpdateLogEntry[]; errors: string[] } {
  const errors: string[] = [];
  if (v === undefined || v === null) return { entries: [], errors };
  if (!Array.isArray(v)) return { entries: [], errors: ["update_log 须为数组"] };
  const entries: UpdateLogEntry[] = [];
  for (const [i, item] of v.entries()) {
    if (typeof item !== "object" || item === null) {
      errors.push(`update_log[${i}] 须为对象`);
      continue;
    }
    const date = asStr((item as Record<string, unknown>).date);
    const note = asStr((item as Record<string, unknown>).note);
    if (!DATE_RE.test(date) || !Number.isFinite(Date.parse(date))) errors.push(`update_log[${i}].date 须为 YYYY-MM-DD`);
    else if (note.length === 0) errors.push(`update_log[${i}].note 为必填`);
    else if (note.length > 500) errors.push(`update_log[${i}].note 不超过 500 字`);
    else entries.push({ date, note });
  }
  if (entries.length > 50) errors.push("update_log 不超过 50 条");
  return { entries, errors };
}

/** 赞助图片校验：不超过 5 项；brand 须为五家之一；image_url 为 http(s) 或站内路径；caption 按语言本地化。 */
export function validateSponsorImages(v: unknown): { images: SponsorImage[]; errors: string[] } {
  const errors: string[] = [];
  if (v === undefined || v === null) return { images: [], errors };
  if (!Array.isArray(v)) return { images: [], errors: ["sponsor_images 须为数组"] };
  if (v.length > 5) errors.push("sponsor_images 不超过 5 项");
  const images: SponsorImage[] = [];
  for (const [i, item] of v.entries()) {
    if (typeof item !== "object" || item === null) {
      errors.push(`sponsor_images[${i}] 须为对象`);
      continue;
    }
    const o = item as Record<string, unknown>;
    const brand = asStr(o.brand);
    if (!(BRAND_LINK_KEYS as readonly string[]).includes(brand)) {
      errors.push(`sponsor_images[${i}].brand 须为五家品牌之一`);
      continue;
    }
    const imageUrl = asStr(o.image_url);
    if (!imageUrl || (!isHttpUrl(imageUrl) && !imageUrl.startsWith("/"))) {
      errors.push(`sponsor_images[${i}].image_url 须为 http(s) 或站内路径`);
      continue;
    }
    const sourceUrl = asStr(o.source_url);
    if (sourceUrl && !isHttpUrl(sourceUrl)) errors.push(`sponsor_images[${i}].source_url 须为 http(s) URL`);
    const license = asStr(o.license_status) || "pending";
    if (!(SPONSOR_LICENSE_STATUSES as readonly string[]).includes(license)) {
      errors.push(`sponsor_images[${i}].license_status 须为 official/licensed/cc0/pending`);
      continue;
    }
    images.push({
      brand: brand as BrandLinkKey,
      image_url: imageUrl,
      caption: asStr(o.caption),
      source_url: sourceUrl,
      license_status: license as SponsorLicenseStatus,
    });
  }
  return { images, errors };
}

/** 副标题校验：不超过 200 字。 */
export function validateSubtitle(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (typeof v !== "string") return ["subtitle 须为字符串"];
  if (v.trim().length > 200) return ["subtitle 不超过 200 字"];
  return [];
}

export interface SeoFields {
  seo_title?: unknown;
  meta_description?: unknown;
  h1?: unknown;
  keywords?: unknown;
  longtail?: unknown;
  faq?: unknown;
  image?: unknown;
}

/** SEO / FAQ 字段校验：返回错误列表（空 = 通过）。 */
export function validateSeo(f: SeoFields): string[] {
  const errors: string[] = [];
  const seoTitle = typeof f.seo_title === "string" ? f.seo_title.trim() : "";
  const meta = typeof f.meta_description === "string" ? f.meta_description.trim() : "";
  const h1 = typeof f.h1 === "string" ? f.h1.trim() : "";
  if (!seoTitle) errors.push("seo_title 为必填");
  else if (seoTitle.length > 70) errors.push("seo_title 不超过 70 字");
  if (!meta) errors.push("meta_description 为必填");
  else if (meta.length > 160) errors.push("meta_description 不超过 160 字");
  if (!h1) errors.push("h1 为必填");
  const keywords = Array.isArray(f.keywords) ? f.keywords : [];
  if (keywords.length === 0) errors.push("keywords 至少 1 个");
  else if (keywords.length > 10) errors.push("keywords 不超过 10 个");
  const longtail = Array.isArray(f.longtail) ? f.longtail : [];
  if (longtail.length > 10) errors.push("longtail 不超过 10 个");
  errors.push(...validateFaq(f.faq));
  const image = f.image as { src?: unknown; alt?: unknown } | undefined;
  if (image && typeof image === "object") {
    if (typeof image.src === "string" && image.src.trim() && typeof image.alt !== "string") {
      errors.push("图片有地址时 image.alt 为必填");
    }
    if (typeof image.src === "string" && image.src.trim() && typeof image.alt === "string" && !image.alt.trim()) {
      errors.push("图片有地址时 image.alt 为必填");
    }
  }
  return errors;
}

export function validateFaq(faq: unknown): string[] {
  const errors: string[] = [];
  if (faq === undefined || faq === null) return errors;
  if (!Array.isArray(faq)) return ["faq 须为数组"];
  for (const [i, item] of faq.entries()) {
    if (typeof item !== "object" || item === null) {
      errors.push(`faq[${i}] 须为对象`);
      continue;
    }
    const q = (item as { q?: unknown }).q;
    const a = (item as { a?: unknown }).a;
    if (typeof q !== "string" || !q.trim()) errors.push(`faq[${i}].q 为必填`);
    if (typeof a !== "string" || !a.trim()) errors.push(`faq[${i}].a 为必填`);
  }
  return errors;
}

export interface ImportDraft {
  slug: string;
  category: string;
  locale: string;
  seo_title: string;
  meta_description: string;
  keywords: string[];
  longtail: string[];
  search_intent: string;
  h1: string;
  body_markdown: string;
  faq: FaqItem[];
  internal_links: Array<{ text: string; url: string }>;
  external_sources: Array<{ title: string; url: string }>;
  image: { src: string; alt: string };
  author: string;
  /** 专题扩展（migration-038）：编辑署名、品牌链接、相关文章、更新记录。 */
  editor: string;
  brand_links: BrandLinks;
  related_articles: string[];
  update_log: UpdateLogEntry[];
  /** 翻译级扩展：副标题、赞助图片（caption 按语言本地化）。 */
  subtitle: string;
  sponsor_images: SponsorImage[];
  publish_at?: string;
  risk_disclosure: string;
  affiliate_disclosure: string;
  platform_card_slug: string;
  translations?: ImportDraft[];
}

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;

function asStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asStrArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string").map((s) => s.trim()).filter(Boolean);
}

function isHttpUrl(s: string): boolean {
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 解析一篇导入样稿：返回规范化草稿 + 错误列表。
 * 顶层 locale 行 + 可选 translations[]（同 slug 的其他语言行；
 * 翻译行可省略 slug，继承主样稿的 slug）。
 */
export function parseImportDraft(
  raw: unknown,
  inheritedSlug = "",
  allowedCategories: readonly string[] = CMS_CATEGORIES,
): { draft: ImportDraft | null; errors: string[] } {
  const errors: string[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { draft: null, errors: ["样稿须为 JSON 对象"] };
  }
  const b = raw as Record<string, unknown>;
  const slug = asStr(b.slug) || inheritedSlug;
  if (!SLUG_RE.test(slug)) errors.push("slug 须为小写字母、数字或连字符");
  const category = asStr(b.category) || "news";
  if (!allowedCategories.includes(category)) errors.push(`category 须为 ${allowedCategories.join("、")}`);
  const locale = asStr(b.locale);
  if (!locale) errors.push("locale 为必填");
  const seoErrors = validateSeo(b);
  errors.push(...seoErrors);
  // 专题扩展字段（migration-038）：只在提供时校验；文章级字段以顶层行为准，
  // 翻译行里的同名字段忽略（避免歧义）。
  const brandLinks = validateBrandLinks(b.brand_links);
  errors.push(...brandLinks.errors);
  const related = validateRelatedArticles(b.related_articles);
  errors.push(...related.errors);
  const updateLog = validateUpdateLog(b.update_log);
  errors.push(...updateLog.errors);
  const sponsorImages = validateSponsorImages(b.sponsor_images);
  errors.push(...sponsorImages.errors);
  errors.push(...validateSubtitle(b.subtitle));
  const body = asStr(b.body_markdown);
  if (!body) errors.push("body_markdown 为必填");
  const checkLinks = (links: unknown, label: string) => {
    if (links === undefined) return;
    if (!Array.isArray(links)) {
      errors.push(`${label} 须为数组`);
      return;
    }
    for (const [i, l] of links.entries()) {
      if (typeof l !== "object" || l === null) {
        errors.push(`${label}[${i}] 须为对象`);
        continue;
      }
      const url = asStr((l as Record<string, unknown>).url);
      if (url && !isHttpUrl(url) && !url.startsWith("/")) errors.push(`${label}[${i}].url 须为 http(s) 或站内路径`);
    }
  };
  checkLinks(b.internal_links, "internal_links");
  checkLinks(b.external_sources, "external_sources");
  const translations: ImportDraft[] = [];
  if (b.translations !== undefined) {
    if (!Array.isArray(b.translations)) {
      errors.push("translations 须为数组");
    } else {
      for (const [i, t] of b.translations.entries()) {
        const parsed = parseImportDraft(t, slug, allowedCategories);
        if (parsed.draft) {
          translations.push(parsed.draft);
        }
        errors.push(...parsed.errors.map((e) => `translations[${i}]: ${e}`));
      }
    }
  }
  if (errors.length > 0) return { draft: null, errors };
  const image = (b.image ?? {}) as Record<string, unknown>;
  // 顶层 image_alt 键与 image.alt 等价（样稿常把 ALT 写在顶层，旧解析会丢弃）。
  const imageAlt = asStr(image.alt) || asStr(b.image_alt);
  const draft: ImportDraft = {
    slug,
    category,
    locale,
    seo_title: asStr(b.seo_title),
    meta_description: asStr(b.meta_description),
    keywords: asStrArray(b.keywords),
    longtail: asStrArray(b.longtail),
    search_intent: asStr(b.search_intent),
    h1: asStr(b.h1),
    body_markdown: body,
    faq: (Array.isArray(b.faq) ? b.faq : []).map((f) => ({
      q: asStr((f as Record<string, unknown>).q),
      a: asStr((f as Record<string, unknown>).a),
    })),
    internal_links: (Array.isArray(b.internal_links) ? b.internal_links : []).map((l) => ({
      text: asStr((l as Record<string, unknown>).text),
      url: asStr((l as Record<string, unknown>).url),
    })),
    external_sources: (Array.isArray(b.external_sources) ? b.external_sources : []).map((l) => ({
      title: asStr((l as Record<string, unknown>).title),
      url: asStr((l as Record<string, unknown>).url),
    })),
    image: { src: asStr(image.src), alt: imageAlt },
    author: asStr(b.author),
    editor: asStr(b.editor),
    brand_links: brandLinks.links,
    related_articles: related.slugs,
    update_log: updateLog.entries,
    subtitle: asStr(b.subtitle),
    sponsor_images: sponsorImages.images,
    publish_at: asStr(b.publish_at) || undefined,
    risk_disclosure: asStr(b.risk_disclosure),
    affiliate_disclosure: asStr(b.affiliate_disclosure),
    platform_card_slug: asStr(b.platform_card_slug),
    translations: translations.length > 0 ? translations : undefined,
  };
  return { draft, errors: [] };
}

/** 解析导入请求体：接受单篇对象或 { drafts: [...] }。allowedCategories 不传时认旧 CMS_CATEGORIES（既有调用与测试）；管理端导入路由传 DB 频道。 */
export function parseImportBody(raw: unknown, allowedCategories?: readonly string[]): { drafts: ImportDraft[]; errors: string[] } {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : typeof raw === "object" && raw !== null && Array.isArray((raw as Record<string, unknown>).drafts)
      ? ((raw as Record<string, unknown>).drafts as unknown[])
      : typeof raw === "object" && raw !== null
        ? [raw]
        : [];
  if (list.length === 0) return { drafts: [], errors: ["导入内容为空：须为样稿对象或 { drafts: [...] }"] };
  const drafts: ImportDraft[] = [];
  const errors: string[] = [];
  for (const [i, item] of list.entries()) {
    const parsed = parseImportDraft(item, "", allowedCategories ?? CMS_CATEGORIES);
    if (parsed.draft) drafts.push(parsed.draft);
    errors.push(...parsed.errors.map((e) => `drafts[${i}]: ${e}`));
  }
  return { drafts, errors };
}

/* ---------------- Markdown 安全渲染（仅 H1–H3 / 段落 / 列表 / 粗体 / 链接） ---------------- */

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderInline(s: string): string {
  const escaped = escapeHtml(s);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_m, text, href) => {
      const safe = href.startsWith("/") || href.startsWith("https://") || href.startsWith("http://");
      return safe ? `<a href="${href}">${text}</a>` : text;
    });
}

/** body_markdown → 安全 HTML（先转义再组装标签，不直接插原始 HTML）。 */
export function renderMarkdownToHtml(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let list: string[] | null = null;
  const flushList = () => {
    if (list) {
      out.push(`<ul>${list.map((li) => `<li>${renderInline(li)}</li>`).join("")}</ul>`);
      list = null;
    }
  };
  /** 表格行 → 单元格（首尾竖线可有可无，单元格内支持行内格式）。 */
  const tableCells = (line: string): string[] =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((c) => c.trim());
  const isTableRow = (line: string): boolean => /^\|.*\|$/.test(line.trim()) && tableCells(line).length > 1;
  const renderTable = (rows: string[][]): string => {
    if (rows.length === 0) return "";
    const [head, ...rest] = rows;
    const bodyRows = rest.length > 0 && rest[0].every((c) => /^:?-+:?$/.test(c)) ? rest.slice(1) : rest;
    const thead = `<thead><tr>${head.map((c) => `<th>${renderInline(c)}</th>`).join("")}</tr></thead>`;
    const tbody = bodyRows.length
      ? `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`).join("")}</tbody>`
      : "";
    return `<div class="overflow-x-auto rounded-xl border border-white/10"><table class="w-full min-w-[520px] border-collapse text-sm">${thead}${tbody}</table></div>`;
  };
  let table: string[][] | null = null;
  const flushTable = () => {
    if (table) {
      out.push(renderTable(table));
      table = null;
    }
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushTable();
      continue;
    }
    if (isTableRow(line)) {
      flushList();
      table = table ?? [];
      table.push(tableCells(line));
      continue;
    }
    flushTable();
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushList();
      out.push("<hr>");
      continue;
    }
    // 整行图片语法（2026-12-03 十二月大事记时间线图）：只接受站内相对路径
    //（/api/uploads/file/ 等）或 http(s) 外链；其余回退为普通段落，不出 img。
    const img = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img) {
      flushList();
      const src = img[2];
      const safe =
        (src.startsWith("/") && !src.startsWith("//")) ||
        src.startsWith("https://") ||
        src.startsWith("http://");
      if (safe) {
        out.push(
          `<img src="${escapeHtml(src)}" alt="${escapeHtml(img[1])}" class="my-6 w-full rounded-2xl" loading="lazy" />`,
        );
      } else {
        out.push(`<p>${renderInline(line)}</p>`);
      }
      continue;
    }
    const h3 = line.match(/^###\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const h1 = line.match(/^#\s+(.+)$/);
    const li = line.match(/^[-*]\s+(.+)$/);
    if (h3) {
      flushList();
      out.push(`<h3>${renderInline(h3[1])}</h3>`);
    } else if (h2) {
      flushList();
      out.push(`<h2>${renderInline(h2[1])}</h2>`);
    } else if (h1) {
      flushList();
      out.push(`<h1>${renderInline(h1[1])}</h1>`);
    } else if (li) {
      list = list ?? [];
      list.push(li[1]);
    } else {
      flushList();
      out.push(`<p>${renderInline(line)}</p>`);
    }
  }
  flushList();
  flushTable();
  return out.join("\n");
}

/**
 * 文章披露文案按分类取词典 key（2026-12-04 articles-fix）。
 * 披露正文走词典，不加分语言列；库内 risk_disclosure /
 * affiliate_disclosure 只决定该段是否展示（非空才展示），正文一律取
 * 词典对应分类文本。分桶依据生产 D1 2026-12-04 实测模板：
 * - casino → disclosureGambling（18+ 博彩，19 篇同模板）；
 * - exchange / dex → disclosureTrading（本金损失 + 杠杆风险；库内费率
 *   尾巴按平台而异，词典版用通用“官网实时费率表”）；
 * - web3 → disclosureAdult（现行唯一 web3 文章为成人专题，18+ 成人内容；
 *   今后若有非成人 web3 文章，需重审此映射）；
 * - 其余（news / community / security / tutorial 等）→ disclosureInfo
 *   （资讯梳理、非投资建议）。
 * 旧分类值（cms_categories 表迁移前的 cex-review / dex-review /
 * casino-review / exchange-review，本地 D1 仍在用）同口径映射，
 * 保证本地 preview 与生产一致。
 * 未知分类回退 disclosureInfo，不漏披露。
 */
export type ArticleDisclosureKey =
  | "disclosureGambling"
  | "disclosureTrading"
  | "disclosureAdult"
  | "disclosureInfo";

export function resolveArticleDisclosureKey(category: string): ArticleDisclosureKey {
  if (category === "casino" || category === "casino-review") return "disclosureGambling";
  if (
    category === "exchange" ||
    category === "dex" ||
    category === "cex-review" ||
    category === "dex-review" ||
    category === "exchange-review"
  )
    return "disclosureTrading";
  if (category === "web3") return "disclosureAdult";
  return "disclosureInfo";
}

/**
 * 文章首图 alt 回退（2026-12-04 articles-fix）：
 * cms_articles.image_alt 为单值中文；非中文页优先用当语言翻译标题作 alt，
 * 中文页（zh-CN / zh-TW）仍优先用库内 image_alt。
 */
export function resolveArticleImageAlt(
  imageAlt: string | null | undefined,
  h1: string | null | undefined,
  slug: string,
  locale: string,
): string {
  if (locale === "zh-CN" || locale === "zh-TW") {
    return imageAlt || h1 || slug;
  }
  return h1 || slug;
}
