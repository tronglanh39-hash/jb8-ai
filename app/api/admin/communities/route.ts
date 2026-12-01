import { guard, ok } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/communities — 八大社区入口列表。 */
export async function GET() {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare("SELECT slug, name, url, enabled, sort_order, icon, note, updated_at FROM communities ORDER BY sort_order")
    .all<Record<string, unknown>>();
  return ok({ items: results });
}
