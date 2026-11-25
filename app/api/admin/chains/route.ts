import { guard, ok } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/chains — 五链配置 + 近 7 天各链查询数 + 最近查询日志 20 条。 */
export async function GET() {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { results: chains } = await g.db
    .prepare("SELECT chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, updated_at FROM browser_chains ORDER BY chain")
    .all<Record<string, unknown>>();
  const { results: counts } = await g.db
    .prepare("SELECT chain, COUNT(*) AS n FROM browser_query_logs WHERE created_at >= datetime('now', '-7 days') GROUP BY chain")
    .all<{ chain: string; n: number }>();
  const byChain: Record<string, number> = {};
  for (const c of counts) byChain[c.chain] = c.n;
  const { results: recentLogs } = await g.db
    .prepare("SELECT id, chain, query_type, status, latency_ms, source, created_at FROM browser_query_logs ORDER BY created_at DESC LIMIT 20")
    .all<Record<string, unknown>>();
  return ok({
    items: chains.map((c) => ({ ...c, queries7d: byChain[String(c.chain)] ?? 0 })),
    recentLogs,
  });
}
