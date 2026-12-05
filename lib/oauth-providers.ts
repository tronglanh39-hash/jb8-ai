/**
 * JB8.ai — OAuth 登录方式配置状态（F1，N01）。
 *
 * 唯一事实来源：服务端环境变量。只返回布尔值，绝不返回密钥/Token。
 * Google 须同时配 GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET；
 * Telegram 须同时配 TELEGRAM_BOT_TOKEN + TELEGRAM_BOT_ID。
 *
 * 前台登录页与用户中心安全区直接读它决定按钮可用/禁用；
 * 后台 `/api/admin/auth/providers` 同样复用它（此前两处各写一份
 * 环境变量判断，易漂移）。
 *
 * 回调就绪门（2026-12-02 前端 P1）：`/api/auth/google/callback` 与
 * `/api/auth/telegram/callback` 目前返回 501（未接 Supabase Auth，
 * 见 docs/OAUTH.md），故即使环境变量已配齐，登录/绑定入口也必须
 * 下线——否则用户点进真实授权页后回调 501 死路。`getOAuthLoginStatus`
 * = 配置状态 AND 回调就绪；回调真正落地（code 换 token / hash 校验
 * 并建立会话）后再把 OAUTH_CALLBACK_READY 翻为 true，按钮自动恢复。
 * 配置展示（后台与账号安全区“已配置/未配置”文案）继续用
 * getOAuthProviderStatus，只反映环境变量，不代表可登录。
 */
export interface OAuthProviderStatus {
  google: boolean;
  telegram: boolean;
}

/** 回调已实现并可建立会话时才改为 true（见上）。 */
export const OAUTH_CALLBACK_READY = false;

export function getOAuthProviderStatus(
  env: Partial<Record<string, string | undefined>> = process.env,
): OAuthProviderStatus {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_ID),
  };
}

/**
 * 登录/绑定入口可用性：须同时满足“已配置”与“回调已实现”。
 * 回调未实现时一律 false，调用方不渲染授权入口，只显示“暂不可用”。
 */
export function getOAuthLoginStatus(
  env: Partial<Record<string, string | undefined>> = process.env,
): OAuthProviderStatus {
  const configured = getOAuthProviderStatus(env);
  return {
    google: configured.google && OAUTH_CALLBACK_READY,
    telegram: configured.telegram && OAUTH_CALLBACK_READY,
  };
}
