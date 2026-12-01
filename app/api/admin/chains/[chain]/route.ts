import { guard, ok, fail, parseBody, asStr, asInt, nowIso, audit } from '../../_lib';
import { CHAIN_METAS, isChainId20 } from '@/lib/chains/types';
import { RATE_LIMIT_PER_MIN } from '@/lib/chains/config';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/chains/[chain] — 单链配置 + 健康（近 7 天）+ 最近查询日志 20 条。
 * PATCH /api/admin/chains/[chain] — 编辑链配置（状态/超时/缓存/RPC 列表/
 * 密钥引用名 api_key_name）。api_key_name 只存 Secret 的引用名，绝不存密钥值；
 * 密钥本身只放服务端 Secret（Cloudflare Dashboard 或 wrangler secret）。
 */
export async function GET(_req: Request, ctx: { params: Promise<{ chain: string }> }) {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { chain } = await ctx.params;
  if (!isChainId20(chain)) return fail("NOT_FOUND", `链不存在：${chain}`, 404);
  const row = await g.db
    .prepare("SELECT chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, updated_at FROM browser_chains WHERE chain = ?")
    .bind(chain)
    .first<Record<string, unknown>>();
  const meta = CHAIN_METAS[chain];
  const stat = await g.db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors,
              AVG(latency_ms) AS avgLatency,
              MAX(CASE WHEN status = 'ok' THEN created_at ELSE NULL END) AS lastOk
         FROM browser_query_logs
        WHERE chain = ? AND created_at >= datetime('now', '-7 days')`,
    )
    .bind(chain)
    .first<{ total: number; errors: number; avgLatency: number | null; lastOk: string | null }>();
  const { results: recentLogs } = await g.db
    .prepare("SELECT id, chain, query_type, status, latency_ms, source, created_at FROM browser_query_logs WHERE chain = ? ORDER BY created_at DESC LIMIT 20")
    .bind(chain)
    .all<Record<string, unknown>>();
  const total = stat?.total ?? 0;
  return ok({
    chain,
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
    rateLimitPerMin: RATE_LIMIT_PER_MIN[chain],
    health: {
      queries7d: total,
      errors7d: stat?.errors ?? 0,
      errorRate7d: total > 0 ? Number(((stat?.errors ?? 0) / total).toFixed(4)) : null,
      avgLatencyMs7d: stat?.avgLatency === null || stat?.avgLatency === undefined ? null : Math.round(stat.avgLatency),
      lastSuccessAt: stat?.lastOk ?? null,
    },
    recentLogs,
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ chain: string }> }) {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { chain } = await ctx.params;
  if (!isChainId20(chain)) return fail("NOT_FOUND", `链不存在：${chain}`, 404);
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM browser_chains WHERE chain = ?").bind(chain).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "链不存在（未在 browser_chains 中配置）", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.status !== undefined) {
    if (!["active", "degraded", "disabled"].includes(asStr(body.status))) return fail("VALIDATION", "status 须为 active/degraded/disabled", 400);
    patch.status = asStr(body.status);
  }
  if (body.timeout_ms !== undefined) patch.timeout_ms = Math.max(1000, asInt(body.timeout_ms, 8000));
  if (body.cache_ttl_s !== undefined) patch.cache_ttl_s = Math.max(0, asInt(body.cache_ttl_s, 30));
  if (body.rpc_urls !== undefined) {
    const urls = Array.isArray(body.rpc_urls) ? body.rpc_urls.filter((x): x is string => typeof x === "string" && x.startsWith("http")) : [];
    if (urls.length === 0) return fail("VALIDATION", "rpc_urls 至少须有一个 http(s) 地址", 400);
    patch.rpc_urls = JSON.stringify(urls);
  }
  if (body.api_key_name !== undefined) {
    const name = asStr(body.api_key_name);
    if (name && !/^[A-Z0-9_]+$/.test(name)) return fail("VALIDATION", "api_key_name 须为大写字母/数字/下划线组成的 Secret 引用名（如 ETHERSCAN_API_KEY），不得填密钥值", 400);
    patch.api_key_name = name;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE browser_chains SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE chain = ?`).bind(...Object.values(patch), chain).run();
  const after = await db.prepare("SELECT * FROM browser_chains WHERE chain = ?").bind(chain).first<Record<string, unknown>>();
  await audit(db, user, "chain.update", "browser_chains", chain, before, after, req);
  return ok(after);
}
