import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth";
import { revokeAllSessions } from "@/lib/mfa";
import { guard, ok, audit } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/sessions/revoke-all — 撤销当前登录管理员自己的
 * 全部会话（含当前会话），并清除 Cookie；调用后前端应跳回登录页。
 */
export async function POST(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const { db, user } = g;
  const revoked = await revokeAllSessions(db, user.id);
  await audit(db, user, "admin.sessions.revoked_all", "admin_users", user.id, { email: user.email }, { email: user.email, revokedSessions: revoked, self: true }, req);
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return ok({ revokedSessions: revoked });
}
