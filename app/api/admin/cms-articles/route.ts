/**
 * 文章 CMS — 后台文章列表 / 新建（内容运营第一阶段，2026-11-28；2026-11-28 合并后为唯一文章管理 API，
 * 旧 /api/admin/articles/* 已下线，见 docs/ARTICLE_MERGE_PLAN.md §4）。
 * 写操作一律 guard("articles") + audit（复用 app/api/admin/_lib.ts）。
 */
import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr,
  isSlug, isUniqueViolation, newId, nowIso, audit,
} from "../_lib";
import { validateBrandLinks, validateRelatedArticles, validateUpdateLog } from "@/lib/cms-articles";
import { getArticleCategorySlugsForValidation } from "@/lib/cms-categories";
import {
  ARTICLE_SELECT_FULL, ARTICLE_SELECT_LEGACY, isMissingColumnError,
} from "./_fields";
import { normalizeArticleRow } from "@/lib/cms-store";

export const dynamic = "force-dynamic";

const SELECT = ARTICLE_SELECT_FULL;
/** migration-038 未应用的库：旧列清单（回退时 normalize 补默认值）。 */
const SELECT_LEGACY = ARTICLE_SELECT_LEGACY;

/** GET /api/admin/cms-articles — 列表：?q、?category、?status、?locale（有该语言翻译行）、?author、?deleted、分页。 */
export async function GET(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const category = asStr(sp.get("category"));
  const status = asStr(sp.get("status"));
  const locale = asStr(sp.get("locale"));
  const author = asStr(sp.get("author"));
  const deleted = asStr(sp.get("deleted"));
  const conds: string[] = [deleted === "1" ? "a.deleted_at IS NOT NULL" : "a.deleted_at IS NULL"];
  const args: unknown[] = [];
  if (category) { conds.push("a.category = ?"); args.push(category); }
  if (status) { conds.push("a.status = ?"); args.push(status); }
  if (author) { conds.push("a.author LIKE ?"); args.push(`%${author}%`); }
  if (q) {
    // 标题存在翻译行里（h1 / seo_title），须 JOIN 翻译行查；slug 与作者仍在主表查。
    conds.push("(a.slug LIKE ? OR a.author LIKE ? OR EXISTS (SELECT 1 FROM cms_article_translations t WHERE t.article_id = a.id AND (t.h1 LIKE ? OR t.seo_title LIKE ?)))");
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (locale) {
    conds.push("EXISTS (SELECT 1 FROM cms_article_translations t WHERE t.article_id = a.id AND t.locale = ?)");
    args.push(locale);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM cms_articles a ${where}`).bind(...args).first<{ n: number }>();
  // migration-038 新列缺失时回退旧列查询（normalize 补默认值）。
  let rows: Array<Record<string, unknown>> = [];
  for (const sel of [SELECT, SELECT_LEGACY]) {
    try {
      const r = await g.db
        .prepare(`SELECT a.${sel.replace(/, /g, ", a.")} FROM cms_articles a ${where} ORDER BY a.updated_at DESC LIMIT ? OFFSET ?`)
        .bind(...args, limit, offset)
        .all<Record<string, unknown>>();
      rows = r.results.map(normalizeArticleRow);
      break;
    } catch (e) {
      if (sel === SELECT_LEGACY || !isMissingColumnError(e)) throw e;
    }
  }
  return ok(pageResult(rows, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/cms-articles — 新建草稿（状态恒为 draft；可随带首个语言翻译行）。 */
export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  const category = asStr(body.category) || "news";
  // 分类允许值读 DB 频道（含未公开的 legal/announcements，后台可写），
  // 旧库/无库时回退旧 CMS_CATEGORIES。
  const { db, user } = g;
  const allowedCategories = await getArticleCategorySlugsForValidation(db);
  if (!allowedCategories.includes(category)) {
    return fail("VALIDATION", `category 须为 ${allowedCategories.join("、")}`, 400);
  }
  const dup = await db.prepare("SELECT id FROM cms_articles WHERE slug = ?").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  // 专题扩展字段（migration-038）：校验后入库；缺列的旧库仅当新字段全部为空时回退旧写法。
  const brandLinks = validateBrandLinks(body.brand_links);
  const related = validateRelatedArticles(body.related_articles);
  const updateLog = validateUpdateLog(body.update_log);
  const newFieldErrors = [...brandLinks.errors, ...related.errors, ...updateLog.errors];
  if (newFieldErrors.length > 0) return fail("VALIDATION", newFieldErrors.join("；"), 400);
  const editor = asStr(body.editor);
  const hasNewFields =
    editor !== "" || Object.keys(brandLinks.links).length > 0 || related.slugs.length > 0 || updateLog.entries.length > 0;
  const id = newId("cmsart");
  const now = nowIso();
  try {
    await db
      .prepare(
        `INSERT INTO cms_articles (id, slug, category, status, author, editor, brand_links_json,
           related_articles_json, update_log_json, featured_image, image_alt,
           affiliate_disclosure, risk_disclosure, platform_card_slug, scheduled_at, expires_at,
           created_by, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id, slug, category, asStr(body.author), editor, JSON.stringify(brandLinks.links),
        JSON.stringify(related.slugs), JSON.stringify(updateLog.entries),
        asStr(body.featured_image), asStr(body.image_alt),
        asStr(body.affiliate_disclosure), asStr(body.risk_disclosure), asStr(body.platform_card_slug),
        asStr(body.scheduled_at) || null, asStr(body.expires_at) || null, user.id, user.id, now, now,
      )
      .run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
    if (isMissingColumnError(e) && !hasNewFields) {
      // 旧库回退：不带新列插入（新字段全为空，不丢数据）。
      await db
        .prepare(
          `INSERT INTO cms_articles (id, slug, category, status, author, featured_image, image_alt,
             affiliate_disclosure, risk_disclosure, platform_card_slug, scheduled_at, expires_at,
             created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, slug, category, asStr(body.author), asStr(body.featured_image), asStr(body.image_alt),
          asStr(body.affiliate_disclosure), asStr(body.risk_disclosure), asStr(body.platform_card_slug),
          asStr(body.scheduled_at) || null, asStr(body.expires_at) || null, user.id, user.id, now, now,
        )
        .run();
    } else if (isMissingColumnError(e)) {
      return fail("VALIDATION", "数据库未应用 migration-038，无法保存专题扩展字段（editor/brand_links/related_articles/update_log）", 400);
    } else {
      throw e;
    }
  }
  await audit(db, user, "cms_article.create", "cms_articles", id, null, { slug, category }, req);
  return ok({ id, slug, category, status: "draft", created_at: now, updated_at: now }, 201);
}
