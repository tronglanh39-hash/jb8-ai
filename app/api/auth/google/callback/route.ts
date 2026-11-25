import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google/callback — Google OAuth 回调占位。
 * 当前未实现 code 换 token：接 Supabase Auth 后在此用授权码换取
 * token、校验用户信息并建立会话；未接通前返回 501，不假装登录成功。
 */
export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Google OAuth 回调未实现：接 Supabase Auth 后处理授权码，见 docs/OAUTH.md" },
    { status: 501 },
  );
}
