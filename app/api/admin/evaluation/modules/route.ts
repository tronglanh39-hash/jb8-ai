/**
 * /api/admin/evaluation/modules — 模块列表与权重编辑。
 * GET：模块列表（维度、权重、评级标尺、状态）。
 * PUT：改某模块维度与权重（合计必须 100；保存即重算该模块草稿品牌综合分与评级，写审计）。
 */
import { guard, ok, fail, parseBody, audit, asStr } from "../../_lib";
import { getEvaluationModule, listEvaluationModules, weightsSumTo100 } from "@/lib/evaluation";
import { saveModuleDimensions } from "@/lib/evaluation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const modules = await listEvaluationModules(g.db);
  return ok({ items: modules });
}

export async function PUT(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const moduleId = asStr(body.module);
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const dimensions = body.dimensions;
  if (!Array.isArray(dimensions) || dimensions.length !== 6) {
    return fail("VALIDATION", "dimensions 须为 6 个维度的数组", 400);
  }
  const seen = new Set<string>();
  for (const d of dimensions as Array<Record<string, unknown>>) {
    if (!d || typeof d !== "object") return fail("VALIDATION", "维度须为对象", 400);
    if (typeof d.key !== "string" || !d.key) return fail("VALIDATION", "维度 key 为必填", 400);
    if (seen.has(d.key)) return fail("VALIDATION", `维度 key 重复：${d.key}`, 400);
    seen.add(d.key);
    if (typeof d.name !== "string" || !d.name.trim()) return fail("VALIDATION", "维度名称为必填", 400);
    if (typeof d.weight !== "number" || !Number.isInteger(d.weight) || d.weight < 0 || d.weight > 100) {
      return fail("VALIDATION", "维度权重须为 0–100 的整数", 400);
    }
  }
  const dims = dimensions as Array<{ key: string; name: string; weight: number }>;
  if (!weightsSumTo100(dims)) return fail("VALIDATION", "维度权重合计须为 100", 400);
  const moduleDef = await getEvaluationModule(g.db, moduleId as "betting" | "cex" | "dex");
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在", 404);
  const oldKeys = moduleDef.dimensions.map((d) => d.key).sort().join(",");
  const newKeys = dims.map((d) => d.key).sort().join(",");
  if (oldKeys !== newKeys) {
    return fail("VALIDATION", "维度 key 集合不可变更（只能改名称与权重）", 400);
  }
  const result = await saveModuleDimensions(g.db, moduleId as "betting" | "cex" | "dex", dims, g.user.email);
  await audit(g.db, g.user, "evaluation_weights_update", "evaluation_module", moduleId, moduleDef.dimensions, dims, req);
  return ok({ module: moduleId, recomputed: result.recomputed });
}
