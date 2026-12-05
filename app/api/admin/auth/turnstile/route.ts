import { ok } from "../../_lib";
import { isTurnstileConfigured } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/auth/turnstile — 管理员登录页用：Turnstile 是否启用及站点 key。
 * 站点 key 本就是公开值（前端 widget 必须用它渲染），不含密钥；未配置时
 * configured=false，前端不渲染验证码、登录流程不变。
 */
export async function GET() {
  return ok({
    configured: isTurnstileConfigured(),
    siteKey: isTurnstileConfigured() ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null : null,
  });
}
