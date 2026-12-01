import { NextResponse } from "next/server";
import { authErrorMessageForRequest } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/telegram — Telegram 登录入口。
 * 未配置 TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID 时返回 400，
 * 绝不假装登录成功。已配置时重定向到真实 Telegram 授权地址
 * https://oauth.telegram.org/auth（见 docs/OAUTH.md）。
 * 注意：bot_id 不能由 token 推导，须单独配置 TELEGRAM_BOT_ID。
 */
export async function GET(req: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const botId = process.env.TELEGRAM_BOT_ID;
  if (!botToken || !botId) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "OAUTH_UNAVAILABLE", message: authErrorMessageForRequest("OAUTH_UNAVAILABLE", req) },
      },
      { status: 400 },
    );
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai";
  const authUrl = new URL("https://oauth.telegram.org/auth");
  authUrl.searchParams.set("bot_id", botId);
  authUrl.searchParams.set("origin", siteUrl);
  authUrl.searchParams.set("return_to", `${siteUrl}/api/auth/telegram/callback`);
  return NextResponse.redirect(authUrl);
}
