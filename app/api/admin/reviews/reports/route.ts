import { guard, ok, pageParams, pageResult, asStr } from "../../_lib";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/reviews/reports — 平台评价举报列表（F2）。
 * 举报由前台 POST /api/platform-reviews/[id]/report 写入（status='open'），
 * 此前无后台入口处理。?status=open|reviewing|resolved|dismissed
 */
export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) {
    conds.push("rp.status = ?");
    args.push(status);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM platform_review_reports rp ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT rp.*, r.platform_slug, r.rating, r.body AS review_body, r.user_label, r.status AS review_status
         FROM platform_review_reports rp LEFT JOIN platform_reviews r ON r.id = rp.review_id
        ${where} ORDER BY rp.created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
