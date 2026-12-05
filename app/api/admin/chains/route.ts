import { guard, ok, fail, parseBody, asStr, asInt, nowIso, audit } from '../_lib';
import { CHAIN_IDS20, CHAIN_METAS, isChainId20 } from '@/lib/chains/types';
import type { D1Like } from '@/lib/d1';
import {
  RATE_LIMIT_PER_MIN,
  CHAIN_DATA_SOURCE_MAX_LEN,
  parseDataSourceValue,
  parseRateLimitValue,
  resolveDataSource,
  resolveRateLimit,
} from '@/lib/chains/config';

export const dynamic = "force-dynamic";

/** 067 未应用的旧库上新列查询会抛错，回退到旧列查询（新字段走代码默认）。 */
async function selectChainRows(db: D1Like) {
  try {
    const { results } = await db
      .prepare("SELECT chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, data_source, rate_limit_per_min, updated_at FROM browser_chains ORDER BY chain")
      .all<Record<string, unknown>>();
    return results;
  } catch {
    const { results } = await db
      .prepare("SELECT chain, name, rpc_urls, api_key_name, status, timeout_ms, cache_ttl_s, updated_at FROM browser_chains ORDER BY chain")
      .all<Record<string, unknown>>();
    return results.map((r) => ({ ...r, data_source: null, rate_limit_per_min: null }));
  }
}

/**
 * GET /api/admin/chains — 21 链配置 + 近 7 天各链健康（查询数/错误数/错误率/
 * 平均延迟/最近成功时间）+ 最近查询日志 20 条。
 * 健康数据来自 browser_query_logs（真实查询记录）；无查询的链健康为“暂无数据”。
 * 数据源与限速来自 D1 browser_chains（迁移 067 的 data_source /
 * rate_limit_per_min 列），NULL 时回落到代码配置（CHAIN_METAS.source /
 * RATE_LIMIT_PER_MIN）；data_source / rate_limit_per_min 原值与
 * dataSourceConfigured / rateLimitConfigured 一并返回，供后台区分“库里已配”
 * 与“代码默认”。
 */
export async function GET() {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const chains = await selectChainRows(g.db);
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
      source: row ? resolveDataSource(row.data_source, meta.source) : meta.source,
      data_source: row && typeof row.data_source === "string" && row.data_source.trim() !== "" ? row.data_source.trim() : null,
      dataSourceConfigured: Boolean(row && typeof row.data_source === "string" && row.data_source.trim() !== ""),
      batch: meta.batch,
      tokenSupport: meta.tokenSupport,
      tokenSupportNote: meta.tokenSupportNote,
      rateLimitPerMin: row ? resolveRateLimit(row.rate_limit_per_min, RATE_LIMIT_PER_MIN[id]) : RATE_LIMIT_PER_MIN[id],
      rate_limit_per_min: row && typeof row.rate_limit_per_min === "number" ? row.rate_limit_per_min : null,
      rateLimitConfigured: Boolean(row && typeof row.rate_limit_per_min === "number"),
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
 * 一致。可选 data_source（字符串，最长 120 字符，空串 = 用代码默认）与
 * rate_limit_per_min（数字，钳制到 1–1000，null = 用代码默认）；不填时
 * 存 NULL，即代码默认值。067 未应用的旧库上带这两字段的新增会报 503
 *（迁移未应用），不带则与旧行为一致。
 */
export async function POST(req: Request) {
  const g = await guard("chains", "write");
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
  let data_source: string | null = null;
  if (body.data_source !== undefined && body.data_source !== null) {
    const v = parseDataSourceValue(body.data_source);
    if (v === undefined) return fail("VALIDATION", "data_source 须为字符串", 400);
    if (v.length > CHAIN_DATA_SOURCE_MAX_LEN) return fail("VALIDATION", `data_source 最长 ${CHAIN_DATA_SOURCE_MAX_LEN} 字符`, 400);
    data_source = v === "" ? null : v;
  }
  let rate_limit_per_min: number | null = null;
  if (body.rate_limit_per_min !== undefined && body.rate_limit_per_min !== null) {
    const v = parseRateLimitValue(body.rate_limit_per_min);
    if (v === undefined) return fail("VALIDATION", "rate_limit_per_min 须为数字", 400);
    rate_limit_per_min = v;
  }
  // 新列只在确实要写值时才进 INSERT：067 未应用的旧库上不带新字段的新增
  // 与旧行为一致（不报 503）；带了新字段才需 067，缺列时报 503 明说。
  const cols = ["chain", "name", "rpc_urls", "api_key_name", "status", "timeout_ms", "cache_ttl_s"];
  const vals: unknown[] = [chain, name, JSON.stringify(urls), api_key_name, status, timeout_ms, cache_ttl_s];
  if (data_source !== null || rate_limit_per_min !== null) {
    cols.push("data_source", "rate_limit_per_min");
    vals.push(data_source, rate_limit_per_min);
  }
  cols.push("updated_at");
  vals.push(nowIso());
  try {
    await db
      .prepare(`INSERT INTO browser_chains (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
      .bind(...vals)
      .run();
  } catch (e) {
    if (String(e).includes("no such column")) {
      return fail("SERVER", "迁移 067 未应用：请先执行 database/migration-067-chain-data-source-rate-limit-20261201.sql 再新增数据源/限速", 503);
    }
    throw e;
  }
  const after = await db
    .prepare("SELECT * FROM browser_chains WHERE chain = ?")
    .bind(chain)
    .first<Record<string, unknown>>();
  await audit(db, user, "chain.create", "browser_chains", chain, null, after, req);
  return ok(after, 201);
}
