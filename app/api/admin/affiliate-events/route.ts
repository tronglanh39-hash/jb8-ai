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
  return ok({ ...pageResult(results, totalRow?.n ?? 0, page, limit), byPlatform });
}
