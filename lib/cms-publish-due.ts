/**
 * JB8.ai 文章 CMS — 定时发布逻辑（决策包第 2 项，2026-12-05，Lane A）。
 *
 * 鉴权方案 C（站内定时任务内部直调）：发布逻辑只写一次在本文件，
 * 两处调用都不走 HTTP、不拼 Bearer——
 * ① 管理员手动补发：`app/api/admin/cms-articles/publish-due/route.ts`
 *    POST（guard("articles") 管理员会话）；
 * ② 站内定时任务：`lib/worker-scheduled.ts` 的每 30 分钟触发器内直调
 *   （与 originality-scan 同触发器、独立 try/catch）。
 * `/api/cron/*` 的 Bearer CRON_SECRET 不变；Phase B 定时发布任务保持
 * 停用，不新建 cron。auto-post webhook 不存在，永不引入（见
 * docs/CMS_GAP_ASSESSMENT.md §4）。
 */
import { nowIso, type D1Like } from "./d1";
import { isDueForPublish } from "./cms-articles";
import { checkPublishGate } from "./seo/originality";
import { writeAudit } from "./audit";

/** 审计记录的调用方（管理员会话传 guard 的 user；定时任务传系统身份）。 */
export interface PublishDueActor {
  id?: string;
  email: string;
}

/** 定时任务调用方身份（写进审计 actor_email，供追溯哪次 cron 触发的发布）。 */
export const PUBLISH_DUE_SCHEDULER_ACTOR: PublishDueActor = {
  id: "system:scheduler",
  email: "system:scheduler",
};

export interface DueArticleRow {
  id: string;
  slug: string;
  category: string;
  status: string;
  scheduled_at: string | null;
}

export interface PublishDueResult {
  published: Array<{ id: string; slug: string; publish_at: string }>;
  skipped: Array<{ id: string; slug: string; reason: string }>;
  checked_at: string;
}

/** 列出已到期的排期文章（scheduled 且 scheduled_at <= now），只读预演。 */
export async function listDueArticles(db: D1Like): Promise<DueArticleRow[]> {
  const { results } = await db
    .prepare(
      "SELECT id, slug, category, status, scheduled_at FROM cms_articles WHERE status = 'scheduled' ORDER BY scheduled_at ASC",
    )
    .all<Record<string, unknown>>();
  const now = new Date();
  return results
    .filter((r) => isDueForPublish(String(r.status), r.scheduled_at ? String(r.scheduled_at) : null, now))
    .map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      category: String(r.category),
      status: String(r.status),
      scheduled_at: r.scheduled_at ? String(r.scheduled_at) : null,
    }));
}

async function writePublishAudit(
  db: D1Like,
  actor: PublishDueActor,
  action: string,
  entityId: string,
  before: unknown,
  after: unknown,
  ip = "",
): Promise<void> {
  try {
    await writeAudit(db, actor, action, "cms_articles", entityId, before, after, ip);
  } catch {
    // 审计写入失败不阻塞发布（与 app/api/admin/_lib 的 audit 同约定）。
  }
}

/**
 * 发布所有到期排期：逐篇须有已发布翻译行 + 逐条已发布翻译行过原创检测关，
 * 不通过的记入 skipped（不得静默丢弃），其余照常发布；每篇成功发布记审计。
 * 抛错只发生在 DB 本身失败时（调用方按自身约定处理：路由返回 500，
 * 定时任务记日志且不影响同触发器的 originality-scan 的 ok）。
 */
export async function publishDueArticles(
  db: D1Like,
  actor: PublishDueActor,
  opts?: { ip?: string },
): Promise<PublishDueResult> {
  const due = await listDueArticles(db);
  const published: PublishDueResult["published"] = [];
  const skipped: PublishDueResult["skipped"] = [];
  const now = nowIso();
  for (const row of due) {
    const id = row.id;
    const hasTranslation = await db
      .prepare("SELECT article_id FROM cms_article_translations WHERE article_id = ? AND status = 'published' LIMIT 1")
      .bind(id)
      .first();
    if (!hasTranslation) {
      skipped.push({ id, slug: row.slug, reason: "无已发布翻译行，跳过" });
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
      skipped.push({ id, slug: row.slug, reason: blockedReason });
      continue;
    }
    await db
      .prepare("UPDATE cms_articles SET status = 'published', publish_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND status = 'scheduled'")
      .bind(now, actor.id ?? "", now, id)
      .run();
    await writePublishAudit(db, actor, "cms_article.publish_due", id, row, { status: "published", publish_at: now }, opts?.ip ?? "");
    published.push({ id, slug: row.slug, publish_at: now });
  }
  return { published, skipped, checked_at: now };
}
