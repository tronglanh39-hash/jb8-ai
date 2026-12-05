/**
 * JB8.ai — 管理员 TOTP MFA（B 轮，2026-11-28）。
 *
 * 纯 WebCrypto 实现，不引入 otplib 等依赖：
 * - TOTP：HMAC-SHA1、30 秒步长、验证时 ±1 步长容差、RFC 4648 base32。
 * - TOTP 密钥：AES-GCM 加密后才存 D1，密钥来自服务端环境变量
 *   MFA_ENCRYPTION_KEY（32 字节 base64）。生产缺失该变量时绑定接口
 *   返回 503，绝不静默降级为明文存储；仅本地开发（NODE_ENV !=
 *   'production'）允许固定测试密钥兜底，且每次使用都会 console.warn
 *   明确标注“仅限开发”——该兜底密钥绝不可用于生产。
 * - 恢复码：10 个一次性码，只存 SHA-256 哈希；明文只在生成当次返回。
 * - 挑战 token：登录第二步用的短期单次 token，存 SHA-256 哈希到
 *   admin_mfa_challenges，15 分钟过期，用后立即标记 used_at。
 * - 登录限流：admin_login_attempts 记失败次数，同一邮箱 + 同一 IP
 *   5 分钟内 5 次失败后锁定 15 分钟；计数失败不阻塞登录（best-effort）。
 *
 * 密钥 / TOTP 码 / 恢复码明文绝不记日志、不进审计详情。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isMissingColumnError, newId, nowIso, type D1Like } from "./d1";

export const MFA_TOTP_STEP_SECONDS = 30;
export const MFA_TOTP_WINDOW = 1;
export const MFA_CHALLENGE_TTL_MS = 15 * 60 * 1000;
export const MFA_PENDING_TTL_MS = 10 * 60 * 1000;
export const MFA_RECOVERY_CODE_COUNT = 10;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_FAIL_WINDOW_MS = 5 * 60 * 1000;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

/* ---------------- base32（RFC 4648，无填充也可解） ---------------- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Uint8Array {
  const s = input.trim().replace(/=+$/g, "").replace(/[\s-]/g, "").toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of s) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("base32 格式错误");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/* ---------------- 杂项：随机串、SHA-256 ---------------- */

export function randomTokenString(bytes = 48): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  let s = "";
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------- TOTP ---------------- */

export function generateTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}

export function buildOtpAuthUrl(secret: string, account: string, issuer = "JB8.ai"): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${MFA_TOTP_STEP_SECONDS}`;
}

async function hmacSha1(key: Uint8Array, msg: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg as BufferSource);
  return new Uint8Array(sig);
}

export async function totpCode(secret: string, timeMs: number = Date.now(), stepSeconds: number = MFA_TOTP_STEP_SECONDS): Promise<string> {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const hmac = await hmacSha1(key, msg);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export async function verifyTotp(secret: string, code: string, timeMs: number = Date.now(), window = MFA_TOTP_WINDOW): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  for (let d = -window; d <= window; d++) {
    const expect = await totpCode(secret, timeMs + d * MFA_TOTP_STEP_SECONDS * 1000);
    if (expect === code) return true;
  }
  return false;
}

/* ---------------- 密钥加密（AES-GCM，MFA_ENCRYPTION_KEY） ---------------- */

export type MfaKeyStatus = "env" | "dev-fallback" | "missing" | "invalid";

export function readMfaKeyEnv(): string | undefined {
  try {
    const ctx = getCloudflareContext();
    const v = (ctx.env as unknown as Record<string, unknown> | undefined)?.MFA_ENCRYPTION_KEY;
    if (typeof v === "string" && v) return v;
  } catch {
    // 非 Workers 环境（如本地 next dev / Vitest）走 process.env。
  }
  const v = process.env.MFA_ENCRYPTION_KEY;
  return v ? v : undefined;
}

function b64ToBytes(s: string): Uint8Array | null {
  try {
    const bin = atob(s.trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

let devFallbackWarned = false;

/** 解析加密密钥。生产缺失/非法时返回 null（调用方须返回 503，绝不明文存）。 */
export async function resolveMfaKey(): Promise<{ key: Uint8Array | null; status: MfaKeyStatus }> {
  const raw = readMfaKeyEnv();
  if (raw) {
    const bytes = b64ToBytes(raw);
    if (bytes && bytes.length === 32) return { key: bytes, status: "env" };
    return { key: null, status: "invalid" };
  }
  if (process.env.NODE_ENV === "production") return { key: null, status: "missing" };
  // 仅限本地开发的固定测试密钥（生产不可用，见文件头注释）。
  if (!devFallbackWarned) {
    devFallbackWarned = true;
    console.warn("[mfa] MFA_ENCRYPTION_KEY 未配置，使用固定开发测试密钥加密 TOTP 密钥——仅限本地开发，生产必须配置真实密钥。");
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("jb8-ai-mfa-dev-only-do-not-use-in-production"));
  return { key: new Uint8Array(digest), status: "dev-fallback" };
}

export async function encryptTotpSecret(secret: string, keyBytes: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(secret));
  const combined = new Uint8Array(iv.length + ct.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ct), iv.length);
  return `v1.${bytesToB64(combined)}`;
}

export async function decryptTotpSecret(enc: string, keyBytes: Uint8Array): Promise<string> {
  if (!enc.startsWith("v1.")) throw new Error("MFA 密钥密文格式错误");
  const combined = b64ToBytes(enc.slice(3));
  if (!combined || combined.length <= 12) throw new Error("MFA 密钥密文格式错误");
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: combined.slice(0, 12) as BufferSource },
    key,
    combined.slice(12) as BufferSource,
  );
  return new TextDecoder().decode(pt);
}

/* ---------------- 恢复码 ---------------- */

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRecoveryCodes(count: number = MFA_RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const rand = crypto.getRandomValues(new Uint8Array(10));
    const part = (off: number) => Array.from({ length: 5 }, (_, j) => RECOVERY_ALPHABET[rand[off + j] % RECOVERY_ALPHABET.length]).join("");
    codes.push(`${part(0)}-${part(5)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().replace(/[\s-]/g, "").toUpperCase();
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return sha256Hex(`jb8-mfa-recovery:${normalizeRecoveryCode(code)}`);
}

