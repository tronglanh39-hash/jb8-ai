/**
 * JB8.ai — 管理员鉴权（D1 + WebCrypto PBKDF2 + 会话 Token）。
 *
 * - 密码绝不明文存储：PBKDF2-SHA256，100000 次迭代，随机 16 字节盐（兼容 Cloudflare Workers WebCrypto 上限）。
 * - 会话：64 字节随机 Token，只存 SHA-256 哈希到 admin_sessions，Cookie 为
 *   HttpOnly / Secure / SameSite=Lax，7 天过期。
 * - 角色：super_admin（全部）/ operator（平台、趣站、广告、社区、内容）/
 *   ad_operator（广告与报表）/ editor（趣站、公告、多语言）/ analyst（只读报表）。
 * - 首个超级管理员用 /admin/setup 首次建号流程创建：仅当 admin_users 为空时
 *   开放，创建后入口自动关闭。无任何写死默认密码。
 */
import { cookies } from "next/headers";
import { getDb, newId, nowIso, type D1Like } from "./d1";
import { ROLE_PERMISSIONS, type AdminRole } from "./role-permissions";

export type { AdminRole };
export { ROLE_PERMISSIONS };

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: AdminRole;
  status: string;
  created_at: string;
  last_login_at: string | null;
}

const SESSION_COOKIE = "jb8_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function hashPassword(password: string, saltB64?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  // 注意：Cloudflare Workers 的 WebCrypto PBKDF2 上限为 100000 次迭代
  // （超过会抛 NotSupportedError），故取上限 100000 次。
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as BufferSource, iterations: 100000, hash: "SHA-256" }, key, 256);
  return { hash: b64(new Uint8Array(bits)), salt: b64(salt) };
}

export async function verifyPassword(password: string, saltB64: string, hashB64: string): Promise<boolean> {
  const { hash } = await hashPassword(password, saltB64);
  return hash === hashB64;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(): string {
  return b64(crypto.getRandomValues(new Uint8Array(48))).replace(/[^A-Za-z0-9]/g, "").slice(0, 64);
}

export async function createSession(db: D1Like, userId: string, ip: string | null, ua: string | null): Promise<string> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db
    .prepare("INSERT INTO admin_sessions (id, user_id, token_hash, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId("sess"), userId, tokenHash, expires, ip ?? "", ua ?? "")
    .run();
  return token;
}

export async function getSessionUser(db: D1Like, token: string | null | undefined): Promise<AdminUser | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const sess = await db
    .prepare("SELECT user_id, expires_at FROM admin_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: string }>();
  if (!sess || new Date(sess.expires_at).getTime() < Date.now()) return null;
  const user = await db
    .prepare("SELECT id, email, display_name, role, status, created_at, last_login_at FROM admin_users WHERE id = ? AND status = 'active'")
    .bind(sess.user_id)
    .first<AdminUser>();
  return user;
}

export async function requireAdmin(permission?: string): Promise<{ db: D1Like; user: AdminUser } | { error: string; status: number }> {
  const db = getDb();
  if (!db) return { error: "数据库未接通", status: 503 };
  const store = await cookies();
  const user = await getSessionUser(db, store.get(SESSION_COOKIE)?.value);
  if (!user) return { error: "未登录", status: 401 };
  if (permission) {
    const perms = ROLE_PERMISSIONS[user.role] ?? [];
    if (!perms.includes("*") && !perms.includes(permission) && !perms.includes(`${permission}:read`)) {
      return { error: "无权操作该模块", status: 403 };
    }
  }
  return { db, user };
}

export async function verifyAdminPassword(
  db: D1Like,
  email: string,
  password: string,
): Promise<
  | { user: AdminUser; row: { id: string; email: string; display_name: string; role: AdminRole; status: string; created_at: string; last_login_at: string | null } }
  | { error: string }
> {
  const row = await db
    .prepare("SELECT id, email, display_name, role, status, password_hash, password_salt, created_at, last_login_at FROM admin_users WHERE email = ?")
    .bind(email.toLowerCase().trim())
    .first<{ id: string; email: string; display_name: string; role: AdminRole; status: string; password_hash: string; password_salt: string; created_at: string; last_login_at: string | null }>();
  if (!row || row.status !== "active") return { error: "账号或密码错误" };
  if (!(await verifyPassword(password, row.password_salt, row.password_hash))) return { error: "账号或密码错误" };
  return { user: { id: row.id, email: row.email, display_name: row.display_name, role: row.role, status: row.status, created_at: row.created_at, last_login_at: row.last_login_at }, row };
}

export async function loginAdmin(db: D1Like, email: string, password: string, ip: string | null, ua: string | null): Promise<{ user: AdminUser; token: string } | { error: string }> {
  const v = await verifyAdminPassword(db, email, password);
  if ("error" in v) return { error: v.error };
  const token = await createSession(db, v.user.id, ip, ua);
  await db.prepare("UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), v.user.id).run();
  return { user: v.user, token };
}

export { SESSION_COOKIE, SESSION_TTL_MS };
