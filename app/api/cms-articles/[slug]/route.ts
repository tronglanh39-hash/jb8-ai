/**
 * 文章 CMS — 公开已发布文章详情（?locale=）。
 * 翻译缺失时回退 en（2026-11-30 俄语轮：非中文语言回退链 [locale, "en"]，
 * 不经过 zh-CN；fallback_locale 标明）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import {
  getPublishedCmsArticleBySlug, faqOf, linksOf, keywordsOf,
  brandLinksOf, relatedArticlesOf, updateLogOf, sponsorImagesOf,
} from "@/lib/cms-store";

export const dynamic = "force-dynamic";

/** GET /api/cms-articles/[slug]?locale= */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const locale = sp.get("locale") ?? "zh-CN";
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const found = await getPublishedCmsArticleBySlug(db, slug, locale);
  if (!found) return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "文章不存在或未发布" } }, { status: 404 });
  const { article, translation, fallbackLocale } = found;
  return NextResponse.json({
    ok: true,
    data: {
      slug: article.slug,
      category: article.category,
      author: article.author,
      editor: article.editor,
      brand_links: brandLinksOf(article),
      related_articles: relatedArticlesOf(article),
      update_log: updateLogOf(article),
      featured_image: article.featured_image,
      image_alt: article.image_alt,
      affiliate_disclosure: article.affiliate_disclosure,
      risk_disclosure: article.risk_disclosure,
      platform_card_slug: article.platform_card_slug,
      publish_at: article.publish_at,
      view_count: article.view_count,
      click_count: article.click_count,
      seo_title: translation?.seo_title ?? "",
      meta_description: translation?.meta_description ?? "",
      h1: translation?.h1 ?? "",
      subtitle: translation?.subtitle ?? "",
      sponsor_images: sponsorImagesOf(translation),
      body_markdown: translation?.body_markdown ?? "",
      faq: faqOf(translation),
      keywords: keywordsOf(translation),
      internal_links: linksOf(translation, "internal_links_json"),
      external_sources: linksOf(translation, "external_sources_json"),
      search_intent: translation?.search_intent ?? "",
      fallback_locale: fallbackLocale,
    },
  });
}
