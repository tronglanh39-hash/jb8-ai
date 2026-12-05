/**
 * PATCH /api/admin/platform-events/[id] — 部分字段编辑。
 * DELETE /api/admin/platform-events/[id] — 硬删。
 * 校验与新建同一规则（见 ../route.ts 的 validateEventFields）：
 * 已发布行把 source_url 清空 → PATCH 直接 400；平台 slug 改动时须在
 * platforms 表存在且未下架。审计 platform_event.update（old/new 写
 * title 与 status）/ platform_event.delete。
 * 迁移 071 未应用时写操作返回 503 MIGRATION；不存在的行返回 404。
 */
import { guard, ok, fail, parseBody, audit, revalidatePlatformDetail, isUniqueViolation } from "../../_lib";
import { isMajorEventsUnavailableError } from "@/lib/platform-events";
import {
  EVENT_ROW_SELECT,
  countPinnedEvents,
  platformExists,
  validateEventFields,
} from "../route";
import { MAX_PINNED } from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = parseId((await ctx.params).id);
  if (id === null) return fail("VALIDATION", "id 须为正整数", 400);
  const body = await parseBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const { errors, values } = validateEventFields(body, { partial: true });
  if (errors.length > 0) return fail("VALIDATION", errors.join("；"), 400);
  try {
    const row = await g.db
      .prepare(`${EVENT_ROW_SELECT} WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "事件不存在", 404);
    const oldSlug = String(row.platformSlug);
    const newSlug = values.platformSlug ?? oldSlug;
    if (values.platformSlug !== undefined && newSlug !== oldSlug) {
      if (!(await platformExists(g.db, newSlug))) {
        return fail("VALIDATION", `平台不存在或已下架：${newSlug}`, 400);
      }
    }
    if (values.isPinned === true && Number(row.isPinned) !== 1) {
      if ((await countPinnedEvents(g.db, newSlug)) >= MAX_PINNED) {
        return fail("VALIDATION", `该平台置顶事件已达 ${MAX_PINNED} 条上限`, 400);
      }
    }

    // 只更新提供的字段；逐字段比对，记录变化供审计。
    const sets: string[] = [];
    const args: unknown[] = [];
    const changedOld: Record<string, unknown> = {};
    const changedNew: Record<string, unknown> = {};
    const take = (field: string, column: string, newVal: unknown) => {
      const oldVal = row[field] ?? null;
      const oldStr = oldVal === null ? null : String(oldVal);
      const newStr = newVal === null ? null : String(newVal);
      if (oldStr === newStr) return;
      sets.push(`${column} = ?`);
      args.push(newVal);
      changedOld[field] = oldVal;
      changedNew[field] = newVal;
    };
    if (values.platformSlug !== undefined) take("platformSlug", "platform_slug", values.platformSlug);
    if (values.title !== undefined) take("title", "title", values.title);
    if (values.summary !== undefined) take("summary", "summary", values.summary);
    if (values.eventType !== undefined) take("eventType", "event_type", values.eventType);
    if (values.sourceName !== undefined) take("sourceName", "source_name", values.sourceName);
    if (values.sourceUrl !== undefined) take("sourceUrl", "source_url", values.sourceUrl);
    if (values.publishedAt !== undefined) take("publishedAt", "published_at", values.publishedAt);
    if (values.sortOrder !== undefined) take("sortOrder", "sort_order", values.sortOrder);
    if (values.isPinned !== undefined) take("isPinned", "is_pinned", values.isPinned ? 1 : 0);

    if (sets.length === 0) return ok({ id, changed: 0 });
    sets.push("updated_at = datetime('now')", "updated_by = ?");
    args.push(g.user.email);
    await g.db
      .prepare(`UPDATE platform_major_events SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...args, id)
      .run();
    // 审计 old/new 写 title 与 status（status 本次未变，仍记录当前值）。
    await audit(
      g.db, g.user, "platform_event.update", "platform_major_event", String(id),
      { title: row.title, status: row.status, ...changedOld },
      { title: values.title ?? row.title, status: row.status, ...changedNew },
      req,
    );
    revalidatePlatformDetail(oldSlug);
    if (newSlug !== oldSlug) revalidatePlatformDetail(newSlug);
    return ok({ id, changed: sets.length - 2 });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return fail("MIGRATION", "迁移 071 未应用，请先执行迁移", 503);
    }
    if (isUniqueViolation(e)) {
      return fail("VALIDATION", "同一平台下该来源链接已存在", 409);
    }
    throw e;
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = parseId((await ctx.params).id);
  if (id === null) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`${EVENT_ROW_SELECT} WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "事件不存在", 404);
    await g.db
      .prepare(`DELETE FROM platform_major_events WHERE id = ?`)
      .bind(id)
      .run();
    await audit(g.db, g.user, "platform_event.delete", "platform_major_event", String(id), { title: row.title, platformSlug: row.platformSlug, status: row.status }, null, _req);
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, deleted: true });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return fail("MIGRATION", "迁移 071 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
