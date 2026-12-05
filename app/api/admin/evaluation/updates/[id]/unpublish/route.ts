/**
 * POST /api/admin/evaluation/updates/[id]/unpublish — 下架回草稿
 * （published → draft；前台立即不可见）。已是 draft 时幂等返回，
 * 不重复写审计。写审计 update_unpublish，失效 hub + 该品牌详情页缓存。
 */
import { guard, ok, fail, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`SELECT id, platform_slug AS platformSlug, module, title, status FROM evaluation_updates WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);
    if (row.status === "draft") return ok({ id, status: "draft", already: true });
    if (row.status === "archived") return fail("VALIDATION", "已归档的动态无需下架", 400);
    await g.db.batch([
      g.db
        .prepare(`UPDATE evaluation_updates SET status = 'draft', updated_at = datetime('now') WHERE id = ?`)
        .bind(id),
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as "betting" | "cex" | "dex",
        action: "update_unpublish",
        fieldName: "status",
        oldValue: "published",
        newValue: "draft",
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_update_unpublish", "evaluation_update", String(id), { status: "published" }, { status: "draft" }, req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, status: "draft" });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
