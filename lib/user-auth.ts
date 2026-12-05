/**
 * JB8.ai — 前台用户鉴权与通知（V3.8 P0-8，E 组）。
 *
 * - 邮箱密码注册/登录；Google / Telegram 登录入口暂不可用时禁用
 *   （见 app/api/auth/google/*、telegram/*，密钥由用户后面自己配置；此处绝不模拟成功）。
 * - 会话：Cookie 名 `jb8-user`，值是随机 token，
 *   `user_sessions.token_hash = sha256Hex(token)`，过期/吊销查 user_sessions 表。
 * - 密码存储：users 表只有 password_hash 列（migration-003 未加 salt 列），
 *   故存组合格式 `pbkdf2$v1$<saltB64>$<hashB64>`（PBKDF2-SHA256，见 lib/auth）。
 * - 通知类型：system 系统通知 / reply 评论回复 / moderation 审核结果 /
 *   ban 封禁通知 / demotion 降级通知；类型开关存在 Cookie `jb8-notif-prefs`
 *   （migration-003 没有用户偏好表；服务端按 Cookie 过滤列表与未读数。
 *   跨设备同步的偏好表需后续 migration，见 tests 注释与汇报）。
 * - 不发营销短信/邮件：本站只发站内通知。
 */
import { cookies, headers } from "next/headers";
import { hashPassword, sha256Hex, randomToken } from "./auth";
import { writeAudit } from "./audit";
import { newId, nowIso, type D1Like } from "./d1";
import type { AuthErrorCode } from "./auth-errors";
import {
  detectLocaleFromAcceptLanguage,
  getDictionary,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
} from "./i18n";

/**
 * 认证失败的返回形状（F 组 2026-11-26：错误码化）。
 * 旧版返回 `{ error: "<中文>" }`，路由曾把中文原样放进 error.message，
 * 非中文用户也看到中文（审计 B-04；tests/i18n-d-fallback.test.ts
 * “中文只出现在 zh 分支”断言锁定）。现返回稳定错误码 `{ code }`，
 * 路由按 Accept-Language 经 lib/auth-errors.ts 取本地化 message；
 * 客户端按码取 labels.errors 文案。错误码与文案见 lib/auth-errors.ts。
 */
export interface AuthFailure {
  code: AuthErrorCode;
  status?: number;
}

export const USER_COOKIE = "jb8-user";
export const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const NOTIF_PREFS_COOKIE = "jb8-notif-prefs";

export const NOTIF_TYPES = ["system", "reply", "moderation", "ban", "demotion"] as const;
export type NotifType = (typeof NOTIF_TYPES)[number];
export type NotifPrefs = Record<NotifType, boolean>;

export interface PublicUser {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  provider: string;
  status: string;
  created_at: string;
}

interface UserRow {
  id: string;
  provider: string;
  provider_id: string;
  email: string | null;
  display_name: string;
  status: string;
  password_hash: string;
  avatar_url: string;
  bio: string;
  created_at: string;
  updated_at: string;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email ?? "",
    display_name: row.display_name,
    avatar_url: row.avatar_url ?? "",
    bio: row.bio ?? "",
    provider: row.provider,
    status: row.status,
    created_at: row.created_at,
  };
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/** 密码强度：≥8 位且含字母与数字（与后台 _lib.strongPassword 同口径）。 */
export function strongPassword(s: string): boolean {
  return s.length >= 8 && /[A-Za-z]/.test(s) && /[0-9]/.test(s);
}

export async function parseJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = (await req.json()) as unknown;
    return b !== null && typeof b === "object" && !Array.isArray(b)
      ? (b as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function asStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function clientIp(req: Request): string {
  // Cloudflare Workers 下真实客户端 IP 在 cf-connecting-ip；旧实现只读
  // x-forwarded-for，该头在 Workers 下常为空，导致登录/注册 IP 记空、
  // IP 限流失真。优先 cf-connecting-ip，依次回退 x-forwarded-for 首项、
  // x-real-ip（与 app/api/admin/_lib.ts clientIp、lib/ads.ts 同款口径）。
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() ?? "";
  const xr = req.headers.get("x-real-ip")?.trim();
  if (xr) return xr;
  return "";
}

/* ---------------- 密码打包（salt 与 hash 合并存在 password_hash 列） ---------------- */

export async function packPassword(password: string): Promise<string> {
  const { hash, salt } = await hashPassword(password);
  return `pbkdf2$v1$${salt}$${hash}`;
}

export async function verifyPackedPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2" || parts[1] !== "v1") return false;
  const [, , salt, hash] = parts;
  const { hash: calc } = await hashPassword(password, salt);
  return calc === hash;
}

