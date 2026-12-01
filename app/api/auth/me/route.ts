/**
 * GET /api/auth/me — 当前登录用户（Cookie jb8-user 会话）。
 * PATCH /api/auth/me { display_name?, avatar_url?, bio? } — 编辑头像/昵称/简介。
 * 错误码化（F 组 2026-11-26）：error.code 为稳定错误码（lib/auth-errors.ts），
 * error.message 按请求 Accept-Language 本地化；客户端按码取文案。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getCurrentUser, parseJsonBody, updateProfile } from "@/lib/user-auth";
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
  return NextResponse.json({ ok: true, data: { user: s.user } });
}

export async function PATCH(req: Request) {
  const db = getDb();
  if (!db) return fail(req, "DB_UNAVAILABLE", 503);
  const s = await getCurrentUser(db);
  if (!s) return fail(req, "UNAUTHENTICATED", 401);
  const body = await parseJsonBody(req);
  if (!body) return fail(req, "VALIDATION", 400);
  const input: { display_name?: string; avatar_url?: string; bio?: string } = {};
  if (body.display_name !== undefined) input.display_name = typeof body.display_name === "string" ? body.display_name : "";
  if (body.avatar_url !== undefined) input.avatar_url = typeof body.avatar_url === "string" ? body.avatar_url : "";
  if (body.bio !== undefined) input.bio = typeof body.bio === "string" ? body.bio : "";
  const r = await updateProfile(db, s.user.id, input);
  if ("code" in r) return fail(req, r.code, 400);
  return NextResponse.json({ ok: true, data: { user: r.user } });
}
