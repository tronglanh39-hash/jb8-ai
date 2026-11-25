import { guard, ok } from '../../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/auth/me — 当前登录管理员（未登录 401）。 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  return ok({ user: g.user });
}
