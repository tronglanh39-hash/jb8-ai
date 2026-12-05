/**
 * POST /api/admin/evaluation/updates/[id]/pin — 置顶开关（is_pinned 翻转；
 * 请求体可传 { pinned: boolean } 显式指定）。写审计 update_sort，
 * 失效 hub + 该品牌详情页缓存。
 * 置顶上限：公开流首屏只取前 MAX_PINNED=3 条置顶（lib/evaluation-updates.ts），
 * 后台不硬拒第 4 条置顶（超出的按时间流排，见 UPDATES_PLAN.md §4.2）。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  const body = await parseBody(req).catch(() => null);
  const want =
    body && typeof body === "object" && !Array.isArray(body) && typeof (body as Record<string, unknown>).pinned === "boolean"
      ? (body as Record<string, unknown>).pinned as boolean
      : null;
  try {
    const row = await g.db
      .prepare(`SELECT id, platform_slug AS platformSlug, module, title, is_pinned AS isPinned FROM evaluation_updates WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);
    const next = want === null ? Number(row.isPinned) === 0 : want;
    if ((Number(row.isPinned) === 1) === next) {
      return ok({ id, isPinned: next, already: true });
    }
    await g.db.batch([
      g.db
        .prepare(`UPDATE evaluation_updates SET is_pinned = ?, updated_at = datetime('now') WHERE id = ?`)
        .bind(next ? 1 : 0, id),
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as "betting" | "cex" | "dex",
        action: "update_sort",
        fieldName: "is_pinned",
        oldValue: String(Number(row.isPinned)),
        newValue: String(next ? 1 : 0),
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_update_pin", "evaluation_update", String(id), { isPinned: Number(row.isPinned) === 1 }, { isPinned: next }, req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, isPinned: next });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
