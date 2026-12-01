import { guard, ok, fail, parseBody, asStr, asInt, nowIso, audit } from '../_lib';
import { CHAIN_IDS20, CHAIN_METAS, isChainId20 } from '@/lib/chains/types';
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

/**
 * POST /api/admin/chains — 新增一条链配置（只插 browser_chains 行）。
 * 仅限 21 条已知链（CHAIN_IDS20）中尚未在 D1 配置的行；已配置的链请直接
 * 编辑该行（PATCH /api/admin/chains/[chain]）。校验与审计写法与 PATCH
 * 一致。数据源名称与限速仍由代码配置（CHAIN_METAS.source /
 * RATE_LIMIT_PER_MIN）决定，D1 browser_chains 表无对应列，本接口不收。
 */
export async function POST(req: Request) {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const chain = asStr(body.chain);
  if (!isChainId20(chain)) return fail("VALIDATION", "chain 须为 21 条已知链之一", 400);
  const existing = await db
    .prepare("SELECT chain FROM browser_chains WHERE chain = ?")
    .bind(chain)
    .first<{ chain: string }>();
  if (existing) return fail("CONFLICT", `链已配置：${chain}，请直接编辑该行`, 409);
  const name = asStr(body.name);
  if (!name) return fail("VALIDATION", "名称不能为空", 400);
  const status = asStr(body.status) || "active";
  if (!["active", "degraded", "disabled"].includes(status)) return fail("VALIDATION", "status 须为 active/degraded/disabled", 400);
  const timeout_ms = Math.max(1000, asInt(body.timeout_ms, 8000));
  const cache_ttl_s = Math.max(0, asInt(body.cache_ttl_s, 30));
  const urls = Array.isArray(body.rpc_urls)
    ? body.rpc_urls.filter((x): x is string => typeof x === "string" && x.startsWith("http"))
    : [];
  if (urls.length === 0) return fail("VALIDATION", "rpc_urls 至少须有一个 http(s) 地址", 400);
  const api_key_name = asStr(body.api_key_name);
  if (api_key_name && !/^[A-Z0-9_]+$/.test(api_key_name))
    return fail("VALIDATION", "api_key_name 须为大写字母/数字/下划线组成的 Secret 引用名（如 ETHERSCAN_API_KEY），不得填密钥值", 400);
  await db
    .prepare(
      "INSERT INTO browser_chains (chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(chain, name, JSON.stringify(urls), api_key_name, status, timeout_ms, cache_ttl_s, nowIso())
    .run();
  const after = await db
    .prepare("SELECT * FROM browser_chains WHERE chain = ?")
    .bind(chain)
    .first<Record<string, unknown>>();
  await audit(db, user, "chain.create", "browser_chains", chain, null, after, req);
  return ok(after, 201);
}
