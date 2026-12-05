/**
 * PUT /api/admin/evaluation/accounts/[id] — 编辑账号
 * （渠道/handle/链接/显示名/is_official/auto_publish/status 开关；
 * platformSlug/module 不改）。编辑走“合并后整行校验”
 * （validateAccountsDoc，含 4 处导入注意事项），每改一字段写一行
 * evaluation_audit（account_update）。
 * DELETE /api/admin/evaluation/accounts/[id] — 删除账号。
 * 该账号的历史动态保留，account_id 不置空（只断关联展示不断数据）。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateAccountsDoc } from "@/lib/evaluation-updates-import";
import { ACCOUNT_ROW_SELECT } from "../route";
import type { ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const EDITABLE = ["channel", "handle", "url", "displayName", "isOfficial", "autoPublish", "status"] as const;

export async function PUT(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  const body = await parseBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const b = body as Record<string, unknown>;
  for (const k of Object.keys(b)) {
    if (!(EDITABLE as readonly string[]).includes(k) && k !== "reason") {
      return fail("VALIDATION", `不可编辑字段：${k}`, 400);
    }
  }
  try {
    const row = await g.db
      .prepare(`${ACCOUNT_ROW_SELECT} WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "账号不存在", 404);
    // 合并现有行 + 本次改动，走整行校验（复用批量校验与注意事项）。
    const merged = {
      platformSlug: String(row.platformSlug),
      module: String(row.module),
      channel: b.channel ?? String(row.channel),
      handle: b.handle ?? String(row.handle),
      url: b.url ?? String(row.url),
      displayName: b.displayName ?? (row.displayName as string | null),
      isOfficial: b.isOfficial ?? Number(row.isOfficial) === 1,
      autoPublish: b.autoPublish ?? Number(row.autoPublish) === 1,
      status: b.status ?? String(row.status),
    };
    const v = validateAccountsDoc({ accounts: [merged] });
    if (!v.ok) return fail("VALIDATION", v.errors.join("；"), 400);
    const a = v.accounts[0];
    const columns: Array<[string, string, unknown, unknown]> = [
      ["channel", "channel", row.channel, a.channel],
      ["handle", "handle", row.handle, a.handle],
      ["url", "url", row.url, a.url],
      ["displayName", "display_name", row.displayName, a.displayName],
      ["isOfficial", "is_official", Number(row.isOfficial) === 1, a.isOfficial],
      ["autoPublish", "auto_publish", Number(row.autoPublish) === 1, a.autoPublish],
      ["status", "status", row.status, a.status],
    ];
    const changed = columns.filter(([, , oldV, newV]) => String(oldV ?? "") !== String(newV ?? ""));
    if (changed.length === 0) return ok({ id, changed: 0, warnings: v.warnings });
    const sets = changed.map(([, col]) => `${col} = ?`);
    sets.push("updated_at = datetime('now')");
    // 唯一键冲突（slug, channel, handle）时由 DB 拒绝并转为 409。
    try {
      await g.db
        .prepare(`UPDATE evaluation_accounts SET ${sets.join(", ")} WHERE id = ?`)
        .bind(...changed.map(([, , , newV]) => (typeof newV === "boolean" ? (newV ? 1 : 0) : newV)), id)
        .run();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (/UNIQUE constraint failed/i.test(m)) {
        return fail("CONFLICT", "该 (品牌, 渠道, 账号) 已存在另一条记录", 409);
      }
      throw e;
    }
    const auditStmts = changed.map(([field, , oldV, newV]) =>
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as ModuleId,
        action: "account_update",
        fieldName: field,
        oldValue: oldV === null ? null : String(oldV),
        newValue: newV === null ? null : String(newV),
        operator: g.user.email,
        reason: typeof b.reason === "string" ? b.reason : null,
      }),
    );
    await g.db.batch(auditStmts);
    await audit(g.db, g.user, "evaluation_account_update", "evaluation_account", String(id), Object.fromEntries(changed.map(([f, , o]) => [f, o])), Object.fromEntries(changed.map(([f, , , n]) => [f, n])), req);
    revalidateEvaluationHub();
    revalidatePlatformDetail(String(row.platformSlug));
    return ok({ id, changed: changed.length, warnings: v.warnings });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail("VALIDATION", "id 须为正整数", 400);
  try {
    const row = await g.db
      .prepare(`${ACCOUNT_ROW_SELECT} WHERE id = ?`)
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return fail("NOT_FOUND", "账号不存在", 404);
    await g.db.batch([
      g.db.prepare(`DELETE FROM evaluation_accounts WHERE id = ?`).bind(id),
      evalAuditStatement(g.db, {
        platformSlug: String(row.platformSlug),
        module: row.module as ModuleId,
        action: "account_delete",
        fieldName: "handle",
        oldValue: `${String(row.channel)}:${String(row.handle)}`,
        newValue: null,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_account_delete", "evaluation_account", String(id), { platformSlug: row.platformSlug, channel: row.channel, handle: row.handle }, null, req);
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
