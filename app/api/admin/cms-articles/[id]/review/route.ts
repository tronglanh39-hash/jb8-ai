/**
 * 文章 CMS — 审核（通过 / 退回）。
 * POST { verdict: "approved" | "rejected", comment? }：退回须填理由。
 * 通过：in_review → scheduled（已填未来排期）或 published；写入审核记录并记审计。
 * 立即发布分支（in_review → published）挂原创检测关（设计 §8.4，SEO Lane D）：
 * 逐条已发布翻译行过 checkPublishGate，任一不通过则文章退回 draft 并拒绝发布。
 */
import { guard, ok, fail, parseBody, asStr, newId, nowIso, audit } from "../../../_lib";
import { checkPublishGate } from "@/lib/seo/originality";

export const dynamic = "force-dynamic";

/** GET — 某文章的审核记录。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { results } = await g.db
    .prepare("SELECT id, article_id, reviewer, verdict, comment, created_at FROM cms_article_reviews WHERE article_id = ? ORDER BY created_at DESC")
    .bind(id)
    .all<Record<string, unknown>>();
  return ok({ items: results, total: results.length });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const verdict = asStr(body.verdict);
  if (verdict !== "approved" && verdict !== "rejected") {
    return fail("VALIDATION", "verdict 须为 approved/rejected", 400);
  }
  const comment = asStr(body.comment);
  if (verdict === "rejected" && !comment) return fail("VALIDATION", "退回须填写理由", 400);
  const before = await db
    .prepare("SELECT id, slug, category, created_by, status, scheduled_at, publish_at FROM cms_articles WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文章不存在", 404);
  if (String(before.status) !== "in_review") {
    return fail("VALIDATION", `只有待审（in_review）的文章可以审核，当前状态：${String(before.status)}`, 400);
  }
  // 法律页（决策包第 5 项 D-A4）：审核人不得为作者本人。作者身份口径为
  // cms_articles.created_by（新建时写 guard 会话用户的 user.id，见
  // app/api/admin/cms-articles/route.ts），与本次会话 user.id 比对；
  // created_by 为空的历史行无法确认作者身份，不拦截（只拦能确认的自审）。
  if (String(before.category) === "legal" && before.created_by && String(before.created_by) === user.id) {
    await audit(db, user, "cms_article.review_self_legal_blocked", "cms_articles", id, before, { reason: "法律页审核人不得为作者本人" }, req);
    return fail("VALIDATION", "法律页审核人不得为作者本人", 400);
  }
  let nextStatus = "rejected";
  let publishAt: string | null = before.publish_at ? String(before.publish_at) : null;
  if (verdict === "approved") {
    const scheduledAt = before.scheduled_at ? String(before.scheduled_at) : "";
    if (scheduledAt && Date.parse(scheduledAt) > Date.now()) {
      nextStatus = "scheduled";
    } else {
      const pub = await db
        .prepare("SELECT article_id FROM cms_article_translations WHERE article_id = ? AND status = 'published' LIMIT 1")
        .bind(id)
        .first();
      if (!pub) return fail("VALIDATION", "通过并发布前须至少有一个语言版本已发布", 400);
      // 原创检测关（SEO Lane D）：仅挂立即发布分支（in_review → published），
      // 逐条已发布翻译行过 gate；任一不通过则文章退回 draft 并拒绝发布
      // （重新提交时重新检测，不得沿用旧结果）；排期分支不挂，publish-due 的关会管。
      // medium 风险须复核记录：checkPublishGate 查 cms_article_reviews 的 approved
      // 记录（由原创复核路由写入）；本次审核记录尚未落库，不计入——medium 文章须先
      // 走原创复核通过，再重新提交审核、批准发布（与 [id]/route.ts 单篇发布同款写法）。
      const { results: publishedLocales } = await db
        .prepare("SELECT locale FROM cms_article_translations WHERE article_id = ? AND status = 'published'")
        .bind(id)
        .all<{ locale: string }>();
      for (const tr of publishedLocales) {
        const gate = await checkPublishGate(db, id, tr.locale);
        if (!gate.allowed) {
          await db
            .prepare("UPDATE cms_articles SET status = 'draft', updated_at = ? WHERE id = ?")
            .bind(nowIso(), id)
            .run();
          await audit(db, user, "cms_article.publish_blocked", "cms_articles", id, before, { status: "draft", reason: gate.reason, locale: tr.locale }, req);
          return fail("VALIDATION", gate.reason ?? "原创检测未通过", 400);
        }
      }
      nextStatus = "published";
      publishAt = nowIso();
    }
  }
  const now = nowIso();
  const reviewId = newId("cmsrev");
  await db
    .prepare("INSERT INTO cms_article_reviews (id, article_id, reviewer, verdict, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(reviewId, id, user.email, verdict, comment, now)
    .run();
  await db
    .prepare("UPDATE cms_articles SET status = ?, publish_at = ?, updated_by = ?, updated_at = ? WHERE id = ?")
    .bind(nextStatus, publishAt, user.id, now, id)
    .run();
  await audit(db, user, `cms_article.review_${verdict}`, "cms_articles", id, before, { status: nextStatus, review_id: reviewId }, req);
  return ok({ id, status: nextStatus, verdict, review_id: reviewId });
}
