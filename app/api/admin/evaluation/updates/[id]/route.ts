/**
 * GET /api/admin/evaluation/updates/[id] — 单条详情（编辑回显用）。
 * PUT /api/admin/evaluation/updates/[id] — 编辑内容字段
 * （标题/摘要/链接/渠道/类型/发布时间/排序；状态走 publish/unpublish，
 * 置顶走 pin）。每改一字段写一行 evaluation_audit（update_edit）。
 * DELETE /api/admin/evaluation/updates/[id] — 硬删（update_delete）。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { isHttpUrlString, isUpdateChannel, isUpdateKind, parsePublishedAt } from "@/lib/evaluation-updates-import";
import { UPDATE_ROW_SELECT } from "../route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const g = await guard();
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`${UPDATE_ROW_SELECT} WHERE u.id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);
    return ok(row);
  } catch (e) {
    if (isUpdatesUnavailableError(e)) return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    throw e;
  }
}

export async function PUT(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  const body = await parseBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  try {
    const row = await g.db
      .prepare(`${UPDATE_ROW_SELECT} WHERE u.id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);

    // 字段级校验（与批量校验同一规则）；只更新提供的字段。
    const sets: string[] = [];
    const args: unknown[] = [];
    const changes: Array<{ field: string; oldValue: string | null; newValue: string | null }> = [];
    const b = body as Record<string, unknown>;
    const take = (field: string, column: string, validate: (v: unknown) => string | null, format?: (v: unknown) => unknown) => {
      if (b[field] === undefined) return;
      const err = validate(b[field]);
      if (err) throw new Error(`${field}：${err}`);
      const newVal = format ? format(b[field]) : b[field];
      const oldVal = row[field === "publishedAt" ? "publishedAt" : field] ?? null;
      const oldStr = oldVal === null ? null : String(oldVal);
      const newStr = newVal === null ? null : String(newVal);
      if (oldStr === newStr) return;
      sets.push(`${column} = ?`);
      args.push(newVal);
      changes.push({ field, oldValue: oldStr, newValue: newStr });
    };
    take("title", "title", (v) => (typeof v === "string" && v.trim() ? null : "须为非空字符串"), (v) => String(v).trim());
    take("summary", "summary", (v) => (v === null || typeof v === "string" ? null : "须为字符串"), (v) => (v === null ? null : String(v).trim() || null));
    take("url", "url", (v) => (isHttpUrlString(v) ? null : "须为 http(s) URL"), (v) => String(v).trim());
    take("mediaUrl", "media_url", (v) => (v === null || isHttpUrlString(v) ? null : "须为 http(s) URL"), (v) => (v === null ? null : String(v).trim()));
    take("channel", "channel", (v) => (isUpdateChannel(v) ? null : "须在 8 个渠道枚举内"));
    take("kind", "kind", (v) => (isUpdateKind(v) ? null : "须为 official / hot"));
    take("publishedAt", "published_at", (v) => (parsePublishedAt(v) ? null : "须为可解析的 ISO 日期"), (v) => parsePublishedAt(v));
    take("sortOrder", "sort_order", (v) => (typeof v === "number" && Number.isInteger(v) ? null : "须为整数"));

    if (sets.length === 0) return ok({ id, changed: 0 });
    sets.push("updated_at = datetime('now')");
    await g.db
      .prepare(`UPDATE evaluation_updates SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...args, id)
      .run();
    const auditStmts = changes.map((c) =>
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as "betting" | "cex" | "dex",
        action: "update_edit",
        fieldName: c.field,
        oldValue: c.oldValue,
        newValue: c.newValue,
        operator: g.user.email,
        reason: typeof b.reason === "string" ? b.reason : null,
      }),
    );
    await g.db.batch(auditStmts);
    await audit(g.db, g.user, "evaluation_update_edit", "evaluation_update", String(id), Object.fromEntries(changes.map((c) => [c.field, c.oldValue])), Object.fromEntries(changes.map((c) => [c.field, c.newValue])), req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, changed: changes.length });
  } catch (e) {
    if (e instanceof Error && /^(title|summary|url|mediaUrl|channel|kind|publishedAt|sortOrder)：/.test(e.message)) {
      return fail("VALIDATION", e.message, 400);
    }
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`${UPDATE_ROW_SELECT} WHERE u.id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "动态不存在", 404);
    await g.db.batch([
      g.db.prepare(`DELETE FROM evaluation_updates WHERE id = ?`).bind(id),
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as "betting" | "cex" | "dex",
        action: "update_delete",
        fieldName: "title",
        oldValue: String(row.title),
        newValue: null,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_update_delete", "evaluation_update", String(id), { title: row.title, platformSlug: row.platformSlug }, null, _req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, deleted: true });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
