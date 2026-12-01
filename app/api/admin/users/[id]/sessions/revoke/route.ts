import { revokeAllSessions } from "@/lib/mfa";
import { guardSuperAdmin, ok, fail, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/users/[id]/sessions/revoke — super_admin 撤销某管理员的
 * 全部会话（该账号须重新登录）。记审计。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, email FROM admin_users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "管理员不存在", 404);
  const revoked = await revokeAllSessions(db, id);
  await audit(db, user, "admin.sessions.revoked_all", "admin_users", id, { email: before.email }, { email: before.email, revokedSessions: revoked }, req);
  return ok({ revokedSessions: revoked });
}
