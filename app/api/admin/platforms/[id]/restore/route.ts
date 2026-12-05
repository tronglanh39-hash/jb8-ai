import { guard, ok, fail, nowIso, audit, revalidateHome} from '../../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/platforms/[id]/restore — 恢复软删除的平台。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const row = await db.prepare("SELECT id, slug, name, category, sort_order FROM platforms WHERE id = ? AND deleted_at IS NOT NULL").bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "没有可恢复的已删除平台", 404);
  // 恢复时若排序位已被占用，顺移到该分类末尾，避免唯一冲突。
  const clash = await db.prepare("SELECT id FROM platforms WHERE category = ? AND sort_order = ? AND deleted_at IS NULL").bind(row.category, row.sort_order).first();
  const sort = clash
    ? ((await db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM platforms WHERE category = ? AND deleted_at IS NULL").bind(row.category).first<{ m: number }>())?.m ?? 0) + 10
    : Number(row.sort_order);
  await db.prepare("UPDATE platforms SET deleted_at = NULL, active = 1, sort_order = ?, updated_at = ? WHERE id = ?").bind(sort, nowIso(), id).run();
  await audit(db, user, "platform.restore", "platforms", id, row, { restored: true, sort_order: sort }, req);
  revalidateHome();
  return ok({ id, restored: true, sort_order: sort });
}
