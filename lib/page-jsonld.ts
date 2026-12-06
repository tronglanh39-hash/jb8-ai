/**
 * JB8.ai — 核心页 / 详情页通用 JSON-LD（2026-12-01，SEO 健康度走查 P2）。
 *
 * 走查发现：除文章页外全站核心页零结构化数据（首页/分类页/浏览器页/
 * 趣社区页 + 51 详情页 × 10 语言）。本文件只产数据（Record），不含 JSX；
 * 各页按文章页既有口径渲染 <script type="application/ld+json">。
 * 所有字段全部取传入参数，绝不编造：评分只用页上已展示的有效评分
 * （rating 为 null 或评价数为 0 时不输出 aggregateRating）。
 */

export interface PageJsonLdInput {
  siteUrl: string;
  locale: string;
  /** 不带语言前缀的路径（首页 ""，其余如 "/apps"、"/platform/bc-game"）。 */
  path: string;
  name: string;
  description: string;
}

/** 首页 WebSite。 */
export function websiteJsonLd({ siteUrl, locale, name, description }: PageJsonLdInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name,
    description,
    url: `${siteUrl}/${locale}`,
    inLanguage: locale,
    publisher: { "@type": "Organization", name: "JB8.ai", url: siteUrl },
  };
}

export interface CollectionJsonLdInput extends PageJsonLdInput {
  /** 面包屑中间节点（{ name, path }），如 Web3 App（/apps）。可为空。 */
  parents?: { name: string; path: string }[];
}

/** 列表型页（/apps、/apps/[category]、/evaluation）：CollectionPage + 面包屑。 */
export function collectionJsonLd({
  siteUrl,
  locale,
  path,
  name,
  description,
  parents = [],
}: CollectionJsonLdInput): Record<string, unknown>[] {
  const url = `${siteUrl}/${locale}${path}`;
  const page: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url,
    inLanguage: locale,
    isPartOf: { "@type": "WebSite", name: "JB8.ai", url: `${siteUrl}/${locale}` },
  };
  const crumbs = [
    { name: "JB8.ai", item: `${siteUrl}/${locale}` },
    ...parents.map((p) => ({ name: p.name, item: `${siteUrl}/${locale}${p.path}` })),
    { name, item: url },
  ];
  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.item,
    })),
  };
  return [page, breadcrumb];
}

/** 工具型页（/explorer）：WebPage + 面包屑。 */
export function webPageJsonLd({
  siteUrl,
  locale,
  path,
  name,
  description,
}: PageJsonLdInput): Record<string, unknown>[] {
  const url = `${siteUrl}/${locale}${path}`;
  const page: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name,
    description,
    url,
    inLanguage: locale,
    isPartOf: { "@type": "WebSite", name: "JB8.ai", url: `${siteUrl}/${locale}` },
  };
  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "JB8.ai", item: `${siteUrl}/${locale}` },
      { "@type": "ListItem", position: 2, name, item: url },
    ],
  };
  return [page, breadcrumb];
}

export interface ProductJsonLdInput extends PageJsonLdInput {
  /** 页上已展示的有效评分（与前台显示值一致）；null = 评价不足，不输出 aggregateRating。 */
  rating: number | null;
  /** 有效评价数；0 = 不输出 aggregateRating。 */
  reviewCount: number;
  /** 面包屑中间节点（分类页），如 Web3 App（/apps）→ Crypto CEX（/apps/cex）。 */
  parents?: { name: string; path: string }[];
}

/**
 * 平台详情页：Product + 面包屑；有有效评分时加 AggregateRating
 *（ratingValue 与页上显示值一致，保留一位小数；bestRating 5）。
 */
export function productJsonLd({
  siteUrl,
  locale,
  path,
  name,
  description,
  rating,
  reviewCount,
  parents = [],
}: ProductJsonLdInput): Record<string, unknown>[] {
  const url = `${siteUrl}/${locale}${path}`;
  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    url,
    brand: { "@type": "Brand", name },
  };
  if (rating !== null && reviewCount > 0) {
    product.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(rating.toFixed(1)),
      reviewCount,
      bestRating: 5,
    };
  }
  const crumbs = [
    { name: "JB8.ai", item: `${siteUrl}/${locale}` },
    ...parents.map((p) => ({ name: p.name, item: `${siteUrl}/${locale}${p.path}` })),
    { name, item: url },
  ];
  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.item,
    })),
  };
  return [product, breadcrumb];
}

/**
 * 平台详情页 FAQ（2026-12-06，visual-admin-seo 集成）：
 * FAQPage 只在 FAQ 非空时输出；数据源为 platform_faqs 真实数据（与页上渲染的
 * FAQ 一致），最多 10 条。不要与 lib/top5-casinos.ts 的 FAQPage 口径混淆——
 * 此处只用于平台详情页。
 */
export function platformFaqJsonLd(
  faqs: Array<{ question: string; answer: string }>,
): Record<string, unknown> | null {
  const items = faqs
    .filter((f) => f.question.trim() && f.answer.trim())
    .slice(0, 10);
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}
