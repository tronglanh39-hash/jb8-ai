import { guard, ok, pageParams, pageResult, asStr } from "../_lib";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/reviews — 平台评价审核列表（F2：此前评价只能 SQL 改状态）。
 * ?status=pending|approved|rejected &platform_slug= &q=（内容/作者）&page=&limit=
 * 每条附回复数与未处理举报数；另附各状态计数。
 */
export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status"));
  const platformSlug = asStr(sp.get("platform_slug"));
  const q = asStr(sp.get("q"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) {
    conds.push("r.status = ?");
    args.push(status);
  }
  if (platformSlug) {
    conds.push("r.platform_slug = ?");
    args.push(platformSlug);
  }
  if (q) {
    conds.push("(r.body LIKE ? OR r.user_label LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM platform_reviews r ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT r.*, p.name AS platform_name,
              (SELECT COUNT(*) FROM platform_review_replies rr WHERE rr.review_id = r.id) AS reply_count,
              (SELECT COUNT(*) FROM platform_review_reports rp WHERE rp.review_id = r.id AND rp.status = 'open') AS open_reports
         FROM platform_reviews r LEFT JOIN platforms p ON p.slug = r.platform_slug
        ${where} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  const { results: counts } = await g.db
    .prepare("SELECT status, COUNT(*) AS n FROM platform_reviews GROUP BY status")
    .all<{ status: string; n: number }>();
  const byStatus: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
  for (const c of counts) byStatus[c.status] = c.n;
  const reportsOpen = await g.db
    .prepare("SELECT COUNT(*) AS n FROM platform_review_reports WHERE status = 'open'")
    .first<{ n: number }>();
  return ok({
    ...pageResult(results, totalRow?.n ?? 0, page, limit),
    counts: byStatus,
    reportsOpen: reportsOpen?.n ?? 0,
  });
}
