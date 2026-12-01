import { guard, ok } from '../_lib';
import { CHAIN_IDS20, CHAIN_METAS } from '@/lib/chains/types';
import { RATE_LIMIT_PER_MIN } from '@/lib/chains/config';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/chains — 21 链配置 + 近 7 天各链健康（查询数/错误数/错误率/
 * 平均延迟/最近成功时间）+ 最近查询日志 20 条。
 * 健康数据来自 browser_query_logs（真实查询记录）；无查询的链健康为“暂无数据”。
 * 速率限制与数据源名称来自代码配置（lib/chains/config.ts 与 CHAIN_METAS），
 * 因 D1 browser_chains 表无对应列。
 */
export async function GET() {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { results: chains } = await g.db
    .prepare("SELECT chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, updated_at FROM browser_chains ORDER BY chain")
    .all<Record<string, unknown>>();
  const { results: stats } = await g.db
    .prepare(
      `SELECT chain,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors,
              AVG(latency_ms) AS avgLatency,
              MAX(CASE WHEN status = 'ok' THEN created_at ELSE NULL END) AS lastOk
         FROM browser_query_logs
        WHERE created_at >= datetime('now', '-7 days')
        GROUP BY chain`,
    )
    .all<{ chain: string; total: number; errors: number; avgLatency: number | null; lastOk: string | null }>();
  const byChain: Record<string, { total: number; errors: number; avgLatency: number | null; lastOk: string | null }> = {};
  for (const s of stats) byChain[s.chain] = s;
  const { results: recentLogs } = await g.db
    .prepare("SELECT id, chain, query_type, status, latency_ms, source, created_at FROM browser_query_logs ORDER BY created_at DESC LIMIT 20")
    .all<Record<string, unknown>>();
  const known = new Set<string>(CHAIN_IDS20);
  const items = CHAIN_IDS20.map((id) => {
    const row = chains.find((c) => String(c.chain) === id) as Record<string, unknown> | undefined;
    const meta = CHAIN_METAS[id];
    const h = byChain[id];
    return {
      chain: id,
      name: row ? String(row.name) : meta.name,
      rpc_urls: row ? String(row.rpc_urls) : "[]",
      api_key_name: row ? String(row.api_key_name ?? "") : "",
      status: row ? String(row.status) : "active",
      timeout_ms: row ? Number(row.timeout_ms) : 8000,
      cache_ttl_s: row ? Number(row.cache_ttl_s) : 30,
      updated_at: row ? String(row.updated_at ?? "") : "",
      configured: Boolean(row),
      source: meta.source,
      batch: meta.batch,
      tokenSupport: meta.tokenSupport,
      tokenSupportNote: meta.tokenSupportNote,
      rateLimitPerMin: RATE_LIMIT_PER_MIN[id],
      queries7d: h?.total ?? 0,
      errors7d: h?.errors ?? 0,
      errorRate7d: h && h.total > 0 ? Number((h.errors / h.total).toFixed(4)) : null,
      avgLatencyMs7d: h?.avgLatency === null || h?.avgLatency === undefined ? null : Math.round(h.avgLatency),
      lastSuccessAt: h?.lastOk ?? null,
    };
  });
  const unknownChains = chains.filter((c) => !known.has(String(c.chain)));
  return ok({
    items,
    unknownChains,
    recentLogs,
  });
}
