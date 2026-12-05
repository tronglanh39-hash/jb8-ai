/**
 * POST /api/admin/platform-events/[id]/pin — 置顶开关（is_pinned 翻转；
 * 请求体可传 { pinned: boolean } 显式指定）。
 * 置顶上限：同一平台置顶事件最多 MAX_PINNED=3 条（公开流首屏只取前 3 条
 * 置顶）；再置顶第 4 条时 400 拒绝。取消置顶不受限。
 * 成功后调 revalidatePlatformDetail。
 */
import { guard, ok, fail, parseBody, audit, revalidatePlatformDetail } from "../../../_lib";
import { isMajorEventsUnavailableError } from "@/lib/platform-events";
import { countPinnedEvents } from "../../route";
import { MAX_PINNED } from "@/lib/evaluation-updates";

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
      .prepare(`SELECT id, platform_slug AS platformSlug, title, is_pinned AS isPinned FROM platform_major_events WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "事件不存在", 404);
    const current = Number(row.isPinned) === 1;
    const next = want === null ? !current : want;
    if (current === next) {
      return ok({ id, isPinned: next, already: true });
    }
    if (next && (await countPinnedEvents(g.db, String(row.platformSlug))) >= MAX_PINNED) {
      return fail("VALIDATION", `该平台置顶事件已达 ${MAX_PINNED} 条上限`, 400);
    }
    await g.db
      .prepare(`UPDATE platform_major_events SET is_pinned = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?`)
      .bind(next ? 1 : 0, g.user.email, id)
      .run();
    await audit(g.db, g.user, "platform_event.pin", "platform_major_event", String(id), { isPinned: current }, { isPinned: next }, req);
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, isPinned: next });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return fail("MIGRATION", "迁移 071 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