/* ---------------- 封禁 ---------------- */

/** 是否有未撤销、未过期的用户封禁。 */
export async function isUserBanned(db: D1Like, userId: string): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS x FROM user_bans WHERE user_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) LIMIT 1",
    )
    .bind(userId, nowIso())
    .first<{ x: number }>();
  return Boolean(row);
}

async function isIpBanned(db: D1Like, ipHash: string): Promise<boolean> {
  if (!ipHash) return false;
  const row = await db
    .prepare(
      "SELECT 1 AS x FROM ip_bans WHERE ip_hash = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) LIMIT 1",
    )
    .bind(ipHash, nowIso())
    .first<{ x: number }>();
  return Boolean(row);
}

/* ---------------- 通知本地化（D-01，C 组 2026-11-26） ---------------- */

/**
 * 系统通知的语言判定（V3.8 §4.1 同款优先级：显式传入 > Cookie
 * jb8-locale（用户手动选择）> Accept-Language（浏览器语言）> zh-CN）。
 * 显式 locale 参数供测试与后续路由传入；路由层目前不传，由本函数在
 * 服务端直接读 Cookie / 请求头。无任何信号时默认 zh-CN（与旧行为一致，
 * 也是现有 user-auth 测试的期望）；Accept-Language 存在但无法识别时
 * 按 lib/i18n 口径回退 en，绝不把中文通知发给非中文浏览器。
 * headers() 在单元测试的 next/headers mock 里不存在，用 typeof 守卫。
 */
export async function resolveUserLocale(explicit?: string): Promise<Locale> {
  if (explicit && isLocale(explicit)) return explicit;
  try {
    const store = await cookies();
    const saved = store.get(LOCALE_COOKIE)?.value;
    if (saved && isLocale(saved)) return saved;
  } catch {
    // Cookie 不可读时继续用浏览器语言判定。
  }
  try {
    const h = typeof headers === "function" ? await headers() : null;
    const al = h?.get("accept-language") ?? null;
    if (al) return detectLocaleFromAcceptLanguage(al);
  } catch {
    // 请求头不可读时用默认语言。
  }
  return "zh-CN";
}

export type NotifKind = "welcome" | "newSession" | "passwordChanged" | "deleteRequest";

/**
 * 系统通知文案按用户语言取词（方案 a：生成时按语言存标题/正文）。
 * 九语言正文在字典 notifications.*（docs/i18n-patch-c.json，待并入
 * locales/*.json）；此处只保留中/英两套 fallback 字面量（与全站
 * t(dict, key, fallback) 的既有约定一致），字典缺 key 时中文用户
 * 拿中文、英文及其他语言用户拿英文，永不向非中文用户漏中文。
 * 字典加载失败时同样走 fallback，不阻塞注册/登录/改密流程。
 */
