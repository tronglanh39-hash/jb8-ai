import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { loginAdmin, SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { fail, parseBody, asStr, clientIp } from '../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/auth/login — 管理员登录，成功写 HttpOnly 会话 Cookie。 */
export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通（D1 未配置）", 503);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const email = asStr(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("VALIDATION", "邮箱与密码均为必填", 400);
  const ua = req.headers.get("user-agent");
  const r = await loginAdmin(db, email, password, clientIp(req) || null, ua);
  if ("error" in r) return fail("INVALID_CREDENTIALS", r.error, 401);
  await writeAudit(db, { id: r.user.id, email: r.user.email }, "admin.login", "admin_users", r.user.id, null, { email: r.user.email }, clientIp(req));
  const res = NextResponse.json({ ok: true, data: { user: r.user } });
  const store = await cookies();
  store.set(SESSION_COOKIE, r.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return res;
}
