import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb, nowIso } from "@/lib/d1";
import { createSession, SESSION_COOKIE, SESSION_TTL_MS, type AdminUser } from "@/lib/auth";
import {
  getMfaRow,
  getMfaChallenge,
  markChallengeUsed,
  verifyTotp,
  decryptTotpSecret,
  resolveMfaKey,
  consumeRecoveryCode,
  parseRecoveryHashes,
  setMfaFields,
  recordLoginAttempt,
  getLoginLockState,
} from "@/lib/mfa";
import { writeAudit } from "@/lib/audit";
import { fail, parseBody, asStr, clientIp } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/mfa/verify — 登录第二步：mfaToken + TOTP 码或恢复码。
 * 验证通过才创建会话并记审计。错误码明确区分第二步失败：
 * MFA_CODE_REQUIRED / MFA_CODE_INVALID / MFA_TOKEN_INVALID /
 * MFA_TOKEN_EXPIRED / MFA_TOKEN_USED / MFA_NOT_ENABLED / LOGIN_LOCKED。
 * 恢复码使用后立即失效（从哈希数组中移除）。
 */
export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const mfaToken = asStr(body.mfaToken);
  const code = asStr(body.code);
  if (!mfaToken) return fail("MFA_TOKEN_INVALID", "缺少 MFA 挑战 token，请重新登录", 400);
  if (!code) return fail("MFA_CODE_REQUIRED", "请输入 6 位验证码或恢复码", 400);
  const ip = clientIp(req) || "";
  const ua = req.headers.get("user-agent");

  // 先只查 token（不烧掉）：验证码输错可重试，靠限流防暴力破解；
  // 验证码通过后立即标记已用，单次使用防重放。
  let challenge;
  try {
    challenge = await getMfaChallenge(db, mfaToken);
  } catch {
    // 迁移 043 未应用的旧库（admin_mfa_challenges 表不存在）不抛 500，
    // 明确提示先应用迁移（与其它 MFA 路由的 MFA_CONFIG_MISSING 口径一致）。
    return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（MFA 表尚未创建）", 503);
  }
  if (!challenge.ok) {
    const msg =
      challenge.error === "MFA_TOKEN_EXPIRED"
        ? "验证已过期，请重新登录"
        : challenge.error === "MFA_TOKEN_USED"
          ? "验证 token 已使用过，请重新登录"
          : "验证 token 无效，请重新登录";
    return fail(challenge.error, msg, 401);
  }

  const userRow = await db
    .prepare("SELECT id, email, display_name, role, status, created_at, last_login_at FROM admin_users WHERE id = ? AND status = 'active'")
    .bind(challenge.userId)
    .first<AdminUser>();
  if (!userRow) return fail("MFA_TOKEN_INVALID", "账号不存在或已停用，请重新登录", 401);

  const lock = await getLoginLockState(db, userRow.email, ip);
  if (lock.locked) {
    return NextResponse.json(
      { ok: false, error: { code: "LOGIN_LOCKED", message: `验证失败次数过多，已暂时锁定，请 ${Math.ceil(lock.retryAfterSeconds / 60)} 分钟后再试`, retryAfterSeconds: lock.retryAfterSeconds } },
      { status: 429 },
    );
  }

  const mfa = await getMfaRow(db, userRow.id);
  if (!mfa || mfa.mfa_enabled !== 1 || !mfa.mfa_secret_enc) {
    return fail("MFA_NOT_ENABLED", "该账号未启用 MFA，请直接用密码登录", 409);
  }
  const { key } = await resolveMfaKey();
  if (!key) return fail("MFA_CONFIG_MISSING", "服务端未配置 MFA_ENCRYPTION_KEY，无法验证", 503);

  let secret: string;
  try {
    secret = await decryptTotpSecret(mfa.mfa_secret_enc, key);
  } catch {
    return fail("MFA_CONFIG_MISSING", "MFA 密钥无法解密：请检查服务端 MFA_ENCRYPTION_KEY 配置", 503);
  }

  let usedRecovery = false;
  let ok = await verifyTotp(secret, code);
  if (!ok) {
    const hashes = parseRecoveryHashes(mfa.mfa_recovery_hashes);
    const consumed = await consumeRecoveryCode(code, hashes);
    if (consumed.matched) {
      ok = true;
      usedRecovery = true;
      await setMfaFields(db, userRow.id, { mfa_recovery_hashes: JSON.stringify(consumed.remaining) });
    }
  }
  if (!ok) {
    await recordLoginAttempt(db, userRow.email, ip, false);
    return fail("MFA_CODE_INVALID", "验证码不正确，请重试", 401);
  }

  await recordLoginAttempt(db, userRow.email, ip, true);
  // 验证码通过：立即烧掉挑战 token（并发重放时抢不到即失败）。
  if (!(await markChallengeUsed(db, challenge.id))) {
    return fail("MFA_TOKEN_USED", "验证 token 已使用过，请重新登录", 401);
  }
  const token = await createSession(db, userRow.id, ip || null, ua);
  await db.prepare("UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), userRow.id).run();
  await writeAudit(db, { id: userRow.id, email: userRow.email }, "admin.login", "admin_users", userRow.id, null, { email: userRow.email, mfa: true }, ip);
  if (usedRecovery) {
    await writeAudit(db, { id: userRow.id, email: userRow.email }, "admin.mfa.recovery_used", "admin_users", userRow.id, null, { email: userRow.email }, ip);
  }
  const res = NextResponse.json({ ok: true, data: { user: userRow, usedRecoveryCode: usedRecovery } });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return res;
}