export async function localizedNotifText(
  kind: NotifKind,
  locale: Locale,
): Promise<{ title: string; body: string }> {
  const keys: Record<NotifKind, { title: string; body: string }> = {
    welcome: { title: "welcomeTitle", body: "welcomeBody" },
    newSession: { title: "newSessionTitle", body: "newSessionBody" },
    passwordChanged: { title: "passwordChangedTitle", body: "passwordChangedBody" },
    deleteRequest: { title: "deleteRequestTitle", body: "deleteRequestBody" },
  };
  const fb: Record<NotifKind, { zh: { title: string; body: string }; en: { title: string; body: string } }> = {
    welcome: {
      zh: {
        title: "欢迎加入 JB8.ai",
        body: "你的账号已创建成功。可以在用户中心完善头像、昵称与简介。",
      },
      en: {
        title: "Welcome to JB8.ai",
        body: "Your account was created successfully. You can complete your avatar, nickname, and bio in the User Center.",
      },
    },
    newSession: {
      zh: {
        title: "新会话登录提醒",
        body: "你的账号刚刚在新会话中登录。如非本人操作，请及时修改密码并在用户中心撤销全部会话。",
      },
      en: {
        title: "New session sign-in alert",
        body: "Your account just signed in from a new session. If this wasn't you, change your password promptly and revoke all sessions in the User Center.",
      },
    },
    passwordChanged: {
      zh: {
        title: "密码已修改",
        body: "你的账号密码已修改，其他设备的登录会话已被撤销。如非本人操作请联系管理员。",
      },
      en: {
        title: "Password changed",
        body: "Your account password has been changed, and sign-in sessions on other devices have been revoked. If this wasn't you, please contact an administrator.",
      },
    },
    deleteRequest: {
      zh: {
        title: "账号注销申请已提交",
        body: "你的注销申请已提交，管理员审核后处理。处理完成前账号仍可正常使用；如需撤回请联系管理员。",
      },
      en: {
        title: "Account deletion request submitted",
        body: "Your deletion request has been submitted and will be reviewed by an administrator. Your account remains usable until the process is complete; contact an administrator if you need to withdraw it.",
      },
    },
  };
  const wantZh = locale.startsWith("zh");
  const fallback = wantZh ? fb[kind].zh : fb[kind].en;
  try {
    const dict = await getDictionary(locale);
    const group = (dict as Record<string, Record<string, string> | undefined>).notifications ?? {};
    const pick = (key: string, fbText: string): string => {
      const v = group[key];
      return typeof v === "string" && v ? v : fbText;
    };
    return {
      title: pick(keys[kind].title, fallback.title),
      body: pick(keys[kind].body, fallback.body),
    };
  } catch {
    return fallback;
  }
}

/* ---------------- 注册 ---------------- */

export async function registerUser(
  db: D1Like,
  input: { email: string; password: string; displayName: string },
  ipHash = "",
  locale?: string,
): Promise<{ user: PublicUser } | AuthFailure> {
  const email = input.email.toLowerCase().trim();
  const displayName = input.displayName.trim();
  if (!isEmail(email)) return { code: "INVALID_EMAIL" };
  if (!strongPassword(input.password)) return { code: "WEAK_PASSWORD" };
  if (!displayName || displayName.length > 30) return { code: "INVALID_DISPLAY_NAME" };
  if (ipHash && (await isIpBanned(db, ipHash))) return { code: "IP_BANNED_REGISTER" };
  const dup = await db
    .prepare("SELECT id FROM users WHERE provider = 'email' AND provider_id = ? LIMIT 1")
    .bind(email)
    .first<{ id: string }>();
  if (dup) return { code: "EMAIL_TAKEN" };
  const id = newId("user");
  const packed = await packPassword(input.password);
  await db
    .prepare(
      "INSERT INTO users (id, provider, provider_id, email, display_name, status, password_hash, avatar_url, bio, created_at, updated_at) VALUES (?, 'email', ?, ?, ?, 'active', ?, '', '', ?, ?)",
    )
    .bind(id, email, email, displayName, packed, nowIso(), nowIso())
    .run();
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  if (!row) return { code: "WRITE_FAILED" };
  // F2 G7：记录用户语言（users.locale，migration-032），供站内通知按
  // 用户语言生成标题/正文；列不存在的旧库静默跳过，不阻塞注册。
  const userLocale = await resolveUserLocale(locale);
  try {
    await db.prepare("UPDATE users SET locale = ? WHERE id = ?").bind(userLocale, id).run();
  } catch {
    // 忽略。
  }
  // 欢迎通知（站内通知；写入失败不阻塞注册）。文案按用户语言生成（D-01）。
  try {
    const text = await localizedNotifText("welcome", userLocale);
    await createNotification(db, {
      userId: id,
      type: "system",
      title: text.title,
      body: text.body,
      locale: userLocale,
    });
  } catch {
    // 忽略：通知表异常不应导致注册失败。
  }
  return { user: toPublicUser(row) };
}

/* ---------------- 登录限速 ---------------- */

const MAX_LOGIN_FAILURES = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const loginFailures = new Map<string, number[]>();

function loginFailKey(email: string, ip: string): string {
  return `${email.toLowerCase()}|${ip}`;
}

function recordLoginFailure(email: string, ip: string): void {
  const key = loginFailKey(email, ip);
  const now = Date.now();
  const list = (loginFailures.get(key) ?? []).filter((t) => now - t < LOGIN_WINDOW_MS);
  list.push(now);
  loginFailures.set(key, list);
}

function isLoginRateLimited(email: string, ip: string): boolean {
  const key = loginFailKey(email, ip);
  const now = Date.now();
  const list = (loginFailures.get(key) ?? []).filter((t) => now - t < LOGIN_WINDOW_MS);
  loginFailures.set(key, list);
  return list.length >= MAX_LOGIN_FAILURES;
}

