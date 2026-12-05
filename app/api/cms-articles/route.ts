/**
 * 文章 CMS — 公开已发布文章列表（前台 /[locale]/articles 用）。
 * 只读已发布文章；表不存在（旧库）时返回空列表，不抛错。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPublishedCmsArticles, faqOf, keywordsOf, brandLinksOf } from "@/lib/cms-store";
import { getPublicArticleCategorySlugs } from "@/lib/cms-categories";

export const dynamic = "force-dynamic";

/** GET /api/cms-articles?locale=&category=&page=&limit= */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const locale = sp.get("locale") ?? "zh-CN";
  const category = sp.get("category") ?? "";
  const db = getDb();
  // legal 不进前台（法律页由 /legal/<slug> 承载），按非法分类拒绝；
  // 允许值读 DB 公开频道，旧库/无库时回退旧 CMS_PUBLIC_CATEGORIES。
  if (category) {
    const allowed = await getPublicArticleCategorySlugs(db);
    if (!allowed.includes(category)) {
      return NextResponse.json({ ok: false, error: { code: "VALIDATION", message: "category 非法" } }, { status: 400 });
    }
  }
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  if (!db) return NextResponse.json({ ok: true, data: { items: [], total: 0, page, limit, pages: 1 } });
  const { items, total } = await getPublishedCmsArticles(db, locale, {
    category: category || undefined,
    limit,
    offset: (page - 1) * limit,
  });
  return NextResponse.json({
    ok: true,
    data: {
      items: items.map(({ article, translation, fallbackLocale }) => ({
        slug: article.slug,
        category: article.category,
        author: article.author,
        editor: article.editor,
        brand_links: brandLinksOf(article),
        featured_image: article.featured_image,
        image_alt: article.image_alt,
        publish_at: article.publish_at,
        view_count: article.view_count,
        platform_card_slug: article.platform_card_slug,
        seo_title: translation?.seo_title ?? "",
        h1: translation?.h1 ?? "",
        summary: translation ? translation.meta_description : "",
        keywords: keywordsOf(translation),
        faq_count: faqOf(translation).length,
        fallback_locale: fallbackLocale,
      })),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
