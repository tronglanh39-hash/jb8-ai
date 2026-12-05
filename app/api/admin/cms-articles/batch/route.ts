/**
 * 文章 CMS — 批量流转（合并后新增，承接旧 POST /api/admin/articles/batch）。
 * 动作语义守新状态机（lib/cms-articles.ts canTransition），逐条校验、逐条记审计，
 * 失败逐条注明原因、不中断其余；响应沿用旧格式 { action, results, succeeded, failed }。
 *
 *   publish：仅 in_review 行可转 published，且须有已发布翻译行；
 *            draft 行失败（error="须先提交审核"）；成功时首次写 publish_at。
 *   archive：仅 published 行可转 withdrawn。
 *   draft：  仅 withdrawn / rejected / scheduled / in_review 行可转 draft；
 *            published 行失败（须先撤回）。
 */
import { guard, ok, fail, parseBody, asStr, nowIso, audit, revalidateHome } from "../../_lib";
import { canTransition, type CmsStatus } from "@/lib/cms-articles";
import { checkPublishGate } from "@/lib/seo/originality";
import type { D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

async function hasPublishedTranslation(db: D1Like, id: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT article_id FROM cms_article_translations WHERE article_id = ? AND status = 'published' LIMIT 1")
    .bind(id)
    .first<{ article_id: string }>();
  return !!row;
}

/** POST /api/admin/cms-articles/batch — 批量发布/归档/转草稿，返回逐条结果。 */
export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
  const action = asStr(body.action);
  if (ids.length === 0) return fail("VALIDATION", "ids 不能为空", 400);
  const target: CmsStatus | "" =
    action === "publish" ? "published" : action === "archive" ? "withdrawn" : action === "draft" ? "draft" : "";
  if (!target) return fail("VALIDATION", "action 须为 publish/archive/draft", 400);
  const { db, user } = g;
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const id of ids) {
    const row = await db.prepare("SELECT id, slug, status, publish_at FROM cms_articles WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
    if (!row) { results.push({ id, ok: false, error: "不存在或已删除" }); continue; }
    const current = String(row.status) as CmsStatus;
    if (current === target) { results.push({ id, ok: false, error: `已是 ${target} 状态` }); continue; }
    if (!canTransition(current, target)) {
      const hint =
        action === "publish" && current === "draft"
          ? "须先提交审核"
          : action === "draft" && current === "published"
            ? "已发布文章须先撤回再转草稿"
            : `状态不允许从 ${current} 流转到 ${target}`;
      results.push({ id, ok: false, error: hint });
      continue;
    }
    if (target === "published" && !(await hasPublishedTranslation(db, id))) {
      results.push({ id, ok: false, error: "无已发布翻译行" });
      continue;
    }
    // 原创检测关（SEO Lane D）：逐条已发布翻译行过 gate；不通过则文章
    // 退回 draft（记审计），逐条注明原因、不中断其余。
    if (target === "published") {
      const { results: publishedLocales } = await db
        .prepare("SELECT locale FROM cms_article_translations WHERE article_id = ? AND status = 'published'")
        .bind(id)
        .all<{ locale: string }>();
      let blockedReason = "";
      for (const tr of publishedLocales) {
        const gate = await checkPublishGate(db, id, tr.locale);
        if (!gate.allowed) {
          blockedReason = gate.reason ?? "原创检测未通过";
          break;
        }
      }
      if (blockedReason) {
        await db
          .prepare("UPDATE cms_articles SET status = 'draft', updated_at = ? WHERE id = ?")
          .bind(nowIso(), id)
          .run();
        await audit(db, user, "cms_article.publish_blocked", "cms_articles", id, row, { status: "draft", reason: blockedReason }, req);
        results.push({ id, ok: false, error: blockedReason });
        continue;
      }
    }
    const publishAt = target === "published" && !row.publish_at ? nowIso() : row.publish_at;
    await db.prepare("UPDATE cms_articles SET status = ?, publish_at = ?, updated_at = ? WHERE id = ?").bind(target, publishAt, nowIso(), id).run();
    await audit(db, user, `cms_article.batch_${action}`, "cms_articles", id, row, { status: target }, req);
    results.push({ id, ok: true });
  }
  revalidateHome();
  return ok({ action, results, succeeded: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
}
