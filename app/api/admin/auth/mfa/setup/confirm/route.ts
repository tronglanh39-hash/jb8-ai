import {
  getMfaRow,
  verifyTotp,
  decryptTotpSecret,
  resolveMfaKey,
  generateRecoveryCodes,
  hashRecoveryCodes,
  setMfaFields,
  MFA_RECOVERY_CODE_COUNT,
} from "@/lib/mfa";
import { nowIso } from "@/lib/d1";
import { guard, ok, fail, parseBody, asStr, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/mfa/setup/confirm — 扫码后输入 6 位码验证，验证通过
 * 才算绑定成功：待确认密钥转正、mfa_enabled=1，并生成 10 个一次性恢复码。
 * 恢复码明文只在本次响应返回一次，D1 只存 SHA-256 哈希。
 */
export async function POST(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const code = asStr(body.code);
  if (!code) return fail("MFA_CODE_REQUIRED", "请输入 6 位验证码", 400);
  const { db, user } = g;
  const mfa = await getMfaRow(db, user.id);
  if (!mfa) return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（admin_users 缺 MFA 列）", 503);
  if (mfa.mfa_enabled === 1) return fail("MFA_ALREADY_ENABLED", "该账号已启用 MFA", 409);
  if (!mfa.mfa_pending_secret_enc || !mfa.mfa_pending_expires_at || new Date(mfa.mfa_pending_expires_at).getTime() < Date.now()) {
    return fail("MFA_SETUP_EXPIRED", "绑定已过期或未发起，请重新发起绑定", 400);
  }
  const { key } = await resolveMfaKey();
  if (!key) return fail("MFA_CONFIG_MISSING", "服务端未配置 MFA_ENCRYPTION_KEY，无法完成绑定", 503);
  let secret: string;
  try {
    secret = await decryptTotpSecret(mfa.mfa_pending_secret_enc, key);
  } catch {
    return fail("MFA_CONFIG_MISSING", "MFA 密钥无法解密：请检查服务端 MFA_ENCRYPTION_KEY 配置", 503);
  }
  if (!(await verifyTotp(secret, code))) {
    await audit(db, user, "admin.mfa.setup_failed", "admin_users", user.id, null, { email: user.email }, req);
    return fail("MFA_CODE_INVALID", "验证码不正确，请重试", 401);
  }
  const recoveryCodes = generateRecoveryCodes(MFA_RECOVERY_CODE_COUNT);
  const hashes = await hashRecoveryCodes(recoveryCodes);
  await setMfaFields(db, user.id, {
    mfa_enabled: 1,
    mfa_secret_enc: mfa.mfa_pending_secret_enc,
    mfa_recovery_hashes: JSON.stringify(hashes),
    mfa_enabled_at: nowIso(),
    mfa_pending_secret_enc: "",
    mfa_pending_expires_at: null,
  });
  await audit(db, user, "admin.mfa.enabled", "admin_users", user.id, null, { email: user.email }, req);
  return ok({ enabled: true, recoveryCodes });
}
