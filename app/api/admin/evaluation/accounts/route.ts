/**
 * GET /api/admin/evaluation/accounts — 账号列表（按模块/品牌/渠道/状态筛选；分页）。
 * POST /api/admin/evaluation/accounts — 新建账号（复用 accounts.json 批量校验，
 * 含 4 处导入注意事项；重复 (slug, channel, handle) 返回 409）。
 * 迁移 066 未应用时：GET 返回空页，POST 返回 503。
 */
import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, audit } from "../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateAccountsDoc } from "@/lib/evaluation-updates-import";
import type { ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

export const ACCOUNT_ROW_SELECT = `SELECT id, platform_slug AS platformSlug, module, channel,
  handle, url, display_name AS displayName, is_official AS isOfficial,
  auto_publish AS autoPublish, status, created_at AS createdAt, updated_at AS updatedAt
FROM evaluation_accounts`;

const VALID_MODULES: ModuleId[] = ["betting", "cex", "dex"];

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const moduleId = asStr(sp.get("module"));
  const brand = asStr(sp.get("brand"));
  const channel = asStr(sp.get("channel"));
  const status = asStr(sp.get("status"));
  if (moduleId && !(VALID_MODULES as readonly string[]).includes(moduleId)) {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  if (status && status !== "active" && status !== "paused") {
    return fail("VALIDATION", "status 须为 active / paused", 400);
  }
  const { page, limit } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (moduleId) { conds.push("module = ?"); args.push(moduleId); }
  if (brand) { conds.push("platform_slug = ?"); args.push(brand); }
  if (channel) { conds.push("channel = ?"); args.push(channel); }
  if (status) { conds.push("status = ?"); args.push(status); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  try {
    const total = await g.db
      .prepare(`SELECT COUNT(*) AS c FROM evaluation_accounts ${where}`)
      .bind(...args)
      .first<{ c: number }>();
    const { results } = await g.db
      .prepare(
        `${ACCOUNT_ROW_SELECT} ${where} ORDER BY platform_slug, channel, handle LIMIT ? OFFSET ?`,
      )
      .bind(...args, limit, (page - 1) * limit)
      .all<Record<string, unknown>>();
    return ok(pageResult(results, total?.c ?? 0, page, limit));
  } catch (e) {
    if (isUpdatesUnavailableError(e)) return ok(pageResult([], 0, page, limit));
    throw e;
  }
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  // 复用批量校验（单条包成一批；含 4 处导入注意事项）。
  const v = validateAccountsDoc({ accounts: [body] });
  if (!v.ok) return fail("VALIDATION", v.errors.join("；"), 400);
  const a = v.accounts[0];
  try {
    const existing = await g.db
      .prepare(
        `SELECT id FROM evaluation_accounts WHERE platform_slug = ? AND channel = ? AND handle = ?`,
      )
      .bind(a.platformSlug, a.channel, a.handle)
      .first<{ id: number }>();
    if (existing) {
      return fail("CONFLICT", `账号已存在：${a.platformSlug} / ${a.channel} / ${a.handle}`, 409);
    }
    const [inserted] = await g.db.batch([
      g.db
        .prepare(
          `INSERT INTO evaluation_accounts
           (platform_slug, module, channel, handle, url, display_name, is_official, auto_publish, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          a.platformSlug, a.module, a.channel, a.handle, a.url, a.displayName,
          a.isOfficial ? 1 : 0, a.autoPublish ? 1 : 0, a.status,
        ),
    ]);
    void inserted;
    // 不依赖 meta.last_row_id（fake-d1 不提供，真实 D1 跨调用也不可靠）：
    // 按唯一键 (platform_slug, channel, handle) 回查新建行 id。
    const created = await g.db
      .prepare(
        `SELECT id FROM evaluation_accounts WHERE platform_slug = ? AND channel = ? AND handle = ?`,
      )
      .bind(a.platformSlug, a.channel, a.handle)
      .first<{ id: number }>();
    const id = Number(created?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail("INTERNAL", "新建账号后回查 id 失败", 500);
    }
    await g.db.batch([
      evalAuditStatement(g.db, {
        platformSlug: a.platformSlug,
        module: a.module,
        action: "account_create",
        fieldName: "handle",
        oldValue: null,
        newValue: `${a.channel}:${a.handle}`,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_account_create", "evaluation_account", String(id), null, { platformSlug: a.platformSlug, channel: a.channel, handle: a.handle }, req);
    return ok({ id, warnings: v.warnings });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
