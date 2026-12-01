// 顶栏会话状态（Header 用）：只读社区会话，绝不碰管理端。
//  - 会话唯一来源：GET /api/auth/me（Cookie jb8-user），与 NotificationBell
//    的客户端 fetch 模式一致；服务端 layout 不读 cookies()，否则整
//    个 [locale] 布局强制动态渲染、丢掉 revalidate=60 缓存。
//  - 全部纯函数，可单元测试；未登录 / 异常一律返回 null，Header 回退
//    显示"登录"（失败时不阻塞顶栏，不闪错误）。
//  - 登录/退出都整页 reload（AuthForms / LogoutButton），Header 重新挂载
//    时再读一次，不需要跨组件的状态同步。

export interface HeaderUser {
  displayName: string;
  avatarUrl: string;
}

/** 账号显示名：display_name → 邮箱本地部分；两者都空返回 ""（调用方只画头像）。 */
export function accountLabel(user: Record<string, unknown>): string {
  const name = typeof user.display_name === "string" ? user.display_name.trim() : "";
  if (name) return name;
  const email = typeof user.email === "string" ? user.email.trim() : "";
  const at = email.indexOf("@");
  if (at > 0) return email.slice(0, at);
  return email;
}

/**
 * 从 /api/auth/me 的 JSON 里取出可展示的用户；未登录（ok !== true /
 * 401 体）或结构异常返回 null。display_name 为空时用邮箱本地部分兜底
 *（注册强制 display_name 非空，见 lib/user-auth.ts registerUser）。
 */
export function parseMeResponse(json: unknown): HeaderUser | null {
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;
  if (obj.ok !== true) return null;
  const data = obj.data;
  if (!data || typeof data !== "object") return null;
  const user = (data as Record<string, unknown>).user;
  if (!user || typeof user !== "object") return null;
  const u = user as Record<string, unknown>;
  const avatarUrl = typeof u.avatar_url === "string" ? u.avatar_url : "";
  return { displayName: accountLabel(u), avatarUrl };
}
