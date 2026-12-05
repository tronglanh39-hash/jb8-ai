/**
 * 文章 CMS — 表现统计（按文章 × 按日）。
 * POST 写入当日统计（管理员，须鉴权+审计）；GET 读取。
 */
import { guard, ok, fail, parseBody, asStr, asInt, pageParams, pageResult, nowIso, audit } from "../../../_lib";

export const dynamic = "force-dynamic";

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** GET /api/admin/cms-articles/[id]/stats — 按日倒序。 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const article = await g.db.prepare("SELECT id, slug FROM cms_articles WHERE id = ?").bind(id).first();
  if (!article) return fail("NOT_FOUND", "文章不存在", 404);
  const totalRow = await g.db.prepare("SELECT COUNT(*) AS n FROM cms_article_stats WHERE article_id = ?").bind(id).first<{ n: number }>();
  const { results } = await g.db
    .prepare("SELECT article_id, date, views, clicks, ctr_note, updated_at FROM cms_article_stats WHERE article_id = ? ORDER BY date DESC LIMIT ? OFFSET ?")
    .bind(id, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST { date?, views?, clicks?, ctr_note? } — upsert 当日行。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const article = await db.prepare("SELECT id, slug FROM cms_articles WHERE id = ?").bind(id).first();
  if (!article) return fail("NOT_FOUND", "文章不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const date = asStr(body.date) || todayUtc();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) {
    return fail("VALIDATION", "date 须为 YYYY-MM-DD", 400);
  }
  const views = Math.max(0, asInt(body.views, 0));
  const clicks = Math.max(0, asInt(body.clicks, 0));
  const before = await db
    .prepare("SELECT article_id, date, views, clicks, ctr_note FROM cms_article_stats WHERE article_id = ? AND date = ?")
    .bind(id, date)
    .first<Record<string, unknown>>();
  await db
    .prepare(
      `INSERT INTO cms_article_stats (article_id, date, views, clicks, ctr_note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(article_id, date) DO UPDATE SET views = excluded.views, clicks = excluded.clicks,
         ctr_note = excluded.ctr_note, updated_at = excluded.updated_at`,
    )
    .bind(id, date, views, clicks, asStr(body.ctr_note), nowIso())
    .run();
  await audit(db, user, "cms_article.stats.upsert", "cms_article_stats", `${id}:${date}`, before, { views, clicks }, req);
  return ok({ article_id: id, date, views, clicks });
}
