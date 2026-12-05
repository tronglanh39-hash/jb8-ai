/**
 * POST /api/admin/evaluation/updates/[id]/publish — 发布（draft/archived → published）。
 * 已是 published 时幂等返回，不重复写审计。写审计 update_publish，
 * 失效 hub + 该品牌详情页缓存。
 */
import { guard, ok, fail, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { getAi } from "@/lib/workers-ai";
import {
  enqueueUpdateTranslations,
  translateUpdateToAllLocales,
} from "@/lib/update-translations";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`SELECT id, platform_slug AS platformSlug, module, title, summary, status FROM evaluation_updates WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);
    if (row.status === "published") return ok({ id, status: "published", already: true });
    await g.db.batch([
      g.db
        .prepare(`UPDATE evaluation_updates SET status = 'published', updated_at = datetime('now') WHERE id = ?`)
        .bind(id),
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as "betting" | "cex" | "dex",
        action: "update_publish",
        fieldName: "status",
        oldValue: String(row.status),
        newValue: "published",
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_update_publish", "evaluation_update", String(id), { status: row.status }, { status: "published" }, req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    // 发布即译（迁移 080，Workers AI）：同步译完 9 语种；AI 不可用时插 pending 行
    // 由定时扫补译。翻译失败不影响发布结果（函数内部兜底不抛错）。
    try {
      const update = {
        id,
        title: String(row.title ?? ""),
        summary: (row.summary as string | null) ?? null,
      };
      const ai = getAi();
      if (ai) {
        await translateUpdateToAllLocales(ai, g.db, update);
      } else {
        await enqueueUpdateTranslations(g.db, update);
      }
    } catch {
      // 翻译失败不阻塞发布。
    }
    return ok({ id, status: "published" });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
