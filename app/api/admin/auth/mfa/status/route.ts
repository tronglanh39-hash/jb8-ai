import { getMfaRow, parseRecoveryHashes } from "@/lib/mfa";
import { guard, ok, fail } from "../../../_lib";

export const dynamic = "force-dynamic";

/** GET /api/admin/auth/mfa/status — 当前登录管理员自己的 MFA 状态。 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const { db, user } = g;
  const mfa = await getMfaRow(db, user.id);
  if (!mfa) return fail("MFA_CONFIG_MISSING", "请先应用 migration-043（admin_users 缺 MFA 列）", 503);
  const pendingExpiresAt = mfa.mfa_pending_expires_at;
  return ok({
    enabled: mfa.mfa_enabled === 1,
    enabledAt: mfa.mfa_enabled_at,
    recoveryCodesRemaining: parseRecoveryHashes(mfa.mfa_recovery_hashes).length,
    pendingSetup: Boolean(mfa.mfa_pending_secret_enc) && pendingExpiresAt !== null && new Date(pendingExpiresAt).getTime() > Date.now(),
  });
}
