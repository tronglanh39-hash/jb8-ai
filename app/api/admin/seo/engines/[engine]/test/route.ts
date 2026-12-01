/**
 * POST /api/admin/seo/engines/[engine]/test — 连通性测试（探针任务）。
 *
 * 用 lib/seo/adapters/index.ts 的 resolveAdapter 对该引擎跑一次探针任务
 *（keyword='test'）；不计入快照，记审计；无凭证时返回 {status:'not_connected'}。
 *
 * 说明：适配器层由 Step 3 lane 落盘（lib/seo/adapters/index.ts）；本路由
 * 用变量路径动态 import，适配器未落盘时同样返回 not_connected（不抛错、
 * 不伪造已接入状态），Step 3 落盘后自动走真实适配器。
 */
import { guard, ok, fail, audit } from "../../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ engine: string }> }) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { engine } = await ctx.params;
  const { db, user } = g;
  const engineRow = await db
    .prepare("SELECT id, code, name, official_status FROM seo_engines WHERE code = ?")
    .bind(engine)
    .first<{ id: string; code: string; name: string; official_status: string }>();
  if (!engineRow) return fail("NOT_FOUND", "搜索引擎不存在", 404);

  let status = "not_connected";
  let detail = "";
  try {
    // 变量路径动态 import：模块缺失时 import 抛错，由 catch 兜底为 not_connected。
    const specifier: string = "@/lib/seo/adapters/index";
    const mod = (await import(specifier)) as {
      resolveAdapter?: (engine: string) => unknown;
    };
    const resolveAdapter = mod.resolveAdapter;
    if (typeof resolveAdapter === "function") {
      const adapter = resolveAdapter(engine) as
        | ((db: unknown, task: Record<string, unknown>, provider: unknown) => Promise<{ status?: string; error?: string }>)
        | null
        | undefined;
      if (typeof adapter === "function") {
        const provider = await db
          .prepare("SELECT * FROM seo_providers WHERE id = (SELECT provider_id FROM seo_keyword_targets WHERE engine = ? LIMIT 1)")
          .bind(engine)
          .first<Record<string, unknown>>();
        const result = await adapter(db, {
          keyword: "test",
          engine,
          location_code: "global",
          language_code: "en",
          device: "desktop",
          depth: 10,
        }, provider ?? null);
        status = result?.status ?? "not_connected";
        detail = result?.error ?? "";
      }
    }
  } catch {
    status = "not_connected";
  }
  await audit(db, user, "seo_engine.test", "seo_engines", engine, { official_status: engineRow.official_status }, { status }, _req);
  return ok({ engine, status, error: detail || undefined });
}
