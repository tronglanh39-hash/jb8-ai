import { guard, ok, fail, parseBody, asStr, asInt, nowIso, audit } from '../../_lib';

export const dynamic = "force-dynamic";

/** PATCH /api/admin/chains/[chain] — 编辑链配置（状态/超时/缓存/RPC 列表）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ chain: string }> }) {
  const g = await guard("chains");
  if ("res" in g) return g.res;
  const { chain } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM browser_chains WHERE chain = ?").bind(chain).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "链不存在", 404);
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
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE browser_chains SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE chain = ?`).bind(...Object.values(patch), chain).run();
  const after = await db.prepare("SELECT * FROM browser_chains WHERE chain = ?").bind(chain).first<Record<string, unknown>>();
  await audit(db, user, "chain.update", "browser_chains", chain, before, after, req);
  return ok(after);
}