/** 仅供测试重置登录限速计数。 */
export function resetLoginRateLimit(): void {
  loginFailures.clear();
}

/* ---------------- 会话 ---------------- */

export async function createUserSession(db: D1Like, userId: string): Promise<string> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + USER_SESSION_TTL_MS).toISOString();
  await db
    .prepare(
      "INSERT INTO user_sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(newId("usess"), userId, tokenHash, expires, nowIso())
    .run();
  return token;
}

export async function loginUser(
  db: D1Like,
  input: { email: string; password: string; ip: string; ua: string; locale?: string },
): Promise<{ user: PublicUser; token: string } | AuthFailure> {
  const email = input.email.toLowerCase().trim();
  if (!email || !input.password) return { code: "MISSING_CREDENTIALS" };
  if (isLoginRateLimited(email, input.ip)) {
    return { code: "RATE_LIMITED", status: 429 };
  }
  const ipHash = input.ip ? await sha256Hex(input.ip) : "";
  if (ipHash && (await isIpBanned(db, ipHash))) {
    return { code: "IP_BANNED_LOGIN", status: 403 };
  }
  const row = await db
    .prepare("SELECT * FROM users WHERE provider = 'email' AND provider_id = ? LIMIT 1")
    .bind(email)
    .first<UserRow>();
  // 统一报错，不泄露账号是否存在；失败计入限速。
  if (!row || row.status !== "active" || !row.password_hash) {
    recordLoginFailure(email, input.ip);
    return { code: "INVALID_CREDENTIALS", status: 401 };
  }
  if (await isUserBanned(db, row.id)) {
    return { code: "ACCOUNT_BANNED", status: 403 };
  }
  if (!(await verifyPackedPassword(input.password, row.password_hash))) {
    recordLoginFailure(email, input.ip);
    return { code: "INVALID_CREDENTIALS", status: 401 };
  }
  loginFailures.delete(loginFailKey(email, input.ip));
  // 异常登录告警：用户有过历史会话、但当前没有任何有效会话
  // （长期未登录后重新登录），发一条站内提醒。user_sessions 表没有 IP/UA 列，
  // 无法做设备指纹比对——该缺口见汇报，需后续 migration 补 ip/user_agent 列。
  const prior = await db
    .prepare("SELECT COUNT(*) AS n FROM user_sessions WHERE user_id = ?")
    .bind(row.id)
    .first<{ n: number }>();
  const valid = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?",
    )
    .bind(row.id, nowIso())
    .first<{ n: number }>();
  const token = await createUserSession(db, row.id);
  // F2 G7：登录时刷新用户语言记录（最近一次语言，供通知本地化用）。
  try {
    await db.prepare("UPDATE users SET locale = ? WHERE id = ?").bind(await resolveUserLocale(input.locale), row.id).run();
  } catch {
    // 旧库无 locale 列：忽略，不阻塞登录。
  }
  if ((prior?.n ?? 0) > 0 && (valid?.n ?? 0) === 0) {
    try {
      const text = await localizedNotifText("newSession", await resolveUserLocale(input.locale));
      await createNotification(db, {
        userId: row.id,
        type: "system",
        title: text.title,
        body: text.body,
        locale: await resolveUserLocale(input.locale),
      });
    } catch {
      // 忽略：通知失败不阻塞登录。
    }
  }
  return { user: toPublicUser(row), token };
}

export interface SessionUser {
  user: PublicUser;
  sessionId: string;
}

/** 读 Cookie 会话 → 用户；过期、吊销、禁用、封禁均返回 null。
 * 注意：cookies() 必须不经任何 .catch 直接 await——它在静态预渲染时抛
 * 出的动态中断错误（DynamicServerError）只有原样传到 Suspense 边界时，
 * React 才会把它识别为动态内容；一旦被 .catch 接住（哪怕在 .catch 里
 * 重抛），边界都会渲染 DYNAMIC_SERVER_USAGE 错误模板、整页 500。
 * （2026-12-03 详情页 500 复验结论：.catch(() => null) 吞中断错误致
 * "Page changed from static to dynamic" 500；改重抛后仍 500，
 * 因重抛不被识别；唯有不接 catch、直接传播才生效。）
 * D1 读数失败（getUserByToken 抛错）仍在这里 catch 成 null、按未登录
 * 处理，绝不让页面 500；该 catch 只包 D1 调用，不包 cookies()。 */
