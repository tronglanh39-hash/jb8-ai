/**
 * 文章 CMS — 样稿导入（结构化 JSON）。
 * POST { drafts: [...] } 或单篇样稿对象：逐篇校验（lib/cms-articles.ts
 * parseImportBody），合法的建草稿 + 翻译行；slug 重复的单篇失败不影响其余。
 * 导入的文章状态恒为 draft，须走审核流程才能发布。
 */
import { guard, ok, fail, parseBody, newId, nowIso, audit } from "../../_lib";
import { parseImportBody, type ImportDraft } from "@/lib/cms-articles";
import { getArticleCategorySlugsForValidation } from "@/lib/cms-categories";
import { isMissingColumnError } from "../_fields";

export const dynamic = "force-dynamic";

async function insertDraft(
  db: {
    prepare: (q: string) => { bind: (...a: unknown[]) => { run: () => Promise<unknown>; first: <T>() => Promise<T | null> } };
  },
  user: { id: string; email: string },
  draft: ImportDraft,
): Promise<{ id: string }> {
  const id = newId("cmsart");
  const now = nowIso();
  const hasNewArticleFields =
    draft.editor !== "" || Object.keys(draft.brand_links ?? {}).length > 0 ||
    (draft.related_articles ?? []).length > 0 || (draft.update_log ?? []).length > 0;
  try {
    await db
      .prepare(
        `INSERT INTO cms_articles (id, slug, category, status, author, editor, brand_links_json,
           related_articles_json, update_log_json, featured_image, image_alt,
           affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, created_by, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id, draft.slug, draft.category, draft.author, draft.editor,
        JSON.stringify(draft.brand_links ?? {}), JSON.stringify(draft.related_articles ?? []),
        JSON.stringify(draft.update_log ?? []),
        draft.image.src, draft.image.alt,
        draft.affiliate_disclosure, draft.risk_disclosure, draft.platform_card_slug,
        draft.publish_at || null, user.id, user.id, now, now,
      )
      .run();
  } catch (e) {
    if (isMissingColumnError(e) && !hasNewArticleFields) {
      // 旧库回退：不带新列插入（新字段全为空，不丢数据）。
      await db
        .prepare(
          `INSERT INTO cms_articles (id, slug, category, status, author, featured_image, image_alt,
             affiliate_disclosure, risk_disclosure, platform_card_slug, publish_at, created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, draft.slug, draft.category, draft.author, draft.image.src, draft.image.alt,
          draft.affiliate_disclosure, draft.risk_disclosure, draft.platform_card_slug,
          draft.publish_at || null, user.id, user.id, now, now,
        )
        .run();
    } else if (isMissingColumnError(e)) {
      throw new Error("数据库未应用 migration-038，无法导入专题扩展字段（editor/brand_links/related_articles/update_log）");
    } else {
      throw e;
    }
  }
  const locales = [draft, ...(draft.translations ?? [])];
  for (const t of locales) {
    const hasNewTrFields = (t.subtitle ?? "") !== "" || (t.sponsor_images ?? []).length > 0;
    try {
      await db
        .prepare(
          `INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, subtitle,
             sponsor_images_json, body_markdown,
             faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent,
             status, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        )
        .bind(
          id, t.locale, t.seo_title, t.meta_description, t.h1, t.subtitle ?? "",
          JSON.stringify(t.sponsor_images ?? []), t.body_markdown,
          JSON.stringify(t.faq), JSON.stringify(t.keywords), JSON.stringify(t.longtail),
          JSON.stringify(t.internal_links), JSON.stringify(t.external_sources), t.search_intent, now,
        )
        .run();
    } catch (e) {
      if (isMissingColumnError(e) && !hasNewTrFields) {
        // 旧库回退：不带新列插入（新字段全为空，不丢数据）。
        await db
          .prepare(
            `INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown,
               faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent,
               status, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
          )
          .bind(
            id, t.locale, t.seo_title, t.meta_description, t.h1, t.body_markdown,
            JSON.stringify(t.faq), JSON.stringify(t.keywords), JSON.stringify(t.longtail),
            JSON.stringify(t.internal_links), JSON.stringify(t.external_sources), t.search_intent, now,
          )
          .run();
      } else if (isMissingColumnError(e)) {
        throw new Error("数据库未应用 migration-038，无法导入副标题/赞助图片");
      } else {
        throw e;
      }
    }
  }
  return { id };
}

export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const { db, user } = g;
  // 导入样稿的分类允许值读 DB 频道，旧库/无库时回退旧 CMS_CATEGORIES。
  const allowedCategories = await getArticleCategorySlugsForValidation(db);
  const { drafts, errors } = parseImportBody(body, allowedCategories);
  if (drafts.length === 0) return fail("VALIDATION", errors.join("；") || "导入内容为空", 400);
  const created: Array<{ id: string; slug: string; locales: string[] }> = [];
  const failed: Array<{ slug: string; error: string }> = [];
  for (const draft of drafts) {
    const dup = await db.prepare("SELECT id FROM cms_articles WHERE slug = ?").bind(draft.slug).first();
    if (dup) {
      failed.push({ slug: draft.slug, error: "slug 已存在" });
      continue;
    }
    try {
      const { id } = await insertDraft(db, user, draft);
      await audit(db, user, "cms_article.import", "cms_articles", id, null, { slug: draft.slug, category: draft.category }, req);
      created.push({ id, slug: draft.slug, locales: [draft.locale, ...(draft.translations ?? []).map((t) => t.locale)] });
    } catch (e) {
      failed.push({ slug: draft.slug, error: e instanceof Error ? e.message : "导入失败" });
    }
  }
  return ok({ created, failed, validation_errors: errors, succeeded: created.length, failed_count: failed.length }, 201);
}
