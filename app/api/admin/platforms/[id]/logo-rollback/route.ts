import {
  guard, ok, fail, audit, nowIso,
  revalidateHome, revalidatePlatformDetail, getPlatformAdminRow } from '../../../_lib';

export const dynamic = "force-dynamic";

/**
 * F 组：Logo 回滚（migration-013）。
 * POST /api/admin/platforms/[id]/logo-rollback — 把 logo_path 与
 * logo_path_prev 互换（上一地址回到当前位，可再次回滚切回），记审计。
 * logo_path_prev 由 PATCH /api/admin/platforms/[id] 在 Logo 地址变化时
 * 自动记录；从未换过 Logo 或 migration-013 未应用时无上一地址，返回 400。
 * 本站无文件直传（无 R2/上传接口），回滚只换地址，不搬文件。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await getPlatformAdminRow(db, id);
  if (!before) return fail("NOT_FOUND", "平台不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的平台请先恢复再操作", 400);
  const current = String(before.logo_path ?? "");
  const prev = String(before.logo_path_prev ?? "");
  if (!prev) return fail("VALIDATION", "没有可回滚的上一地址（从未更换过 Logo，或 migration-013 尚未应用）", 400);
  if (prev === current) return fail("VALIDATION", "上一地址与当前地址相同，无需回滚", 400);
  const now = nowIso();
  await db
    .prepare("UPDATE platforms SET logo_path = ?, logo_path_prev = ?, updated_by = ?, updated_at = ? WHERE id = ?")
    .bind(prev, current, user.id, now, id)
    .run();
  const after = await getPlatformAdminRow(db, id);
  await audit(
    db, user, "platform.logo_rollback", "platforms", id,
    { logo_path: current, logo_path_prev: prev },
    { logo_path: prev, logo_path_prev: current },
    req,
  );
  revalidateHome();
  if (after?.slug) revalidatePlatformDetail(String(after.slug));
  return ok(after);
}
