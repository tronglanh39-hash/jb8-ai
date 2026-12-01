/**
 * GET /api/admin/community/points/ledger?user_id&reason&format=csv — 积分明细（可导出 CSV）。
 */
import { guard, ok, pageParams, pageResult, asStr } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  const userId = asStr(sp.get("user_id"));
  if (userId) {
    conds.push("user_id = ?");
    args.push(userId);
  }
  const reason = asStr(sp.get("reason"));
  if (reason) {
    conds.push("reason LIKE ?");
    args.push(`%${reason}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM points_ledger ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT * FROM points_ledger ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  if (sp.get("format") === "csv") {
    const head = "user_id,change_amount,reason,ref_type,ref_id,created_at";
    const lines = results.map((r) =>
      [r.user_id, r.change_amount, `"${String(r.reason ?? "").replace(/"/g, '""')}"`, r.ref_type, r.ref_id, r.created_at].join(","),
    );
    return new Response([head, ...lines].join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8" } });
  }
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

