/**
 * 文章 CMS — 恢复软删除的文章（合并后新增，承接旧 POST /api/admin/articles/[id]/restore）。
 * 仅已删除行可恢复：deleted_at 置 NULL，记审计。
 */
import { guard, ok, fail, nowIso, audit, revalidateHome } from "../../../_lib";

export const dynamic = "force-dynamic";

/** POST /api/admin/cms-articles/[id]/restore — 恢复软删除的文章。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, deleted_at FROM cms_articles WHERE id = ? AND deleted_at IS NOT NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文章不存在或未删除", 404);
  const now = nowIso();
  await db.prepare("UPDATE cms_articles SET deleted_at = NULL, updated_at = ? WHERE id = ?").bind(now, id).run();
  await audit(db, user, "cms_article.restore", "cms_articles", id, before, { deleted_at: null }, req);
  revalidateHome();
  return ok({ id, restored: true });
}
