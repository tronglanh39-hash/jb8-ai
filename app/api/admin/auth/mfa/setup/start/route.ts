import QRCode from "qrcode";
import {
  generateTotpSecret,
  buildOtpAuthUrl,
  encryptTotpSecret,
  resolveMfaKey,
  setMfaFields,
  getMfaRow,
  MFA_PENDING_TTL_MS,
} from "@/lib/mfa";
import { nowIso } from "@/lib/d1";
import { guard, ok, fail, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/auth/mfa/setup/start — 已登录管理员发起 MFA 绑定。
 * 生成随机密钥并 AES-GCM 加密存为待确认密钥（10 分钟有效），返回
 * otpauth:// URL + 可扫码的二维码 + 手动密钥；验证通过前不算绑定成功。
 * 生产缺 MFA_ENCRYPTION_KEY 时返回 503，绝不明文存密钥。
 */
export async function POST(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const { db, user } = g;
  const mfa = await getMfaRow(db, user.id);
  if (!mfa) return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（admin_users 缺 MFA 列）", 503);
  if (mfa.mfa_enabled === 1) return fail("MFA_ALREADY_ENABLED", "该账号已启用 MFA；如需重新绑定请先解绑", 409);
  const { key, status } = await resolveMfaKey();
  if (!key) {
    return fail(
      "MFA_CONFIG_MISSING",
      status === "invalid"
        ? "服务端 MFA_ENCRYPTION_KEY 配置错误（须为 32 字节 base64）"
        : "服务端未配置 MFA_ENCRYPTION_KEY，无法绑定 MFA",
      503,
    );
  }
  const secret = generateTotpSecret();
  const enc = await encryptTotpSecret(secret, key);
  const expiresAt = new Date(Date.now() + MFA_PENDING_TTL_MS).toISOString();
  await setMfaFields(db, user.id, { mfa_pending_secret_enc: enc, mfa_pending_expires_at: expiresAt });
  const otpauthUrl = buildOtpAuthUrl(secret, user.email);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
  await audit(db, user, "admin.mfa.setup_start", "admin_users", user.id, null, { email: user.email }, req);
  return ok({ otpauthUrl, qrDataUrl, secret, account: user.email, issuer: "JB8.ai", expiresAt, now: nowIso() });
}
