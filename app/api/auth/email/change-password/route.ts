/**
 * POST /api/auth/email/change-password { current_password, new_password } —
 * 修改密码：校验当前密码 → 写新密码 → 吊销其他全部会话（保留当前会话）→ 审计 + 通知。
 * 错误码化（B 组 B-04）：error.code 为稳定错误码，error.message 按请求
 * Accept-Language 本地化（lib/auth-errors.ts）；客户端按码取文案。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { USER_COOKIE, changePassword, getCurrentUser, parseJsonBody } from "@/lib/user-auth";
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
  const s = await getCurrentUser(db);
  if (!s) return fail(req, "UNAUTHENTICATED", 401);
  const body = await parseJsonBody(req);
  if (!body) return fail(req, "VALIDATION", 400);
  const currentPassword = typeof body.current_password === "string" ? body.current_password : "";
  const newPassword = typeof body.new_password === "string" ? body.new_password : "";
  if (!currentPassword || !newPassword) return fail(req, "MISSING_PASSWORDS", 400);
  const store = await cookies();
  const token = store.get(USER_COOKIE)?.value;
  const r = await changePassword(db, s.user.id, currentPassword, newPassword, token);
  if ("code" in r) return fail(req, r.code, 400);
  return NextResponse.json({ ok: true, data: { changed: true } });
}
