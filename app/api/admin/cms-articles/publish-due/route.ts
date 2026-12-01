/**
 * 文章 CMS — 定时发布检查（供 cron 调用）。
 * GET：列出已到期的排期文章（不发布，只读预演）。
 * POST：发布所有到期排期（scheduled 且 scheduled_at <= now），
 *   无已发布翻译行的跳过并注明原因；每篇记审计。
 * 本轮本地只验证逻辑，不设 cron；生产调用鉴权方案见 docs/CMS_GAP_ASSESSMENT.md §4。
 */
import { guard, ok, nowIso, audit } from "../../_lib";
import { isDueForPublish } from "@/lib/cms-articles";
import { checkPublishGate } from "@/lib/seo/originality";
import type { D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

async function dueArticles(db: D1Like) {
  const { results } = await db
    .prepare("SELECT id, slug, category, status, scheduled_at FROM cms_articles WHERE status = 'scheduled' ORDER BY scheduled_at ASC")
    .all<Record<string, unknown>>();
  const now = new Date();
  return results.filter((r) => isDueForPublish(String(r.status), r.scheduled_at ? String(r.scheduled_at) : null, now));
}

/** GET /api/admin/cms-articles/publish-due — 到期清单（dry-run）。 */
export async function GET() {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const due = await dueArticles(g.db);
  return ok({ due, count: due.length, checked_at: nowIso() });
}

/** POST /api/admin/cms-articles/publish-due — 发布到期排期。 */
export async function POST(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const due = await dueArticles(db);
  const published: Array<Record<string, unknown>> = [];
  const skipped: Array<{ id: string; slug: string; reason: string }> = [];
  const now = nowIso();
  for (const row of due) {
    const id = String(row.id);
    const hasTranslation = await db
      .prepare("SELECT article_id FROM cms_article_translations WHERE article_id = ? AND status = 'published' LIMIT 1")
      .bind(id)
      .first();
    if (!hasTranslation) {
      skipped.push({ id, slug: String(row.slug), reason: "无已发布翻译行，跳过" });
      continue;
    }
    // 原创检测关（SEO Lane D）：逐条已发布翻译行过 gate；不通过则跳过
    // 并记入 skipped（不得静默丢弃），其余照常发布。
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
      skipped.push({ id, slug: String(row.slug), reason: blockedReason });
      continue;
    }
    await db
      .prepare("UPDATE cms_articles SET status = 'published', publish_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND status = 'scheduled'")
      .bind(now, user.id, now, id)
      .run();
    await audit(db, user, "cms_article.publish_due", "cms_articles", id, row, { status: "published", publish_at: now }, req);
    published.push({ id, slug: String(row.slug), publish_at: now });
  }
  return ok({ published, skipped, checked_at: now });
}
