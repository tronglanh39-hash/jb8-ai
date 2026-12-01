import { NextResponse } from "next/server";
import { authErrorMessageForRequest } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google/callback — Google OAuth 回调占位。
 * 当前未实现 code 换 token：接 Supabase Auth 后在此用授权码换取
 * token、校验用户信息并建立会话；未接通前返回 501，不假装登录成功。
 */
export async function GET(req: Request) {
  return NextResponse.json(
    {
      ok: false,
      error: { code: "OAUTH_UNAVAILABLE", message: authErrorMessageForRequest("OAUTH_UNAVAILABLE", req) },
    },
    { status: 501 },
  );
}
