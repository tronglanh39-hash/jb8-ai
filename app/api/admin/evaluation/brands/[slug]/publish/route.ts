/**
 * POST /api/admin/evaluation/brands/[slug]/publish — 发布品牌。
 * 门槛：平台必须在站（platforms 表有该 slug）——BitStarz / Kings.game 无法发布。
 * 发布即锁定当前综合分/评级（published_version 递增），并刷新平台详情页与评测页缓存。
 */
import { revalidatePath } from "next/cache";
import { guard, ok, fail, audit, asStr, ADMIN_LOCALES, revalidatePlatformDetail } from "../../../../_lib";
import { getEvaluationModule, type ModuleId } from "@/lib/evaluation";
import { publishBrand, checkPublishReady, isBrandOnSite } from "@/lib/evaluation-admin";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const moduleId = (asStr(sp.get("module")) || "betting") as ModuleId;
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const moduleDef = await getEvaluationModule(g.db, moduleId);
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在（迁移 063 未应用）", 404);
  if (!(await isBrandOnSite(g.db, slug))) {
    return fail("VALIDATION", "该品牌尚未上架本站（无品牌页），不能发布", 400);
  }
  const problems = await checkPublishReady(g.db, moduleId, slug);
  if (problems.length > 0) {
    return fail("VALIDATION", `发布校验未通过：${problems.join("；")}`, 400);
  }
  let result: { composite: number; grade: string; version: number };
  try {
    result = await publishBrand(g.db, moduleId, slug, g.user.email);
  } catch (e) {
    return fail("VALIDATION", e instanceof Error ? e.message : "发布失败", 400);
  }
  await audit(g.db, g.user, "evaluation_publish", "evaluation_meta", `${moduleId}:${slug}`, null, { version: result.version }, req);
  revalidatePlatformDetail(slug);
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/evaluation`, "page");
    } catch {
      // 缓存失效失败不阻塞发布。
    }
  }
  return ok({ slug, module: moduleId, version: result.version, composite: result.composite, grade: result.grade });
}