export async function hashRecoveryCodes(codes: string[]): Promise<string[]> {
  return Promise.all(codes.map((c) => hashRecoveryCode(c)));
}

/** 在哈希数组里匹配恢复码；命中返回去掉该哈希后的新数组（一次性失效）。 */
export async function consumeRecoveryCode(code: string, hashes: string[]): Promise<{ matched: boolean; remaining: string[] }> {
  const h = await hashRecoveryCode(code);
  const idx = hashes.indexOf(h);
  if (idx < 0) return { matched: false, remaining: hashes };
  const remaining = hashes.slice();
  remaining.splice(idx, 1);
  return { matched: true, remaining };
}

export function parseRecoveryHashes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/* ---------------- MFA 行读写（admin_users 上的 MFA 列） ---------------- */

export interface MfaRow {
  mfa_enabled: number;
  mfa_secret_enc: string;
  mfa_recovery_hashes: string;
  mfa_enabled_at: string | null;
  mfa_pending_secret_enc: string;
  mfa_pending_expires_at: string | null;
}

const MFA_SELECT =
  "mfa_enabled, mfa_secret_enc, mfa_recovery_hashes, mfa_enabled_at, mfa_pending_secret_enc, mfa_pending_expires_at";

/**
 * 读某账号的 MFA 状态。迁移 043 未应用的旧库（缺列）返回 null——调用方
 * 按“未启用 MFA”处理，登录流程与现在完全一致，绝不因缺列锁死。
 */
export async function getMfaRow(db: D1Like, userId: string): Promise<MfaRow | null> {
  try {
    const row = await db
      .prepare(`SELECT ${MFA_SELECT} FROM admin_users WHERE id = ?`)
      .bind(userId)
      .first<MfaRow>();
    if (!row) return null;
    return {
      mfa_enabled: Number(row.mfa_enabled ?? 0),
      mfa_secret_enc: String(row.mfa_secret_enc ?? ""),
      mfa_recovery_hashes: String(row.mfa_recovery_hashes ?? "[]"),
      mfa_enabled_at: row.mfa_enabled_at ?? null,
      mfa_pending_secret_enc: String(row.mfa_pending_secret_enc ?? ""),
      mfa_pending_expires_at: row.mfa_pending_expires_at ?? null,
    };
  } catch (e) {
    if (isMissingColumnError(e)) return null;
    throw e;
  }
}

/**
 * 超级管理员是否须强制绑定 MFA（2026-12-02 起）：角色为 super_admin 且
 * 尚未启用 MFA 时为 true。迁移 043 未应用（mfa 为 null）时返回 false，
 * 绝不因缺列锁死登录，与 getMfaRow 的容错口径一致。
 */
export function mfaSetupRequiredFor(role: string, mfa: MfaRow | null): boolean {
  if (role !== "super_admin") return false;
  if (mfa === null) return false;
  return !(mfa.mfa_enabled === 1 && mfa.mfa_secret_enc);
}

export async function setMfaFields(db: D1Like, userId: string, fields: Partial<Record<keyof MfaRow, string | number | null>>): Promise<void> {
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const sets = keys.map((k) => `${k} = ?`).join(", ");
  await db
    .prepare(`UPDATE admin_users SET ${sets}, updated_at = ? WHERE id = ?`)
    .bind(...keys.map((k) => fields[k as keyof MfaRow] ?? null), nowIso(), userId)
    .run();
}

/** 清除某账号全部 MFA 状态（解绑 / 超级管理员撤销后恢复仅密码登录）。 */
export async function clearMfa(db: D1Like, userId: string): Promise<void> {
  await setMfaFields(db, userId, {
    mfa_enabled: 0,
    mfa_secret_enc: "",
    mfa_recovery_hashes: "[]",
    mfa_enabled_at: null,
    mfa_pending_secret_enc: "",
    mfa_pending_expires_at: null,
  });
}

