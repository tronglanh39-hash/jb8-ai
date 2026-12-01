/**
 * POST /api/auth/email/login — 邮箱密码登录。
 * 失败 5 次/10 分钟（同邮箱+IP）后限速 429；封禁账号 403；其余统一报
 * “账号或密码错误”401，不泄露账号是否存在。
 * 错误码化（B 组 B-04）：error.code 为稳定错误码，error.message 按请求
 * Accept-Language 本地化（lib/auth-errors.ts）；客户端按码取文案。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import {
  USER_COOKIE, USER_SESSION_TTL_MS, asStr, clientIp, loginUser, parseJsonBody,
} from "@/lib/user-auth";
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
  const r = await loginUser(db, {
    email,
    password,
    ip: clientIp(req),
    ua: req.headers.get("user-agent") ?? "",
  });
  if ("code" in r) {
    // 状态码以 helper 自带的 status 为准（429/403/401）；无 status 时
    // MISSING_CREDENTIALS 沿用旧口径 400，其余缺省 401。
    const status = r.status ?? (r.code === "MISSING_CREDENTIALS" ? 400 : 401);
    return fail(req, r.code, status);
  }
  const res = NextResponse.json({ ok: true, data: { user: r.user } });
  const store = await cookies();
  store.set(USER_COOKIE, r.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(USER_SESSION_TTL_MS / 1000),
  });
  return res;
}
