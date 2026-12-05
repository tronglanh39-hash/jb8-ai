/**
 * POST /api/admin/platform-events/[id]/publish — 发布（draft/archived → published）。
 * 发布守卫（设计文档 §2.4 第 2 层）：发布前重读该行，source_url 为空/非法、
 * title 为空、platform_slug 不在 platforms 表 → 400 拒绝发布，行保持 draft，
 * 返回体写明原因。已是 published 时幂等返回，不重复写审计。
 * 成功后调 revalidatePlatformDetail，详情页下一请求即见。
 */
import { guard, ok, fail, audit, revalidatePlatformDetail } from "../../../_lib";
import { isMajorEventsUnavailableError } from "@/lib/platform-events";
import { platformExists } from "../../route";
import { isHttpUrlString } from "@/lib/evaluation-updates-import";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`SELECT id, platform_slug AS platformSlug, title, source_url AS sourceUrl, status FROM platform_major_events WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "事件不存在", 404);
    if (row.status === "published") return ok({ id, status: "published", already: true });
    // 发布守卫：逐项检查，原因写明，行保持 draft。
    if (typeof row.title !== "string" || row.title.trim() === "") {
      return fail("VALIDATION", "发布失败：标题为空", 400);
    }
    const sourceUrl = typeof row.sourceUrl === "string" ? row.sourceUrl.trim() : "";
    if (!sourceUrl || !isHttpUrlString(sourceUrl)) {
      return fail("VALIDATION", "发布失败：来源链接为空或不是 http(s) URL", 400);
    }
    if (!(await platformExists(g.db, String(row.platformSlug)))) {
      return fail("VALIDATION", `发布失败：平台不存在或已下架：${String(row.platformSlug)}`, 400);
    }
    await g.db
      .prepare(`UPDATE platform_major_events SET status = 'published', updated_at = datetime('now'), updated_by = ? WHERE id = ?`)
      .bind(g.user.email, id)
      .run();
    await audit(g.db, g.user, "platform_event.publish", "platform_major_event", String(id), { status: row.status }, { status: "published" }, req);
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, status: "published" });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return fail("MIGRATION", "迁移 071 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
