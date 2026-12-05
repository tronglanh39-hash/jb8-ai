import { guard, guardSuperAdmin, ok, fail, parseBody, asStr, strongPassword, nowIso, audit } from '../../_lib';
import { hashPassword } from "@/lib/auth";
import { revokeAllSessions } from "@/lib/mfa";

export const dynamic = "force-dynamic";

const ROLES = ["super_admin", "operator", "ad_operator", "editor", "analyst"];

/**
 * PATCH /api/admin/users/[id] — 改角色/禁用/重置密码（仅 super_admin）。
 * ?kind=user 时为前台用户启用/禁用（super_admin 与 operator 可操作）。
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const kind = asStr(body.kind) || "admin";
  if (kind === "user") {
    const g = await guard();
    if ("res" in g) return g.res;
    if (g.user.role !== "super_admin" && g.user.role !== "operator") return fail("FORBIDDEN", "无权操作前台用户", 403);
    const { db, user } = g;
    const before = await db.prepare("SELECT id, email, display_name, status FROM users WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!before) return fail("NOT_FOUND", "用户不存在", 404);
    if (body.status !== undefined && !["active", "disabled"].includes(asStr(body.status))) return fail("VALIDATION", "status 须为 active/disabled", 400);
    const status = asStr(body.status) || String(before.status);
    await db.prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?").bind(status, nowIso(), id).run();
    await audit(db, user, "user.status", "users", id, before, { status }, req);
    return ok({ ...before, status });
  }
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, email, display_name, role, status FROM admin_users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "管理员不存在", 404);
  const patch: Record<string, unknown> = {};
  if (body.role !== undefined) {
    if (!ROLES.includes(asStr(body.role))) return fail("VALIDATION", "role 非法", 400);
    if (id === user.id && asStr(body.role) !== "super_admin") return fail("VALIDATION", "不能修改自己的超级管理员角色", 400);
    patch.role = asStr(body.role);
  }
  if (body.status !== undefined) {
    if (!["active", "disabled"].includes(asStr(body.status))) return fail("VALIDATION", "status 须为 active/disabled", 400);
    if (id === user.id && asStr(body.status) === "disabled") return fail("VALIDATION", "不能禁用自己的账号", 400);
    patch.status = asStr(body.status);
  }
  if (body.display_name !== undefined) {
    if (!asStr(body.display_name)) return fail("VALIDATION", "显示名称不能为空", 400);
    patch.display_name = asStr(body.display_name);
  }
  if (body.password !== undefined && body.password !== "") {
    const pw = typeof body.password === "string" ? body.password : "";
    if (!strongPassword(pw)) return fail("VALIDATION", "新密码至少 8 位且须同时包含字母与数字", 400);
    const { hash, salt } = await hashPassword(pw);
    patch.password_hash = hash;
    patch.password_salt = salt;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE admin_users SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  // 改密码后吊销该账号全部会话（含正在用的）：被盗会话不再有最长 7 天有效期，
  // 与 DELETE / mfa/revoke 的处理一致；改自己密码时自己也须重新登录。
  let revokedSessions = 0;
  if (patch.password_hash !== undefined) {
    revokedSessions = await revokeAllSessions(db, id);
  }
  const after = await db.prepare("SELECT id, email, display_name, role, status, created_at, updated_at, last_login_at FROM admin_users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "admin_user.update", "admin_users", id, before, { role: patch.role ?? before.role, status: patch.status ?? before.status, ...(patch.password_hash !== undefined ? { passwordChanged: true, revokedSessions } : {}) }, req);
  return ok(after);
}

/** DELETE /api/admin/users/[id] — 删除管理员（不删自己、不删最后一名 super_admin）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  if (id === user.id) return fail("VALIDATION", "不能删除自己的账号", 400);
  const before = await db.prepare("SELECT id, email, display_name, role, status FROM admin_users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "管理员不存在", 404);
  if (before.role === "super_admin") {
    const n = await db.prepare("SELECT COUNT(*) AS n FROM admin_users WHERE role = 'super_admin' AND status = 'active'").first<{ n: number }>();
    if ((n?.n ?? 0) <= 1) return fail("CONFLICT", "最后一名超级管理员不可删除", 409);
  }
  await db.prepare("DELETE FROM admin_sessions WHERE user_id = ?").bind(id).run();
  await db.prepare("DELETE FROM admin_users WHERE id = ?").bind(id).run();
  await audit(db, user, "admin_user.delete", "admin_users", id, before, null, req);
  return ok({ id, deleted: true });
}
