import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/telegram/callback — Telegram 登录回调占位。
 * 当前未实现签名校验：接 Supabase Auth 后在此用 Bot Token 校验
 * Telegram 回传数据的 hash、确认用户身份后建立会话；
 * 未接通前返回 501，不假装登录成功。
 */
export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Telegram 登录回调未实现：接 Supabase Auth 后校验回传签名，见 docs/OAUTH.md" },
    { status: 501 },
  );
}
