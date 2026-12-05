/**
 * JB8.ai — SEO 快照 API（Lane C）。
 * POST 手动触发快照（批量）；GET 快照列表。
 * 依据：SEO_IMPL_SPEC_20261201.md §3.1（Step 4）、设计 §7.7 / §10。
 */
import type { D1Like } from "@/lib/d1";
import type { AdminUser } from "@/lib/auth";
import type { SeoKeywordTargetRow, SeoProviderRow, SeoAdapter, SerpResult } from "@/lib/seo/types";
import { runSnapshot } from "@/lib/seo/snapshots";
import { audit, asStr, guard, ok, pageParams, pageResult, parseBody } from "../../_lib";

export const dynamic = "force-dynamic";

type ResolveAdapterFn = (engine: string) => SeoAdapter | null | undefined;

/**
 * 取适配器注册表（Lane E engines test 端点同款写法）。
 * TODO(SEO Step 3)：lib/seo/adapters/index.ts 落盘后改为静态 import resolveAdapter。
 * 在此之前用变量路径动态 import（字面量 import 会在模块缺失时让 tsc TS2307 失败）；
 * 导入失败即视为未接入，不抛错、不伪造快照；落盘后自动走真实适配器。
 */
async function loadResolveAdapter(): Promise<ResolveAdapterFn | null> {
  try {
    // 变量路径动态 import：模块缺失时 import 抛错，由 catch 兜底为 not_connected。
    const specifier: string = "@/lib/seo/adapters/index";
    const mod = (await import(specifier)) as { resolveAdapter?: unknown };
    return typeof mod.resolveAdapter === "function" ? (mod.resolveAdapter as ResolveAdapterFn) : null;
  } catch {
    return null;
  }
}

export interface SnapshotTriggerItem {
  target_id: string;
  status: string;
  provider_ref?: string;
  error?: string;
}

async function runOneTarget(
  db: D1Like,
  target: SeoKeywordTargetRow,
  resolveAdapter: ResolveAdapterFn | null,
  user: AdminUser,
  req: Request,
): Promise<SnapshotTriggerItem> {
  const provider = await db
    .prepare("SELECT * FROM seo_providers WHERE id = ?")
    .bind(target.provider_id)
    .first<SeoProviderRow>();

  // CTO 定夺：not_connected 的服务商在快照里一律跳过——绝不对未接通的源发快照
  // 请求、不写快照行（只记 seo.snapshot.skip 审计，便于追溯）。
  // 注意：api_base_url 不作门槛——种子行 api_base_url 按方案 §2.3 一律留空，
  // 适配器从硬编码端点 + 环境变量凭证取数（naver / bing-webmaster 仅把它当覆盖
  // 值，缺省回落默认端点）；若以 api_base_url 为门，翻为 connected 后仍会一直
  // 跳过，翻转便失去意义。真正的凭证门在适配器内（无凭证直接 not_connected）。
  if (!provider || provider.status === "not_connected") {
    // 无凭证 / 未接入：跳过，不写快照、不发请求。
    const item: SnapshotTriggerItem = {
      target_id: target.id,
      status: "not_connected",
      error: "未接入：无服务商凭证",
    };
    await audit(db, user, "seo.snapshot.skip", "seo_keyword_target", target.id, null, item, req);
    return item;
  }

  if (!resolveAdapter) {
    const item: SnapshotTriggerItem = {
      target_id: target.id,
      status: "not_connected",
      error: "未接入：适配器层尚未落地（lib/seo/adapters/index.ts）",
    };
    await audit(db, user, "seo.snapshot.skip", "seo_keyword_target", target.id, null, item, req);
    return item;
  }

  const adapter = resolveAdapter(target.engine);
  if (typeof adapter !== "function") {
    const item: SnapshotTriggerItem = {
      target_id: target.id,
      status: "not_connected",
      error: `未接入：引擎 ${target.engine} 无适配器`,
    };
    await audit(db, user, "seo.snapshot.skip", "seo_keyword_target", target.id, null, item, req);
    return item;
  }

  // 单次成本：provider 单价（美元/千次）× 页数（depth 每 10 条一页）。
  const pages = Math.max(1, Math.ceil((target.depth || 10) / 10));
  const costUsd = ((provider.cost_per_1k_usd ?? 0) / 1000) * pages;

  let result: SerpResult;
  try {
    result = await adapter(db, {
      keyword: target.keyword_text,
      engine: target.engine,
      location_code: target.country,
      language_code: target.locale,
      device: target.device,
      depth: target.depth,
    }, provider);
  } catch (e) {
    const message = e instanceof Error ? e.message : "适配器调用失败";
    const failed = await runSnapshot(
      db,
      target,
      { status: "failed", items: [], result_count: 0, provider_ref: "", error: message },
      { providerId: provider.id, costUsd: 0 },
    );
    const item: SnapshotTriggerItem = { target_id: target.id, status: failed.status, error: message };
    await audit(db, user, "seo.snapshot.run", "seo_keyword_target", target.id, null, item, req);
    return item;
  }

  if (result.status === "not_connected") {
    const item: SnapshotTriggerItem = {
      target_id: target.id,
      status: "not_connected",
      error: result.error || "未接入：无服务商凭证",
    };
    await audit(db, user, "seo.snapshot.skip", "seo_keyword_target", target.id, null, item, req);
    return item;
  }

  const snap = await runSnapshot(db, target, result, { providerId: provider.id, costUsd });
  const item: SnapshotTriggerItem = {
    target_id: target.id,
    status: snap.status,
    provider_ref: result.provider_ref || undefined,
    error: result.error || undefined,
  };
  await audit(db, user, "seo.snapshot.run", "seo_keyword_target", target.id, null, item, req);
  return item;
}

export async function POST(req: Request) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;

  const body = await parseBody(req);
  const rawIds = Array.isArray(body?.target_ids) ? body.target_ids : [];
  const targetIds = rawIds.map((v) => asStr(v)).filter(Boolean);

  let targets: SeoKeywordTargetRow[];
  if (targetIds.length > 0) {
    const placeholders = targetIds.map(() => "?").join(",");
    targets = (
      await db
        .prepare(`SELECT * FROM seo_keyword_targets WHERE id IN (${placeholders})`)
        .bind(...targetIds)
        .all<SeoKeywordTargetRow>()
    ).results;
  } else {
    targets = (
      await db
        .prepare("SELECT * FROM seo_keyword_targets WHERE enabled = 1 ORDER BY keyword_text, engine")
        .all<SeoKeywordTargetRow>()
    ).results;
  }

  const resolveAdapter = await loadResolveAdapter();
  const results: SnapshotTriggerItem[] = [];
  for (const target of targets) {
    results.push(await runOneTarget(db, target, resolveAdapter, user, req));
  }
  return ok({ results, total: results.length });
}

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const targetId = asStr(sp.get("target_id"));
  const engine = asStr(sp.get("engine"));
  const status = asStr(sp.get("status"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (targetId) {
    where.push("s.target_id = ?");
    args.push(targetId);
  }
  if (engine) {
    where.push("s.engine = ?");
    args.push(engine);
  }
  if (status) {
    where.push("s.status = ?");
    args.push(status);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM seo_snapshots s ${whereSql}`)
    .bind(...args)
    .first<{ c: number }>();
  const rows = await db
    .prepare(
      `SELECT s.*, t.keyword_text, t.locale FROM seo_snapshots s LEFT JOIN seo_keyword_targets t ON t.id = s.target_id ${whereSql} ORDER BY s.captured_at DESC, s.id DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(rows.results, totalRow?.c ?? 0, page, limit));
}
