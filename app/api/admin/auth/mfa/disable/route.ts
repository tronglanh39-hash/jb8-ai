import {
  getMfaRow,
  verifyTotp,
  decryptTotpSecret,
  resolveMfaKey,
  consumeRecoveryCode,
  parseRecoveryHashes,
  clearMfa,
} from "@/lib/mfa";
import { guard, ok, fail, parseBody, asStr, audit } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/mfa/disable — 本人解绑 MFA（须提供当前 TOTP 码或
 * 一个未用过的恢复码）。解绑后该账号恢复仅密码登录，密钥与恢复码全部清除。
 */
export async function POST(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const code = asStr(body.code);
  if (!code) return fail("MFA_CODE_REQUIRED", "请输入 6 位验证码或恢复码以确认解绑", 400);
  const { db, user } = g;
  // 超级管理员强制 MFA：本人也不可解绑（否则强制形同虚设）；如需解绑须由
  // 另一名超级管理员在“用户与登录”页撤销。
  if (user.role === "super_admin") {
    return fail("MFA_REQUIRED_FOR_SUPER_ADMIN", "超级管理员必须启用 MFA，不可解绑", 403);
  }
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
  const okTotp = await verifyTotp(secret, code);
  const okRecovery = !okTotp && (await consumeRecoveryCode(code, parseRecoveryHashes(mfa.mfa_recovery_hashes))).matched;
  if (!okTotp && !okRecovery) return fail("MFA_CODE_INVALID", "验证码不正确，请重试", 401);
  await clearMfa(db, user.id);
  await audit(db, user, "admin.mfa.disabled", "admin_users", user.id, null, { email: user.email }, req);
  return ok({ disabled: true });
}