/* ---------------- 登录第二步挑战 token ---------------- */

export async function createMfaChallenge(db: D1Like, userId: string, ip: string | null): Promise<string> {
  const token = randomTokenString(48);
  const expires = new Date(Date.now() + MFA_CHALLENGE_TTL_MS).toISOString();
  await db
    .prepare("INSERT INTO admin_mfa_challenges (id, user_id, token_hash, expires_at, ip) VALUES (?, ?, ?, ?, ?)")
    .bind(newId("mfa"), userId, await sha256Hex(token), expires, ip ?? "")
    .run();
  return token;
}

export type ChallengeResult =
  | { ok: true; id: string; userId: string; ip: string }
  | { ok: false; error: "MFA_TOKEN_INVALID" | "MFA_TOKEN_EXPIRED" | "MFA_TOKEN_USED" };

/**
 * 查挑战 token（不标记已用）：验证码错误时不烧掉 token，用户可重试，
 * 靠登录限流防暴力破解；验证码通过后调用方须立即 markChallengeUsed。
 */
export async function getMfaChallenge(db: D1Like, token: string): Promise<ChallengeResult> {
  if (!token) return { ok: false, error: "MFA_TOKEN_INVALID" };
  const row = await db
    .prepare("SELECT id, user_id, expires_at, used_at, ip FROM admin_mfa_challenges WHERE token_hash = ?")
    .bind(await sha256Hex(token))
    .first<{ id: string; user_id: string; expires_at: string; used_at: string | null; ip: string }>();
  if (!row) return { ok: false, error: "MFA_TOKEN_INVALID" };
  if (row.used_at) return { ok: false, error: "MFA_TOKEN_USED" };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false, error: "MFA_TOKEN_EXPIRED" };
  return { ok: true, id: row.id, userId: row.user_id, ip: row.ip ?? "" };
}

/** 原子标记挑战已用：并发重放时只有一行能抢到 used_at IS NULL。 */
export async function markChallengeUsed(db: D1Like, challengeId: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE admin_mfa_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL")
    .bind(nowIso(), challengeId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** 查 + 立即标记已用（单次使用；验证码错误也会烧掉 token，登录第二步不用此函数）。 */
export async function consumeMfaChallenge(db: D1Like, token: string): Promise<ChallengeResult> {
  const c = await getMfaChallenge(db, token);
  if (!c.ok) return c;
  if (!(await markChallengeUsed(db, c.id))) return { ok: false, error: "MFA_TOKEN_USED" };
  return c;
}

/* ---------------- 登录限流（D1 持久化，best-effort） ---------------- */

export async function recordLoginAttempt(db: D1Like, email: string, ip: string, success: boolean): Promise<void> {
  try {
    await db
      .prepare("INSERT INTO admin_login_attempts (id, email, ip, success, attempted_at) VALUES (?, ?, ?, ?, ?)")
      .bind(newId("att"), email.toLowerCase().trim(), ip ?? "", success ? 1 : 0, nowIso())
      .run();
  } catch {
    // 限流计数失败不阻塞登录（best-effort；表未建/迁移未应用时亦然）。
  }
}

export interface LockState {
  locked: boolean;
  retryAfterSeconds: number;
  failures: number;
}

export async function getLoginLockState(db: D1Like, email: string, ip: string): Promise<LockState> {
  try {
    const since = new Date(Date.now() - LOGIN_FAIL_WINDOW_MS).toISOString();
    const rows = await db
      .prepare(
        "SELECT attempted_at FROM admin_login_attempts WHERE email = ? AND ip = ? AND success = 0 AND attempted_at >= ? ORDER BY attempted_at DESC LIMIT ?",
      )
      .bind(email.toLowerCase().trim(), ip ?? "", since, LOGIN_MAX_FAILURES)
      .all<{ attempted_at: string }>();
    const failures = rows.results.length;
    if (failures < LOGIN_MAX_FAILURES) return { locked: false, retryAfterSeconds: 0, failures };
    const latest = new Date(rows.results[0].attempted_at).getTime();
    const unlockAt = latest + LOGIN_LOCK_MS;
    const remainMs = unlockAt - Date.now();
    if (remainMs <= 0) return { locked: false, retryAfterSeconds: 0, failures };
    return { locked: true, retryAfterSeconds: Math.ceil(remainMs / 1000), failures };
  } catch {
    // 读不到限流表时不锁死登录。
    return { locked: false, retryAfterSeconds: 0, failures: 0 };
  }
}

/** 撤销某管理员的全部会话（返回删掉的行数）。 */
export async function revokeAllSessions(db: D1Like, userId: string): Promise<number> {
  const r = await db.prepare("DELETE FROM admin_sessions WHERE user_id = ?").bind(userId).run();
  return r.meta?.changes ?? 0;
}
