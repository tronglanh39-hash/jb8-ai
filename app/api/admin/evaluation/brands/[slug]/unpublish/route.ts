/**
 * POST /api/admin/evaluation/brands/[slug]/unpublish — 下架品牌（回到草稿）。
 * 前端仅读已发布数据，下架后品牌立即从排行榜与详情页消失。
 */
import { revalidatePath } from "next/cache";
import { guard, ok, fail, audit, asStr, ADMIN_LOCALES, revalidatePlatformDetail } from "../../../../_lib";
import { getEvaluationModule, type ModuleId } from "@/lib/evaluation";
import { unpublishBrand } from "@/lib/evaluation-admin";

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
  try {
    await unpublishBrand(g.db, moduleId, slug, g.user.email);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "下架失败";
    return fail(msg === "品牌不存在" ? "NOT_FOUND" : "VALIDATION", msg, msg === "品牌不存在" ? 404 : 400);
  }
  await audit(g.db, g.user, "evaluation_unpublish", "evaluation_meta", `${moduleId}:${slug}`, null, { status: "draft" }, req);
  revalidatePlatformDetail(slug);
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/evaluation`, "page");
    } catch {
      // 缓存失效失败不阻塞下架。
    }
  }
  return ok({ slug, module: moduleId, status: "draft" });
}
