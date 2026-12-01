/** GET /api/admin/community/reports?status&target_type — 举报列表（默认待处理优先）。 */
import { guard, ok, pageParams, pageResult, asStr } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  const status = asStr(sp.get("status"));
  if (status) {
    conds.push("status = ?");
    args.push(status);
  }
  const targetType = asStr(sp.get("target_type"));
  if (targetType) {
    conds.push("target_type = ?");
    args.push(targetType);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM community_reports ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT * FROM community_reports ${where} ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
