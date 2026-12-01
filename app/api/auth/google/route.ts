import { NextResponse } from "next/server";
import { authErrorMessageForRequest } from "@/lib/auth-errors";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google — Google OAuth 登录入口。
 * 未配置 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 时返回 400，
 * 绝不假装登录成功。已配置时重定向到真实 Google 授权地址；
 * 回调地址为 https://jb8.ai/api/auth/google/callback（见 docs/OAUTH.md）。
 */
export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "OAUTH_UNAVAILABLE", message: authErrorMessageForRequest("OAUTH_UNAVAILABLE", req) },
      },
      { status: 400 },
    );
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai";
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", `${siteUrl}/api/auth/google/callback`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  return NextResponse.redirect(authUrl);
}
