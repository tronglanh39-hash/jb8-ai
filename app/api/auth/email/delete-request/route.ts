/**
 * POST /api/auth/email/delete-request { reason? } — 账号注销申请。
 * 不直接删号：写审计日志（管理员检索 user.delete_request 受理）+ 发受理通知；
 * 处理完成前账号仍可正常使用。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { asStr, getCurrentUser, parseJsonBody, requestAccountDeletion } from "@/lib/user-auth";
import { authErrorMessageForRequest, type AuthErrorCode } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

function fail(req: Request | undefined, code: AuthErrorCode, status = 400) {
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
  const reason = body ? asStr(body.reason) : "";
  await requestAccountDeletion(db, s.user, reason);
  return NextResponse.json({ ok: true, data: { requested: true } });
}
