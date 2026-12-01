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
import { guard, ok, fail, parseBody, asStr, audit } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/mfa/recovery-codes — 重新生成 10 个恢复码（旧码作废）。
 * 须提供当前有效的 TOTP 码才可操作；明文只在本次响应返回一次。
 */
export async function POST(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const code = asStr(body.code);
  if (!code) return fail("MFA_CODE_REQUIRED", "请输入当前 6 位验证码以确认身份", 400);
  const { db, user } = g;
  const mfa = await getMfaRow(db, user.id);
  if (!mfa) return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（admin_users 缺 MFA 列）", 503);
  if (mfa.mfa_enabled !== 1 || !mfa.mfa_secret_enc) return fail("MFA_NOT_ENABLED", "该账号未启用 MFA", 409);
  const { key } = await resolveMfaKey();
  if (!key) return fail("MFA_CONFIG_MISSING", "服务端未配置 MFA_ENCRYPTION_KEY", 503);
  let secret: string;
  try {
    secret = await decryptTotpSecret(mfa.mfa_secret_enc, key);
  } catch {
    return fail("MFA_CONFIG_MISSING", "MFA 密钥无法解密：请检查服务端 MFA_ENCRYPTION_KEY 配置", 503);
  }
  if (!(await verifyTotp(secret, code))) return fail("MFA_CODE_INVALID", "验证码不正确，请重试", 401);
  const recoveryCodes = generateRecoveryCodes(MFA_RECOVERY_CODE_COUNT);
  const hashes = await hashRecoveryCodes(recoveryCodes);
  await setMfaFields(db, user.id, { mfa_recovery_hashes: JSON.stringify(hashes) });
  await audit(db, user, "admin.mfa.recovery_regenerated", "admin_users", user.id, null, { email: user.email }, req);
  return ok({ recoveryCodes });
}
