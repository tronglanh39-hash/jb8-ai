/**
 * JB8.ai — 通用文章分支 JSON-LD（2026-11-30，Top-5 代码缺口 B2）。
 *
 * 与 lib/top5-casinos.ts 的 top5JsonLd 不同：本函数不写死任何 slug、
 * 标题、封面或品牌，所有字段全部取传入参数，适用于走通用文章分支的
 * 任意 CMS 文章（三篇新 Top-5 文章及以后）。产出两节点：
 * Article（headline / description / 日期 / 作者 / 封面 / mainEntityOfPage）
 * 与 BreadcrumbList（首页 → 文章列表 → 本文）。
 */
export interface ArticleJsonLdInput {
  siteUrl: string;
  locale: string;
  slug: string;
  seo: { title: string; description: string };
  publishDate: string;
  modifiedDate: string;
  /** 作者名；为空或未传时 Article 不带 author 字段（作者资料块已下线，空作者不回退默认值）。 */
  author?: string;
  /** 封面绝对 URL（已含站根）；为空时 Article 不带 image 字段。 */
  imageUrl?: string;
}

export function articleJsonLd({
  siteUrl,
  locale,
  slug,
  seo,
  publishDate,
  modifiedDate,
  author,
  imageUrl,
}: ArticleJsonLdInput): Record<string, unknown>[] {
  const url = `${siteUrl}/${locale}/articles/${slug}`;
  const article: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: seo.title,
    description: seo.description,
    ...(author ? { author: { "@type": "Organization", name: author, url: siteUrl } } : {}),
    publisher: { "@type": "Organization", name: "JB8.ai", url: siteUrl },
    datePublished: publishDate,
    dateModified: modifiedDate,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: locale,
  };
  if (imageUrl) article.image = [imageUrl];
  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "JB8.ai", item: `${siteUrl}/${locale}` },
      { "@type": "ListItem", position: 2, name: "Articles", item: `${siteUrl}/${locale}/articles` },
      { "@type": "ListItem", position: 3, name: seo.title, item: url },
    ],
  };
  return [article, breadcrumb];
}
