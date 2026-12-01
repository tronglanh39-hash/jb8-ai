/**
 * 文章 CMS — 后台文章详情 / 编辑（状态机流转入口）。
 * 状态变更须符合 lib/cms-articles.ts canTransition；发布须已有已发布翻译行。
 */
import {
  guard, ok, fail, parseBody, asStr, isSlug, isUniqueViolation, nowIso, audit, revalidateHome,
} from "../../_lib";
import {
  canTransition, isCmsStatus, CMS_CATEGORIES, type CmsStatus,
  validateBrandLinks, validateRelatedArticles, validateUpdateLog,
} from "@/lib/cms-articles";
import type { D1Like } from "@/lib/d1";
import { checkPublishGate } from "@/lib/seo/originality";
import {
  isMissingColumnError, selectArticleById, selectTranslations,
} from "../_fields";

export const dynamic = "force-dynamic";

async function hasPublishedTranslation(db: D1Like, id: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT article_id FROM cms_article_translations WHERE article_id = ? AND status = 'published' LIMIT 1")
    .bind(id)
    .first<{ article_id: string }>();
  return !!row;
}

/** GET /api/admin/cms-articles/[id] — 详情（含各语言翻译行与最近审核记录）。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await selectArticleById(g.db, id);
  if (!row) return fail("NOT_FOUND", "文章不存在", 404);
  const translations = await selectTranslations(g.db, id);
  const { results: reviews } = await g.db
    .prepare("SELECT id, reviewer, verdict, comment, created_at FROM cms_article_reviews WHERE article_id = ? ORDER BY created_at DESC LIMIT 10")
    .bind(id)
    .all<Record<string, unknown>>();
  return ok({ ...row, translations, reviews });
}

/** PATCH — 编辑字段与状态流转。status 变更走状态机；发布须有已发布翻译行。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await selectArticleById(db, id);
  if (!before) return fail("NOT_FOUND", "文章不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的文章请先恢复再编辑", 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM cms_articles WHERE slug = ? AND id != ?").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.category !== undefined) {
    if (!(CMS_CATEGORIES as readonly string[]).includes(asStr(body.category))) {
      return fail("VALIDATION", `category 须为 ${CMS_CATEGORIES.join("、")}`, 400);
    }
    patch.category = asStr(body.category);
  }
  for (const f of ["author", "editor", "featured_image", "image_alt", "affiliate_disclosure", "risk_disclosure", "platform_card_slug"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  // 专题扩展字段（migration-038）：品牌链接可编辑且可更新（用户后续换推广链接走同一入口）。
  if (body.brand_links !== undefined) {
    const v = validateBrandLinks(body.brand_links);
    if (v.errors.length > 0) return fail("VALIDATION", v.errors.join("；"), 400);
    patch.brand_links_json = JSON.stringify(v.links);
  }
  if (body.related_articles !== undefined) {
    const v = validateRelatedArticles(body.related_articles);
    if (v.errors.length > 0) return fail("VALIDATION", v.errors.join("；"), 400);
    patch.related_articles_json = JSON.stringify(v.slugs);
  }
  if (body.update_log !== undefined) {
    const v = validateUpdateLog(body.update_log);
    if (v.errors.length > 0) return fail("VALIDATION", v.errors.join("；"), 400);
    patch.update_log_json = JSON.stringify(v.entries);
  }
  for (const f of ["scheduled_at", "expires_at", "last_verified_at"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]) || null;
  }
  if (body.status !== undefined) {
    const next = asStr(body.status);
    if (!isCmsStatus(next)) return fail("VALIDATION", "status 非法", 400);
    const current = String(before.status) as CmsStatus;
    if (next !== current && !canTransition(current, next)) {
      return fail("VALIDATION", `状态不允许从 ${current} 流转到 ${next}`, 400);
    }
    if (next === "scheduled") {
      const scheduledAt = String(patch.scheduled_at ?? before.scheduled_at ?? "");
      if (!scheduledAt || !Number.isFinite(Date.parse(scheduledAt))) {
        return fail("VALIDATION", "排期发布须填写有效的 scheduled_at", 400);
      }
    }
    if (next === "published" && !(await hasPublishedTranslation(db, id))) {
      return fail("VALIDATION", "发布前须至少有一个语言版本已发布（先在翻译页发布译文）", 400);
    }
    // 原创检测关（SEO Lane D）：逐条已发布翻译行过 gate；任一不通过则
    // 文章退回 draft 并拒绝发布（重新提交时重新检测，不得沿用旧结果）。
    if (next === "published") {
      const { results: publishedLocales } = await db
        .prepare("SELECT locale FROM cms_article_translations WHERE article_id = ? AND status = 'published'")
        .bind(id)
        .all<{ locale: string }>();
      for (const tr of publishedLocales) {
        const gate = await checkPublishGate(db, id, tr.locale);
        if (!gate.allowed) {
          const now = nowIso();
          await db
            .prepare("UPDATE cms_articles SET status = 'draft', updated_at = ? WHERE id = ?")
            .bind(now, id)
            .run();
          await audit(db, user, "cms_article.publish_blocked", "cms_articles", id, before, { status: "draft", reason: gate.reason, locale: tr.locale }, req);
          return fail("VALIDATION", gate.reason ?? "原创检测未通过", 400);
        }
      }
    }
    patch.status = next;
    if (next === "published" && !before.publish_at) patch.publish_at = nowIso();
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE cms_articles SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    if (isMissingColumnError(e)) {
      return fail("VALIDATION", "数据库未应用 migration-038，无法保存专题扩展字段（editor/brand_links/related_articles/update_log）", 400);
    }
    throw e;
  }
  const after = await selectArticleById(db, id);
  await audit(db, user, "cms_article.update", "cms_articles", id, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/cms-articles/[id] — 软删除（写 deleted_at，记审计）。 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug FROM cms_articles WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文章不存在或已删除", 404);
  const now = nowIso();
  await db.prepare("UPDATE cms_articles SET deleted_at = ?, updated_at = ? WHERE id = ?").bind(now, now, id).run();
  await audit(db, user, "cms_article.delete", "cms_articles", id, before, { deleted_at: now }, _req);
  revalidateHome();
  return ok({ id, deleted: true });
}
