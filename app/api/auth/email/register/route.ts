/**
 * POST /api/auth/email/register — 邮箱密码注册。
 * 成功后创建用户会话并写 jb8-user Cookie（30 天）。同一邮箱只注册一次。
 * Google / Telegram 注册不在此接口（登录页入口暂不可用，见 login 说明）。
 * 错误码化（B 组 B-04）：error.code 为稳定错误码，error.message 按请求
 * Accept-Language 本地化（lib/auth-errors.ts）；客户端按码取文案。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import {
  USER_COOKIE, USER_SESSION_TTL_MS, asStr, clientIp, createUserSession,
  parseJsonBody, registerUser,
} from "@/lib/user-auth";
import { sha256Hex } from "@/lib/auth";
import {
  authErrorMessageForRequest, type AuthErrorCode,
} from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

function fail(req: Request, code: AuthErrorCode, status = 400) {
  return NextResponse.json(
    { ok: false, error: { code, message: authErrorMessageForRequest(code, req) } },
    { status },
  );
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail(req, "DB_UNAVAILABLE", 503);
  const body = await parseJsonBody(req);
  if (!body) return fail(req, "VALIDATION", 400);
  const email = asStr(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const displayName = asStr(body.display_name) || email.split("@")[0] || "JB8 User";
  const ip = clientIp(req);
  const ipHash = ip ? await sha256Hex(ip) : "";
  const r = await registerUser(db, { email, password, displayName }, ipHash);
  if ("code" in r) {
    const status = r.code === "EMAIL_TAKEN" ? 409 : 400;
    return fail(req, r.code, status);
  }
  const token = await createUserSession(db, r.user.id);
  const res = NextResponse.json({ ok: true, data: { user: r.user } }, { status: 201 });
  const store = await cookies();
  store.set(USER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(USER_SESSION_TTL_MS / 1000),
  });
  return res;
}
