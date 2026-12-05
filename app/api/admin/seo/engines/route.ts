/**
 * /api/admin/seo/engines — 搜索引擎监控状态总览 + provider 切换/启用停用。
 *
 * GET：seo_engines 7 行 + seo_providers 6 行 + 各 provider 当月用量/额度。
 * PATCH：body {provider_id, action:'switch'|'disable'|'enable', engine?}
 * - switch 须带 engine：把该引擎全部目标行的 provider_id 改为该 provider；
 * - disable/enable：把该 provider 全部目标行的 enabled 置 0/1；
 * - provider 不存在 → 404；dataforseo/serpapi 的 switch 直接 400
 *   “付费源，一期不接”。写操作一律 guard("seo") + 记审计。
 */
import { guard, ok, fail, parseBody, asStr, audit, nowIso } from "../../_lib";

export const dynamic = "force-dynamic";

/** 付费源占位 provider：一期不接线，切换直接拒绝。 */
const PAID_ONLY = new Set(["dataforseo", "serpapi"]);

export async function GET() {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { results: engines } = await g.db
    .prepare("SELECT id, code, name, official_status, phase, priority_note, created_at, updated_at FROM seo_engines ORDER BY phase ASC, id ASC")
    .bind()
    .all<Record<string, unknown>>();
  const { results: providers } = await g.db
    .prepare("SELECT id, name, kind, api_base_url, auth_type, cost_per_1k_usd, monthly_free_quota, status, last_success_at, last_error, fail_count, notes, created_at, updated_at FROM seo_providers ORDER BY id ASC")
    .bind()
    .all<Record<string, unknown>>();
  // 当月用量（seo_provider_usage 日汇总，date 为 YYYY-MM-DD）。
  const month = nowIso().slice(0, 7);
  const { results: usage } = await g.db
    .prepare("SELECT provider_id, SUM(calls) AS calls, SUM(cost_usd) AS cost_usd FROM seo_provider_usage WHERE date LIKE ? GROUP BY provider_id")
    .bind(`${month}%`)
    .all<{ provider_id: string; calls: number; cost_usd: number }>();
  const usageByProvider = new Map(usage.map((u) => [u.provider_id, { calls: u.calls ?? 0, cost_usd: u.cost_usd ?? 0 }]));
  const providersWithUsage = providers.map((p) => ({
    ...p,
    calls_this_month: usageByProvider.get(String(p.id))?.calls ?? null,
    cost_this_month_usd: usageByProvider.get(String(p.id))?.cost_usd ?? null,
  }));
  // 各引擎当前主 provider：目标行里出现次数最多的 provider_id（无目标行时为 null）。
  const { results: engineProviders } = await g.db
    .prepare("SELECT engine, provider_id, COUNT(*) AS n FROM seo_keyword_targets GROUP BY engine, provider_id")
    .bind()
    .all<{ engine: string; provider_id: string; n: number }>();
  const mainProviderByEngine = new Map<string, string>();
  for (const r of engineProviders) {
    const cur = mainProviderByEngine.get(r.engine);
    if (!cur) mainProviderByEngine.set(r.engine, r.provider_id);
  }
  const enginesWithProvider = engines.map((e) => ({
    ...e,
    main_provider_id: mainProviderByEngine.get(String(e.code)) ?? null,
  }));
  return ok({ engines: enginesWithProvider, providers: providersWithUsage });
}

export async function PATCH(req: Request) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const providerId = asStr(body.provider_id);
  const action = asStr(body.action);
  const engine = asStr(body.engine);
  if (!providerId) return fail("VALIDATION", "provider_id 为必填", 400);
  if (!["switch", "disable", "enable"].includes(action)) {
    return fail("VALIDATION", "action 须为 switch/disable/enable", 400);
  }
  const { db, user } = g;
  const provider = await db
    .prepare("SELECT id, name, status FROM seo_providers WHERE id = ?")
    .bind(providerId)
    .first<{ id: string; name: string; status: string }>();
  if (!provider) return fail("NOT_FOUND", "服务商不存在", 404);

  if (action === "switch") {
    if (!engine) return fail("VALIDATION", "switch 须带 engine", 400);
    const engineRow = await db.prepare("SELECT id FROM seo_engines WHERE code = ?").bind(engine).first<{ id: string }>();
    if (!engineRow) return fail("NOT_FOUND", "搜索引擎不存在", 404);
    if (PAID_ONLY.has(providerId)) return fail("VALIDATION", "付费源，一期不接", 400);
    const before = await db
      .prepare("SELECT COUNT(*) AS n FROM seo_keyword_targets WHERE engine = ?")
      .bind(engine)
      .first<{ n: number }>();
    const r = await db
      .prepare("UPDATE seo_keyword_targets SET provider_id = ?, updated_at = ? WHERE engine = ?")
      .bind(providerId, nowIso(), engine)
      .run();
    await audit(db, user, "seo_engine.switch_provider", "seo_engines", engine, { provider_id: before }, { provider_id: providerId, updated: r.meta?.changes ?? 0 }, req);
    return ok({ engine, provider_id: providerId, updated: r.meta?.changes ?? 0 });
  }

  const enabled = action === "enable" ? 1 : 0;
  const r = await db
    .prepare("UPDATE seo_keyword_targets SET enabled = ?, updated_at = ? WHERE provider_id = ?")
    .bind(enabled, nowIso(), providerId)
    .run();
  await audit(
    db,
    user,
    action === "enable" ? "seo_provider.enable" : "seo_provider.disable",
    "seo_providers",
    providerId,
    { provider_id: providerId },
    { enabled, updated: r.meta?.changes ?? 0 },
    req,
  );
  return ok({ provider_id: providerId, enabled, updated: r.meta?.changes ?? 0 });
}
