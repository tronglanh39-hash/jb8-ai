/**
 * JB8.ai — SEO 成本报表 API（Lane C）。
 * seo_provider_usage 按 provider/date 汇总 + 总计；cost_usd 日汇总 2 位小数。
 * 依据：设计 §7.7、SEO_IMPL_SPEC_20261201.md §3.1（Step 4）。
 */
import { asStr, guard, ok, pageParams, pageResult } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const providerId = asStr(sp.get("provider_id"));
  const from = asStr(sp.get("from"));
  const to = asStr(sp.get("to"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (providerId) {
    where.push("provider_id = ?");
    args.push(providerId);
  }
  if (from) {
    where.push("date >= ?");
    args.push(from);
  }
  if (to) {
    where.push("date <= ?");
    args.push(to);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM (SELECT 1 FROM seo_provider_usage ${whereSql} GROUP BY provider_id, date)`)
    .bind(...args)
    .first<{ c: number }>();
  const rows = await db
    .prepare(
      `SELECT provider_id, date, SUM(calls) AS calls, ROUND(SUM(cost_usd), 2) AS cost_usd FROM seo_provider_usage ${whereSql} GROUP BY provider_id, date ORDER BY date DESC, provider_id LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<{ provider_id: string; date: string; calls: number; cost_usd: number }>();

  const totalAgg = await db
    .prepare(`SELECT COALESCE(SUM(calls), 0) AS calls, ROUND(COALESCE(SUM(cost_usd), 0), 2) AS cost_usd FROM seo_provider_usage ${whereSql}`)
    .bind(...args)
    .first<{ calls: number; cost_usd: number }>();

  return ok({
    ...pageResult(rows.results, totalRow?.c ?? 0, page, limit),
    total_calls: totalAgg?.calls ?? 0,
    total_cost_usd: totalAgg?.cost_usd ?? 0,
  });
}
