import { guard, ok } from "../../_lib";
import { getOAuthProviderStatus } from "@/lib/oauth-providers";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/auth/providers — 前台登录方式配置状态（仅布尔值，绝不返回密钥）。
 * Google 须同时配 GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET；
 * Telegram 须同时配 TELEGRAM_BOT_TOKEN + TELEGRAM_BOT_ID；
 * 邮箱密码注册登录内置开通。此前用户页把 Google/Telegram 写死为“未配置”，
 * 配好密钥后仍显示未配置，现改为读服务端环境变量实时判断。
 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const status = getOAuthProviderStatus();
  return ok({
    google: {
      configured: status.google,
      env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    },
    telegram: {
      configured: status.telegram,
      env: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_ID"],
    },
    email: { configured: true, env: [] as string[] },
  });
}
