/**
 * JB8.ai — Cloudflare Turnstile 验证码（P1 A-5，2026-11-30，免费方案）。
 *
 * 接入状态：此前未接入（代码库无任何 Turnstile 引用、无相关环境变量）。
 * 本模块为首次接入，密钥由用户在 Cloudflare Dashboard 自行配置
 *（与 OAuth 密钥同一口径，见 MEMORY：API 密钥由用户自己处理）：
 * - NEXT_PUBLIC_TURNSTILE_SITE_KEY：Turnstile 站点 key（公开，前端 widget 用）；
 * - TURNSTILE_SECRET_KEY：Turnstile 密钥（服务端校验用，绝不进前端代码）。
 * 两者须同时配置才启用（isTurnstileConfigured）；缺任一时校验跳过，
 * 登录 + IP/账号双重限频 + 提交后待审核仍生效，不阻塞正常提交。
 * 校验失败时调用方拒绝提交（token 缺失 → REQUIRED；token 无效 → INVALID）。
 */

/** 两 key 是否齐全（启用开关；详情页据此决定是否渲染 widget）。 */
export function isTurnstileConfigured(): boolean {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  );
}

/**
 * 服务端校验 Turnstile token（调 challenges.cloudflare.com/siteverify）。
 * 未配置密钥时返回 { configured: false, ok: true }（调用方跳过校验）；
 * 已配置时 token 缺失或校验不通过返回 ok: false；网络异常按不通过处理
 *（不降级放行，避免校验被绕过；误伤时前端提示重试）。
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteip?: string | null,
): Promise<{ configured: boolean; ok: boolean }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { configured: false, ok: true };
  if (!token) return { configured: true, ok: false };
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(remoteip ? { remoteip } : {}),
      }),
    });
    const json = (await res.json()) as { success?: boolean };
    return { configured: true, ok: json.success === true };
  } catch {
    return { configured: true, ok: false };
  }
}
