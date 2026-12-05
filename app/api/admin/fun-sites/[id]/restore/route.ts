import { guard, ok, fail, nowIso, audit } from '../../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/fun-sites/[id]/restore — 恢复软删除的趣站。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const row = await db.prepare("SELECT id, slug, title FROM fun_sites WHERE id = ? AND deleted_at IS NOT NULL").bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "没有可恢复的已删除趣站", 404);
  await db.prepare("UPDATE fun_sites SET deleted_at = NULL, updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
  await audit(db, user, "fun_site.restore", "fun_sites", id, row, { restored: true }, req);
  return ok({ id, restored: true });
}
