import { guard, ok, fail, parseBody, asStr, nowIso, audit } from '../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/articles/batch — 批量发布/归档/下线为草稿，返回逐条结果。 */
export async function POST(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
  const action = asStr(body.action);
  if (ids.length === 0) return fail("VALIDATION", "ids 不能为空", 400);
  const status = action === "publish" ? "published" : action === "archive" ? "archived" : action === "draft" ? "draft" : "";
  if (!status) return fail("VALIDATION", "action 须为 publish/archive/draft", 400);
  const { db, user } = g;
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const id of ids) {
    const row = await db.prepare("SELECT id, title, status, published_at FROM articles WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
    if (!row) { results.push({ id, ok: false, error: "不存在或已删除" }); continue; }
    const publishedAt = status === "published" && !row.published_at ? nowIso() : row.published_at;
    await db.prepare("UPDATE articles SET status = ?, published_at = ?, updated_at = ? WHERE id = ?").bind(status, publishedAt, nowIso(), id).run();
    await audit(db, user, `article.batch_${action}`, "articles", id, row, { status }, req);
    results.push({ id, ok: true });
  }
  return ok({ action, results, succeeded: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
}