export async function getCurrentUser(db: D1Like): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(USER_COOKIE)?.value;
  if (!token) return null;
  return getUserByToken(db, token).catch(() => null);
}

export async function getUserByToken(db: D1Like, token: string): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const sess = await db
    .prepare("SELECT id, user_id, expires_at, revoked_at FROM user_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>();
  if (!sess || sess.revoked_at) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) return null;
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(sess.user_id).first<UserRow>();
  if (!row || row.status !== "active") return null;
  if (await isUserBanned(db, row.id)) return null;
  return { user: toPublicUser(row), sessionId: sess.id };
}

/**
 * 前台用户会话（jb8-user Cookie）——2026-12-05 趣社区下架阶段 1 从
 * lib/community.ts 迁入（原 getSessionUser，按原语义逐行搬运、行为不变）。
 * 与 lib/auth.ts 的管理员版 getSessionUser 同名不同模块，不要混用。
 * 原语义（保留）：会话须存在、未吊销、未过期；用户须存在且 status !=
 * "disabled"；不查封禁——封禁由各调用方另调 isUserBanned 判 403
 * （社区发帖路由即如此；若此处查封禁，封禁用户会由 403 变 401，
 * tests/community.test.ts 封禁用例锁定 403）。与 lib/user-auth.ts 的
 * getCurrentUser 不同（后者要求 status = "active" 且未封禁），两者并存
 * 至阶段 2 社区路由删除。
 */
export interface SessionCommunityUser {
  id: string;
  email: string;
  displayName: string;
  status: string;
}

