import { NextResponse } from "next/server";
import { authErrorMessageForRequest } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/telegram/callback — Telegram 登录回调占位。
 * 当前未实现签名校验：接 Supabase Auth 后在此用 Bot Token 校验
 * Telegram 回传数据的 hash、确认用户身份后建立会话；
 * 未接通前返回 501，不假装登录成功。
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
