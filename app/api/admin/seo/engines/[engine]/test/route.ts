/**
 * POST /api/admin/seo/engines/[engine]/test — 连通性测试（探针任务）。
 *
 * 用 lib/seo/adapters/index.ts 的 resolveAdapter 对该引擎跑一次探针任务
 *（keyword='test'）；不计入快照，记审计；无凭证时返回 {status:'not_connected'}。
 *
 * 状态翻转（G2 / CTO 定夺）：探针成功（适配器返回 ok / partial）时把该引擎
 * 主服务商从 not_connected 翻为 connected（落库 + 记 seo_provider.connected
 * 审计）；探针失败保持 not_connected（适配器内部已记失败，连续 3 次自动停用）；
 * failed 服务商不自动恢复（须人工复核），适配器 preflight 会直接拦截。
 */
import { resolveAdapter, resolveProviderForEngine } from "@/lib/seo/adapters/index";
import { getProvider, markProviderConnected } from "@/lib/seo/providers";
import { guard, ok, fail, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ engine: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { engine } = await ctx.params;
  const { db, user } = g;
  const engineRow = await db
    .prepare("SELECT id, code, name, official_status FROM seo_engines WHERE code = ?")
    .bind(engine)
    .first<{ id: string; code: string; name: string; official_status: string }>();
  if (!engineRow) return fail("NOT_FOUND", "搜索引擎不存在", 404);

  // 该引擎的主服务商（读 seo_providers 表；主行缺失时用备用行，均无则未接入）。
  const { primary, fallback } = await resolveProviderForEngine(db, engine);
  const provider = primary ?? fallback;

  let status = "not_connected";
  let detail = "";
  let flipped = false;
  let providerStatus: string | null = provider?.status ?? null;

  if (!provider) {
    detail = "未接入：无服务商配置行";
  } else {
    try {
      const adapter = resolveAdapter(engine);
      const result = await adapter(db, {
        keyword: "test",
        engine,
        location_code: "global",
        language_code: "en",
        device: "desktop",
        depth: 10,
      }, provider);
      status = result?.status ?? "not_connected";
      detail = result?.error ?? "";
      if (status === "ok" || status === "partial") {
        // 真实调用成功：仅 not_connected → connected；failed 不自动恢复。
        const flip = await markProviderConnected(db, provider.id);
        flipped = flip.flipped;
        providerStatus = flip.status;
        if (flipped) {
          await audit(db, user, "seo_provider.connected", "seo_providers", provider.id, { status: "not_connected" }, { status: "connected", engine }, _req);
        }
      } else {
        // 失败不翻转；适配器内部已记失败（连续 3 次自动 status='failed'）。
        providerStatus = (await getProvider(db, provider.id))?.status ?? provider.status;
      }
    } catch {
      status = "not_connected";
      detail = "";
    }
  }
  await audit(db, user, "seo_engine.test", "seo_engines", engine, { official_status: engineRow.official_status }, { status, provider_id: provider?.id ?? null, provider_status: providerStatus, flipped }, _req);
  return ok({
    engine,
    status,
    provider_id: provider?.id ?? undefined,
    provider_status: providerStatus ?? undefined,
    flipped,
    error: detail || undefined,
  });
}
