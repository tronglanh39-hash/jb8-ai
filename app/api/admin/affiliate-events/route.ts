import { guard, ok, pageParams, pageResult, asStr } from '../_lib';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/affiliate-events — Affiliate 事件只读列表（后台 Affiliate 页用）。
 * 追踪/回传写入仍由 app/api/affiliate/**（子代理 C）负责，本接口只读。
 */
export async function GET(req: Request) {
  const g = await guard("affiliate");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const platform = asStr(sp.get("platform_slug"));
  const type = asStr(sp.get("event_type"));
  const status = asStr(sp.get("status"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (platform) { conds.push("platform_slug = ?"); args.push(platform); }
  if (type) { conds.push("event_type = ?"); args.push(type); }
  if (status) { conds.push("status = ?"); args.push(status); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM affiliate_events ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT * FROM affiliate_events ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  const { results: byPlatform } = await g.db
    .prepare("SELECT platform_slug, event_type, COUNT(*) AS n FROM affiliate_events GROUP BY platform_slug, event_type ORDER BY n DESC LIMIT 50")
    .all<Record<string, unknown>>();
  // 结算汇总必须服务端全量聚合：前端只拿到当前页 20 条时，按页内汇总会算错总数。
  // 与列表同一筛选口径（平台/类型），但不过滤状态本身。
  const sumConds: string[] = [];
  const sumArgs: unknown[] = [];
  if (platform) { sumConds.push("platform_slug = ?"); sumArgs.push(platform); }
  if (type) { sumConds.push("event_type = ?"); sumArgs.push(type); }
  const sumWhere = sumConds.length ? `WHERE ${sumConds.join(" AND ")}` : "";
  const { results: byStatus } = await g.db
    .prepare(`SELECT status, COUNT(*) AS n, COALESCE(SUM(CAST(amount AS REAL)), 0) AS amount FROM affiliate_events ${sumWhere} GROUP BY status`)
    .bind(...sumArgs)
    .all<Record<string, unknown>>();
  return ok({ ...pageResult(results, totalRow?.n ?? 0, page, limit), byPlatform, byStatus });
}
