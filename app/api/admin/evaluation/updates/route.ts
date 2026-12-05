/**
 * GET /api/admin/evaluation/updates — 动态列表（草稿/已发布/已归档）。
 * ?status=&module=&brand=&channel=&kind=&page=&limit=。
 * POST /api/admin/evaluation/updates — 手工新建一条动态（默认 draft）。
 * 迁移 066 未应用时：GET 返回空页（与六维后台的缺表回退同约定），
 * POST 返回 503（写操作须等迁移应用）。
 */
import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, audit } from "../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateUpdatesBatch } from "@/lib/evaluation-updates-import";
import type { ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

export const UPDATE_ROW_SELECT = `SELECT u.id, u.platform_slug AS platformSlug, u.module,
  u.account_id AS accountId, u.channel, u.kind, u.title, u.summary, u.url,
  u.media_url AS mediaUrl, u.published_at AS publishedAt, u.status,
  u.sort_order AS sortOrder, u.is_pinned AS isPinned, u.source_batch AS sourceBatch,
  u.verified, u.created_by AS createdBy, u.created_at AS createdAt,
  u.updated_at AS updatedAt, a.handle AS accountHandle
FROM evaluation_updates u LEFT JOIN evaluation_accounts a ON a.id = u.account_id`;

const VALID_STATUSES = ["draft", "published", "archived"] as const;
const VALID_MODULES: ModuleId[] = ["betting", "cex", "dex"];

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const status = asStr(sp.get("status"));
  const moduleId = asStr(sp.get("module"));
  const brand = asStr(sp.get("brand"));
  const channel = asStr(sp.get("channel"));
  const kind = asStr(sp.get("kind"));
  if (status && !(VALID_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft / published / archived", 400);
  }
  if (moduleId && !(VALID_MODULES as readonly string[]).includes(moduleId)) {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  if (kind && kind !== "official" && kind !== "hot") {
    return fail("VALIDATION", "kind 须为 official / hot", 400);
  }
  const { page, limit } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) { conds.push("u.status = ?"); args.push(status); }
  if (moduleId) { conds.push("u.module = ?"); args.push(moduleId); }
  if (brand) { conds.push("u.platform_slug = ?"); args.push(brand); }
  if (channel) { conds.push("u.channel = ?"); args.push(channel); }
  if (kind) { conds.push("u.kind = ?"); args.push(kind); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  try {
    const total = await g.db
      .prepare(`SELECT COUNT(*) AS c FROM evaluation_updates u ${where}`)
      .bind(...args)
      .first<{ c: number }>();
    const { results } = await g.db
      .prepare(
        `${UPDATE_ROW_SELECT} ${where} ORDER BY u.published_at DESC, u.id DESC LIMIT ? OFFSET ?`,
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
  // 复用批量校验（单条包成一批；batch 固定为 manual）。
  const v = validateUpdatesBatch({ batch: "manual", items: [body] });
  if (!v.ok) return fail("VALIDATION", v.errors.join("；"), 400);
  const item = v.items[0];
  try {
    const stmts = [
      g.db
        .prepare(
          `INSERT INTO evaluation_updates
           (platform_slug, module, account_id, channel, kind, title, summary, url,
            media_url, published_at, status, sort_order, is_pinned, verified, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
        )
        .bind(
          item.platformSlug, item.module, null, item.channel, item.kind, item.title,
          item.summary, item.url, item.mediaUrl, item.publishedAt,
          typeof (body as Record<string, unknown>).sortOrder === "number"
            ? (body as Record<string, unknown>).sortOrder
            : 0,
          (body as Record<string, unknown>).isPinned === true ? 1 : 0,
          item.verified ? 1 : 0, g.user.email,
        ),
    ];
    const [inserted] = await g.db.batch(stmts);
    void inserted;
    // 不依赖 meta.last_row_id（fake-d1 不提供，真实 D1 跨调用也不可靠）：
    // 按唯一键 (platform_slug, url) 回查新建行 id。
    const created = await g.db
      .prepare(`SELECT id FROM evaluation_updates WHERE platform_slug = ? AND url = ?`)
      .bind(item.platformSlug, item.url)
      .first<{ id: number }>();
    const id = Number(created?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail("INTERNAL", "新建动态后回查 id 失败", 500);
    }
    await g.db.batch([
      evalAuditStatement(g.db, {
        platformSlug: item.platformSlug,
        module: item.module,
        action: "update_create",
        fieldName: "title",
        oldValue: null,
        newValue: item.title,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_update_create", "evaluation_update", String(id), null, { title: item.title, platformSlug: item.platformSlug }, req);
    return ok({ id });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
