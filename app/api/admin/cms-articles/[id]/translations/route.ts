/**
 * 文章 CMS — 翻译版本管理（每语言独立行 + 独立审核状态）。
 * GET 全部语言翻译行；PUT upsert 一个语言。
 * 草稿可暂存（不校验 SEO）；提交 reviewed/published 时须通过 SEO/FAQ 校验。
 */
import { guard, ok, fail, parseBody, asStr, nowIso, audit } from "../../../_lib";
import { LOCALES } from "@/lib/i18n";
import { validateSeo, validateSponsorImages, validateSubtitle } from "@/lib/cms-articles";
import { articleCompleteness } from "@/lib/completeness";
import { isMissingColumnError, selectTranslation, selectTranslations } from "../../_fields";

export const dynamic = "force-dynamic";

/** GET /api/admin/cms-articles/[id]/translations */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const article = await g.db.prepare("SELECT id, slug, status FROM cms_articles WHERE id = ?").bind(id).first();
  if (!article) return fail("NOT_FOUND", "文章不存在", 404);
  const items = await selectTranslations(g.db, id);
  return ok({ article, items, locales: LOCALES, completeness: await articleCompleteness(g.db, id) });
}

/** PUT — upsert 一个语言版本。 */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const article = await db.prepare("SELECT id, slug FROM cms_articles WHERE id = ?").bind(id).first();
  if (!article) return fail("NOT_FOUND", "文章不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const locale = asStr(body.locale);
  if (!(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  }
  const status = asStr(body.status) || "draft";
  if (!["draft", "reviewed", "published"].includes(status)) {
    return fail("VALIDATION", "status 须为 draft/reviewed/published", 400);
  }
  const before = await selectTranslation(db, id, locale);
  const merged = {
    seo_title: body.seo_title === undefined ? String(before?.seo_title ?? "") : asStr(body.seo_title),
    meta_description: body.meta_description === undefined ? String(before?.meta_description ?? "") : asStr(body.meta_description),
    h1: body.h1 === undefined ? String(before?.h1 ?? "") : asStr(body.h1),
    // 专题扩展（migration-038）：副标题、赞助图片（caption 按语言本地化）。
    subtitle: body.subtitle === undefined ? String(before?.subtitle ?? "") : asStr(body.subtitle),
    sponsor_images: body.sponsor_images === undefined ? parseJson(before?.sponsor_images_json) : body.sponsor_images,
    body_markdown: body.body_markdown === undefined ? String(before?.body_markdown ?? "") : asStr(body.body_markdown),
    faq: body.faq === undefined ? parseJson(before?.faq_json) : body.faq,
    keywords: body.keywords === undefined ? parseJson(before?.keywords_json) : body.keywords,
    longtail: body.longtail === undefined ? parseJson(before?.longtail_json) : body.longtail,
    internal_links: body.internal_links === undefined ? parseJson(before?.internal_links_json) : body.internal_links,
    external_sources: body.external_sources === undefined ? parseJson(before?.external_sources_json) : body.external_sources,
    search_intent: body.search_intent === undefined ? String(before?.search_intent ?? "") : asStr(body.search_intent),
  };
  const subtitleErrors = validateSubtitle(merged.subtitle);
  const sponsorImages = validateSponsorImages(merged.sponsor_images);
  const extErrors = [...subtitleErrors, ...sponsorImages.errors];
  if (extErrors.length > 0) return fail("VALIDATION", extErrors.join("；"), 400);
  const hasNewFields = merged.subtitle !== "" || sponsorImages.images.length > 0;
  if (status !== "draft") {
    const errors = validateSeo({ ...merged, image: body.image });
    if (errors.length > 0) return fail("VALIDATION", errors.join("；"), 400);
    if (!merged.body_markdown) return fail("VALIDATION", "body_markdown 为必填", 400);
  }
  const now = nowIso();
  const upsert = async (withNewCols: boolean) => {
    const cols = withNewCols
      ? "subtitle, sponsor_images_json, "
      : "";
    const placeholders = withNewCols ? "?, ?, " : "";
    const updates = withNewCols
      ? "subtitle = excluded.subtitle, sponsor_images_json = excluded.sponsor_images_json, "
      : "";
    const values: unknown[] = withNewCols
      ? [merged.subtitle, JSON.stringify(sponsorImages.images)]
      : [];
    await db
      .prepare(
        `INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, ${cols}body_markdown,
           faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent,
           status, reviewed_by, reviewed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ${placeholders}?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(article_id, locale) DO UPDATE SET
           seo_title = excluded.seo_title, meta_description = excluded.meta_description, h1 = excluded.h1,
           ${updates}body_markdown = excluded.body_markdown, faq_json = excluded.faq_json, keywords_json = excluded.keywords_json,
           longtail_json = excluded.longtail_json, internal_links_json = excluded.internal_links_json,
           external_sources_json = excluded.external_sources_json, search_intent = excluded.search_intent,
           status = excluded.status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at,
           updated_at = excluded.updated_at`,
      )
      .bind(
        id, locale, merged.seo_title, merged.meta_description, merged.h1, ...values, merged.body_markdown,
        JSON.stringify(merged.faq ?? []), JSON.stringify(merged.keywords ?? []), JSON.stringify(merged.longtail ?? []),
        JSON.stringify(merged.internal_links ?? []), JSON.stringify(merged.external_sources ?? []),
        merged.search_intent, status, status === "published" ? user.email : null, status === "published" ? now : null, now,
      )
      .run();
  };
  try {
    await upsert(true);
  } catch (e) {
    if (isMissingColumnError(e) && !hasNewFields) {
      // 旧库回退：不带新列 upsert（新字段全为空，不丢数据）。
      await upsert(false);
    } else if (isMissingColumnError(e)) {
      return fail("VALIDATION", "数据库未应用 migration-038，无法保存副标题/赞助图片", 400);
    } else {
      throw e;
    }
  }
  const after = await selectTranslation(db, id, locale);
  await audit(db, user, "cms_article.translation.upsert", "cms_article_translations", `${id}:${locale}`, before, after, req);
  return ok({ item: after, completeness: await articleCompleteness(db, id) });
}

function parseJson(v: unknown): unknown {
  if (typeof v !== "string") return [];
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return [];
  }
}
