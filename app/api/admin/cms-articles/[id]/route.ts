/**
 * 文章 CMS — 后台文章详情 / 编辑（状态机流转入口）。
 * 状态变更须符合 lib/cms-articles.ts canTransition；发布须已有已发布翻译行。
 */
import {
  guard, ok, fail, parseBody, asStr, isSlug, isUniqueViolation, nowIso, newId, audit, revalidateHome,
} from "../../_lib";
import {
  canTransition, isCmsStatus, type CmsStatus,
  validateBrandLinks, validateRelatedArticles, validateUpdateLog,
  isAutoApproveCategory, isAutoApproveSample, AUTO_APPROVE_REVIEWER,
} from "@/lib/cms-articles";
import { getArticleCategorySlugsForValidation } from "@/lib/cms-categories";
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
  const g = await guard("articles", "write");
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
    const allowedCategories = await getArticleCategorySlugsForValidation(db);
    if (!allowedCategories.includes(asStr(body.category))) {
      return fail("VALIDATION", `category 须为 ${allowedCategories.join("、")}`, 400);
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
  // 分级审核自动批准的结果（块外声明：状态块内计算，UPDATE 后落审核记录）。
  let autoApprove: { status: CmsStatus; publishAt: string | null; comment: string; sample: boolean } | null = null;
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
    // 分级审核（决策包第 5 项 D-A2，2026-12-05）：常规类在 draft → in_review
    // 流转处由服务端同步自动批准，与 [id]/review 手动审核同门禁——
    // 未来排期进 scheduled（不挂原创关，publish-due 的关会管，与手动审核同款）；
    // 无未来排期则须 ≥1 已发布翻译行 + 原创检测关，通过即 published。
    // 门禁不通过与手动审核同处理：无已发布翻译行拒绝自动批准、留在 in_review；
    // 原创关不通过退回 draft 并 400（提交前须先跑原创检测，见
    // /api/admin/seo/originality/run；未检测/检测后有更新都算不通过）。
    // 已在 in_review 的常规类旧文章不动（只对新流转生效，走人工审核收尾）。
    if (current === "draft" && next === "in_review" && isAutoApproveCategory(String(before.category))) {
      const schedAt = String(patch.scheduled_at ?? before.scheduled_at ?? "");
      if (schedAt && Date.parse(schedAt) > Date.now()) {
        autoApprove = {
          status: "scheduled",
          publishAt: before.publish_at ? String(before.publish_at) : null,
          comment: "自动发布 · 常规类自动批准（分级审核）；排期发布",
          sample: isAutoApproveSample(id),
        };
      } else if (!(await hasPublishedTranslation(db, id))) {
        await audit(db, user, "cms_article.auto_approve_skipped", "cms_articles", id, before, { status: "in_review", reason: "无已发布翻译行" }, req);
      } else {
        const { results: autoLocales } = await db
          .prepare("SELECT locale FROM cms_article_translations WHERE article_id = ? AND status = 'published'")
          .bind(id)
          .all<{ locale: string }>();
        let autoBlocked = "";
        let autoBlockedLocale = "";
        for (const tr of autoLocales) {
          const gate = await checkPublishGate(db, id, tr.locale);
          if (!gate.allowed) {
            autoBlocked = gate.reason ?? "原创检测未通过";
            autoBlockedLocale = tr.locale;
            break;
          }
        }
        if (autoBlocked) {
          const now = nowIso();
          await db
            .prepare("UPDATE cms_articles SET status = 'draft', updated_at = ? WHERE id = ?")
            .bind(now, id)
            .run();
          await audit(db, user, "cms_article.publish_blocked", "cms_articles", id, before, { status: "draft", reason: autoBlocked, locale: autoBlockedLocale }, req);
          return fail("VALIDATION", autoBlocked, 400);
        }
        autoApprove = {
          status: "published",
          publishAt: nowIso(),
          comment: "自动发布 · 常规类自动批准（分级审核）",
          sample: isAutoApproveSample(id),
        };
      }
    }
    patch.status = next;
    if (next === "published" && !before.publish_at) patch.publish_at = nowIso();
    if (autoApprove) {
      patch.status = autoApprove.status;
      if (autoApprove.status === "published") patch.publish_at = autoApprove.publishAt ?? nowIso();
    }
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
  if (autoApprove) {
    // 自动批准落库：写 cms_article_reviews 记录（reviewer = system:auto）+
    // 审计；抽查样本在 comment 标注并另写 cms_article.auto_sample 审计。
    // 样本查找方式：审核记录 comment 含“抽查样本”，或审计 action =
    // cms_article.auto_sample（比例与取模口径见 lib/cms-articles.ts
    // isAutoApproveSample）。
    const reviewId = newId("cmsrev");
    const comment = autoApprove.sample ? `${autoApprove.comment} · 抽查样本` : autoApprove.comment;
    await db
      .prepare("INSERT INTO cms_article_reviews (id, article_id, reviewer, verdict, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(reviewId, id, AUTO_APPROVE_REVIEWER, "approved", comment, nowIso())
      .run();
    await audit(db, user, "cms_article.auto_approve", "cms_articles", id, before, { status: autoApprove.status, review_id: reviewId, sample: autoApprove.sample }, req);
    if (autoApprove.sample) {
      await audit(db, user, "cms_article.auto_sample", "cms_articles", id, before, { status: autoApprove.status, review_id: reviewId }, req);
    }
  }
  return ok(after);
}

/** DELETE /api/admin/cms-articles/[id] — 软删除（写 deleted_at，记审计）。 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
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
