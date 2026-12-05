import { getMfaRow, clearMfa, revokeAllSessions } from "@/lib/mfa";
import { guardSuperAdmin, ok, fail, parseBody, asBool, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/users/[id]/mfa/revoke — super_admin 撤销某账号的 MFA。
 * 须 body { confirm: true } 二次确认；撤销后该账号恢复仅密码登录，同时
 * 吊销其全部会话（须重新登录），并记审计。
 * 强制口径补漏：超级管理员不得经此接口撤销另一名超级管理员的 MFA
 * （越权调用返回 403 并记审计）；本人撤销与撤销非 super_admin 账号
 * 走原流程不动。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asBool(body.confirm)) return fail("VALIDATION", "撤销 MFA 须二次确认（confirm: true）", 400);
  const { db, user } = g;
  const before = await db.prepare("SELECT id, email, display_name, role, status FROM admin_users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "管理员不存在", 404);
  if (id !== user.id && before.role === "super_admin") {
    await audit(db, user, "admin.mfa.revoke.denied", "admin_users", id, { email: before.email, role: before.role }, { denied: true, reason: "cross_super_admin" }, req);
    return fail("FORBIDDEN", "不得撤销另一名超级管理员的 MFA", 403);
  }
  const mfa = await getMfaRow(db, id);
  if (!mfa) return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（admin_users 缺 MFA 列）", 503);
  if (mfa.mfa_enabled !== 1) return fail("MFA_NOT_ENABLED", "该账号未启用 MFA，无需撤销", 409);
  await clearMfa(db, id);
  const revokedSessions = await revokeAllSessions(db, id);
  await audit(db, user, "admin.mfa.revoked", "admin_users", id, { email: before.email, mfa_enabled: true }, { email: before.email, mfa_enabled: false, revokedSessions }, req);
  return ok({ revoked: true, revokedSessions });
}
