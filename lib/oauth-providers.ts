/**
 * JB8.ai — OAuth 登录方式配置状态（F1，N01）。
 *
 * 唯一事实来源：服务端环境变量。只返回布尔值，绝不返回密钥/Token。
 * Google 须同时配 GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET；
 * Telegram 须同时配 TELEGRAM_BOT_TOKEN + TELEGRAM_BOT_ID。
 *
 * 前台登录页与用户中心安全区直接读它决定按钮可用/禁用；
 * 后台 `/api/admin/auth/providers` 同样复用它（此前两处各写一份
 * 环境变量判断，易漂移）。回调本身仍待实现（见 docs/OAUTH.md：
 * `/api/auth/google/callback` 与 `/api/auth/telegram/callback`
 * 目前返回 501，不假装登录成功）——按钮可用只代表“已配置到可
 * 跳转真实授权页”，不代表回调已接通。
 */
export interface OAuthProviderStatus {
  google: boolean;
  telegram: boolean;
}

export function getOAuthProviderStatus(
  env: Partial<Record<string, string | undefined>> = process.env,
): OAuthProviderStatus {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_ID),
  };
}