export async function getSessionUser(db: D1Like): Promise<SessionCommunityUser | null> {
  const store = await cookies();
  const token = store.get(USER_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const sess = await db
    .prepare("SELECT user_id, expires_at, revoked_at FROM user_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: string; revoked_at: string | null }>();
  if (!sess || sess.revoked_at) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) return null;
  const user = await db
    .prepare("SELECT id, email, display_name, status FROM users WHERE id = ?")
    .bind(sess.user_id)
    .first<{ id: string; email: string | null; display_name: string; status: string }>();
  if (!user || user.status === "disabled") return null;
  return {
    id: user.id,
    email: user.email ?? "",
    displayName: user.display_name || user.email || "User",
    status: user.status,
  };
}

/** 路由守卫：未登录返回 { code, status }，调用方直接 return fail(...)。 */
export async function requireUser(
  db: D1Like,
): Promise<SessionUser | AuthFailure> {
  const s = await getCurrentUser(db);
  if (!s) return { code: "UNAUTHENTICATED", status: 401 };
  return s;
}

export async function revokeSessionByToken(db: D1Like, token: string): Promise<void> {
  const tokenHash = await sha256Hex(token);
  await db
    .prepare("UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
    .bind(nowIso(), tokenHash)
    .run();
}

export async function revokeSessionById(db: D1Like, userId: string, sessionId: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE user_sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
    .bind(nowIso(), sessionId, userId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** 吊销某用户全部会话（封禁、改密时用；exceptTokenHash 可保留当前会话）。
 * 返回实际吊销条数（2026-12-05 阶段 1：原 lib/community.ts 版返回计数，
 * 迁入时保留该约定，供封禁接口记审计/回显）。 */
export async function revokeAllUserSessions(
  db: D1Like,
  userId: string,
  exceptTokenHash?: string,
): Promise<number> {
  const r = exceptTokenHash
    ? await db
        .prepare("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND token_hash != ?")
        .bind(nowIso(), userId, exceptTokenHash)
        .run()
    : await db
        .prepare("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
        .bind(nowIso(), userId)
        .run();
  return r.meta?.changes ?? 0;
}

export interface UserSessionRow {
  id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  current: boolean;
}

export async function listUserSessions(db: D1Like, userId: string, currentSessionId: string): Promise<UserSessionRow[]> {
  const { results } = await db
    .prepare("SELECT id, created_at, expires_at, revoked_at FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .bind(userId)
    .all<{ id: string; created_at: string; expires_at: string; revoked_at: string | null }>();
  return results.map((r) => ({ ...r, current: r.id === currentSessionId }));
}

/* ---------------- 资料 / 密码 / 注销 ---------------- */

export async function updateProfile(
  db: D1Like,
  userId: string,
  input: { display_name?: string; avatar_url?: string; bio?: string },
): Promise<{ user: PublicUser } | AuthFailure> {
  const patch: { display_name?: string; avatar_url?: string; bio?: string } = {};
  if (input.display_name !== undefined) {
    const name = input.display_name.trim();
    if (!name || name.length > 30) return { code: "INVALID_DISPLAY_NAME" };
    patch.display_name = name;
  }
  if (input.avatar_url !== undefined) {
    const url = input.avatar_url.trim();
    if (url) {
      try {
        const u = new URL(url);
        if (u.protocol !== "http:" && u.protocol !== "https:") return { code: "INVALID_AVATAR_URL" };
      } catch {
        return { code: "INVALID_AVATAR_URL" };
      }
    }
    patch.avatar_url = url;
  }
  if (input.bio !== undefined) {
    if (input.bio.length > 500) return { code: "BIO_TOO_LONG" };
    patch.bio = input.bio;
  }
  if (Object.keys(patch).length === 0) return { code: "NOTHING_TO_UPDATE" };
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    sets.push(`${k} = ?`);
    args.push(v);
  }
  sets.push("updated_at = ?");
  args.push(nowIso(), userId);
  await db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).bind(...args).run();
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>();
  if (!row) return { code: "USER_NOT_FOUND" };
  return { user: toPublicUser(row) };
}

export async function changePassword(
  db: D1Like,
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentToken?: string,
  locale?: string,
): Promise<{ ok: true } | AuthFailure> {
  if (!strongPassword(newPassword)) return { code: "WEAK_PASSWORD" };
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>();
  if (!row) return { code: "USER_NOT_FOUND" };
  if (!row.password_hash || !(await verifyPackedPassword(currentPassword, row.password_hash))) {
    return { code: "WRONG_CURRENT_PASSWORD" };
  }
  const packed = await packPassword(newPassword);
  await db
    .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
    .bind(packed, nowIso(), userId)
    .run();
  // 改密后吊销其他全部会话（保留当前会话）；并记审计、发通知。
  const exceptHash = currentToken ? await sha256Hex(currentToken) : undefined;
  await revokeAllUserSessions(db, userId, exceptHash);
  try {
    await writeAudit(db, { id: row.id, email: row.email ?? "" }, "user.password_change", "users", row.id, null, { changed: true });
  } catch {
    // 忽略：审计失败不阻塞改密。
  }
  try {
    const userLocale = await resolveUserLocale(locale);
    const text = await localizedNotifText("passwordChanged", userLocale);
    await createNotification(db, {
      userId,
      type: "system",
      title: text.title,
      body: text.body,
      locale: userLocale,
    });
  } catch {
    // 忽略。
  }
  return { ok: true };
}

/**
 * 账号注销申请：不直接删号（需管理员处理，避免误删与纠纷）。
 * 处理方式：写审计日志 + 写注销申请受理表 account_deletion_requests
 *（F2 N16，migration-032；管理员在“用户与登录 → 注销申请”受理）
 * + 给用户发受理通知。处理完成前账号仍可正常使用。
 * 申请表写入失败不阻塞申请本身（审计日志仍是兜底受理线索）。
 */
export async function requestAccountDeletion(
  db: D1Like,
  user: PublicUser,
  reason: string,
  locale?: string,
): Promise<{ ok: true }> {
  const r = reason.trim().slice(0, 500);
  try {
    await writeAudit(db, { id: user.id, email: user.email }, "user.delete_request", "users", user.id, null, { reason: r });
  } catch {
    // 忽略。
  }
  try {
    await db
      .prepare(
        "INSERT INTO account_deletion_requests (id, user_id, email, reason, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
      )
      .bind(newId("adr"), user.id, user.email ?? "", r, nowIso())
      .run();
  } catch {
    // 旧库无申请表：忽略，审计日志仍可受理。
  }
  try {
    const userLocale = await resolveUserLocale(locale);
    const text = await localizedNotifText("deleteRequest", userLocale);
    await createNotification(db, {
      userId: user.id,
      type: "system",
      title: text.title,
      body: text.body,
      locale: userLocale,
    });
  } catch {
    // 忽略。
  }
  return { ok: true };
}

/* ---------------- 通知 ---------------- */

export async function createNotification(
  db: D1Like,
  input: { userId: string; type: NotifType | string; title: string; body?: string; link?: string; locale?: string },
): Promise<string> {
  const id = newId("notif");
  const locale = input.locale && isLocale(input.locale) ? input.locale : "";
  try {
    await db
      .prepare(
        "INSERT INTO notifications (id, user_id, type, title, body, link, locale, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)",
      )
      .bind(id, input.userId, input.type, input.title, input.body ?? "", input.link ?? "", locale, nowIso())
      .run();
  } catch {
    // 旧库无 locale 列：回退无列写入。
    await db
      .prepare(
        "INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
      )
      .bind(id, input.userId, input.type, input.title, input.body ?? "", input.link ?? "", nowIso())
      .run();
  }
  return id;
}

export function defaultNotifPrefs(): NotifPrefs {
  return { system: true, reply: true, moderation: true, ban: true, demotion: true };
}

export function parseNotifPrefs(raw: string | undefined | null): NotifPrefs {
  const prefs = defaultNotifPrefs();
  if (!raw) return prefs;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    for (const t of NOTIF_TYPES) {
      if (typeof parsed[t] === "boolean") prefs[t] = parsed[t];
    }
  } catch {
    // Cookie 解析失败时用默认全开。
  }
  return prefs;
}

export function enabledNotifTypes(prefs: NotifPrefs): NotifType[] {
  return NOTIF_TYPES.filter((t) => prefs[t]);
}

export async function countUnread(db: D1Like, userId: string, prefs: NotifPrefs): Promise<number> {
  const types = enabledNotifTypes(prefs);
  if (types.length === 0) return 0;
  const placeholders = types.map(() => "?").join(",");
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0 AND type IN (${placeholders})`)
    .bind(userId, ...types)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function listNotifications(
  db: D1Like,
  userId: string,
  opts: { page: number; limit: number; type?: string; unreadOnly?: boolean; prefs: NotifPrefs },
): Promise<{ items: Array<Record<string, unknown>>; total: number; unread: number }> {
  const types = opts.type && (NOTIF_TYPES as readonly string[]).includes(opts.type)
    ? [opts.type]
    : enabledNotifTypes(opts.prefs);
  if (types.length === 0) return { items: [], total: 0, unread: 0 };
  const placeholders = types.map(() => "?").join(",");
  const conds = [`user_id = ?`, `type IN (${placeholders})`];
  const args: unknown[] = [userId, ...types];
  if (opts.unreadOnly) conds.push("is_read = 0");
  const where = `WHERE ${conds.join(" AND ")}`;
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM notifications ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const offset = (opts.page - 1) * opts.limit;
  const { results } = await db
    .prepare(
      `SELECT id, user_id, type, title, body, link, is_read, created_at FROM notifications ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, opts.limit, offset)
    .all<Record<string, unknown>>();
  const unread = await countUnread(db, userId, opts.prefs);
  return { items: results, total: totalRow?.n ?? 0, unread };
}

export async function markNotificationRead(db: D1Like, userId: string, id: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ? AND is_read = 0")
    .bind(id, userId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

export async function markAllNotificationsRead(db: D1Like, userId: string): Promise<number> {
  const r = await db
    .prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0")
    .bind(userId)
    .run();
  return r.meta?.changes ?? 0;
}

/* ---------------- 我的内容（用户中心） ---------------- */

/**
 * 我的评分（用户中心保留部分）。
 * 2026-12-05 趣社区下架阶段 1：我的帖子 / 评论 / 点赞过的帖子三段查询
 * （community_posts / community_comments / community_likes）已删除，
 * 账户页对应区段同步移除；只留与社区无关的“我的评分”。
 * 诚实说明（保留原注释）：platform_reviews 只有 user_label（昵称）无 user_id，
 * 按当前昵称匹配；改名后历史评分不再关联——需后续 migration 补 user_id 列。
 * 浏览历史：migration-003 没有浏览历史表；用户中心用 localStorage
 * 客户端历史组件展示（见 account/client.tsx），服务端不编造。
 */
export async function getMyContent(db: D1Like, userId: string, displayName: string) {
  const ratings = await db
    .prepare(
      "SELECT id, platform_slug, rating, body, status, created_at FROM platform_reviews WHERE user_label = ? ORDER BY created_at DESC LIMIT 20",
    )
    .bind(displayName)
    .all<Record<string, unknown>>()
    .then((r) => r.results)
    .catch(() => []);
  return {
    ratings,
  };
}
