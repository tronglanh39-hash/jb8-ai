/**
 * GET /api/auth/email/sessions — 当前账号的登录会话列表（不含 IP/UA：
 * migration-003 的 user_sessions 表没有这两列）。
 * POST /api/auth/email/sessions { session_id } 撤销指定会话；
 * { all: true } 撤销除当前会话外的全部会话。
 * 错误码化（B 组 B-04）：error.code 为稳定错误码，error.message 按请求
 * Accept-Language 本地化（lib/auth-errors.ts）；客户端按码取文案。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { sha256Hex } from "@/lib/auth";
import {
  USER_COOKIE, getCurrentUser, listUserSessions, parseJsonBody, revokeAllUserSessions,
  revokeSessionById, asStr,
} from "@/lib/user-auth";
import { authErrorMessageForRequest, type AuthErrorCode } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

function fail(req: Request | undefined, code: AuthErrorCode, status = 400) {
  return NextResponse.json(
    { ok: false, error: { code, message: authErrorMessageForRequest(code, req) } },
    { status },
  );
}

export async function GET(req?: Request) {
  const db = getDb();
  if (!db) return fail(req, "DB_UNAVAILABLE", 503);
  const s = await getCurrentUser(db);
  if (!s) return fail(req, "UNAUTHENTICATED", 401);
  const sessions = await listUserSessions(db, s.user.id, s.sessionId);
  return NextResponse.json({ ok: true, data: { sessions } });
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail(req, "DB_UNAVAILABLE", 503);
  const s = await getCurrentUser(db);
  if (!s) return fail(req, "UNAUTHENTICATED", 401);
  const body = await parseJsonBody(req);
  if (!body) return fail(req, "VALIDATION", 400);
  if (body.all === true) {
    const store = await cookies();
    const token = store.get(USER_COOKIE)?.value;
    const exceptHash = token ? await sha256Hex(token) : undefined;
    await revokeAllUserSessions(db, s.user.id, exceptHash);
    return NextResponse.json({ ok: true, data: { revoked: "all_except_current" } });
  }
  const sessionId = asStr(body.session_id);
  if (!sessionId) return fail(req, "MISSING_SESSION_ID", 400);
  if (sessionId === s.sessionId) return fail(req, "CANNOT_REVOKE_CURRENT", 400);
  const revoked = await revokeSessionById(db, s.user.id, sessionId);
  if (!revoked) return fail(req, "NOT_FOUND", 404);
  return NextResponse.json({ ok: true, data: { revoked: true } });
}
