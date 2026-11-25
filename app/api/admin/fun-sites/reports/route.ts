import { guard, ok, pageParams, pageResult, asStr } from '../../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/fun-sites/reports — 举报列表：?status、?site_id、分页。 */
export async function GET(req: Request) {
  const g = await guard("fun_sites");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status"));
  const siteId = asStr(sp.get("site_id"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) { conds.push("r.status = ?"); args.push(status); }
  if (siteId) { conds.push("r.site_id = ?"); args.push(siteId); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM fun_site_reports r ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT r.*, s.title AS site_title, s.slug AS site_slug FROM fun_site_reports r LEFT JOIN fun_sites s ON s.id = r.site_id ${where} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
