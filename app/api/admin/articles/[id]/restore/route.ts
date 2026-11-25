import { guard, ok, fail, nowIso, audit } from '../../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/articles/[id]/restore — 恢复软删除的文章。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const row = await db.prepare("SELECT id, slug, title FROM articles WHERE id = ? AND deleted_at IS NOT NULL").bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "没有可恢复的已删除文章", 404);
  await db.prepare("UPDATE articles SET deleted_at = NULL, updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
  await audit(db, user, "article.restore", "articles", id, row, { restored: true }, req);
  return ok({ id, restored: true });
}
