import { guard, ok } from '../../_lib';
import { getMfaRow, mfaSetupRequiredFor } from "@/lib/mfa";

export const dynamic = "force-dynamic";

/** GET /api/admin/auth/me — 当前登录管理员（未登录 401）。 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  // super_admin 未绑定 MFA 时带标记，AdminShell 将其导向设置页绑定。
  let mfaSetupRequired = false;
  try {
    const mfa = await getMfaRow(g.db, g.user.id);
    mfaSetupRequired = mfaSetupRequiredFor(g.user.role, mfa);
  } catch {
    // MFA 状态读失败不阻塞身份查询，按不强制处理。
    mfaSetupRequired = false;
  }
  return ok({ user: g.user, mfaSetupRequired });
}
