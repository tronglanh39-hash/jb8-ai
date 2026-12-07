import {
  guard, ok, fail, parseBody, asStr, asInt, audit, nowIso,
  revalidateHome, revalidatePlatformDetail } from '../../../../_lib';
import { isValidExpiryDate } from '@/lib/detail-sections';
import { isMissingColumnError } from '@/lib/d1';
import type { D1Like } from '@/lib/d1';

export const dynamic = "force-dynamic";

/**
 * F 组：平台详情页三区单行管理（migration-012）。
 * PATCH 只改本行内容（title/body/sort_order/status），不改 locale/section
 * （换语言或换区请用 POST upsert）；DELETE 删行后前台回退到类别模板/平台覆盖。
 */

const SELECT =
  "id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at";
// F3（C5 兼容）：旧库无 expires_at 列（migration-029 未应用）时回退到无该列的查询。
const SELECT_NO_EXPIRY = SELECT.replace(", expires_at", "");
const NOT_READY_029 = "expires_at 列缺失：请先应用 database/migration-029-f3-data-fixes.sql 后再设置到期日";

/** 单行读（缺列时回退无 expires_at 查询）。 */
async function selectSection(db: D1Like, where: string, ...args: unknown[]) {
  try {
    return await db.prepare(`SELECT ${SELECT} FROM platform_detail_sections WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  } catch (e) {
    if (!isMissingColumnError(e)) throw e;
    return db.prepare(`SELECT ${SELECT_NO_EXPIRY} FROM platform_detail_sections WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  }
}

function isMissingTable(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /no such table/i.test(m);
}

const NOT_READY = "详情三区表未就绪：请先应用 database/migration-012-detail-sections.sql（D 组）";

/** PATCH /api/admin/platforms/[id]/detail-sections/[sectionId] — 改标题/正文/排序/状态。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; sectionId: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id, sectionId } = await ctx.params;
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  let before: Record<string, unknown> | null;
  try {
    before = await selectSection(db, "id = ? AND platform_id = ?", sectionId, id);
  } catch (e) {
    if (isMissingTable(e)) return fail("NOT_READY", NOT_READY, 503);
    throw e;
  }
  if (!before) return fail("NOT_FOUND", "详情区不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.title !== undefined) patch.title = asStr(body.title) || null;
  if (body.body !== undefined) {
    if (!asStr(body.body)) return fail("VALIDATION", "body 不能为空", 400);
    patch.body = asStr(body.body);
  }
  if (body.sort_order !== undefined) {
    const v = asInt(body.sort_order, 0);
    if (v < 0) return fail("VALIDATION", "sort_order 须为 >= 0 的整数", 400);
    patch.sort_order = v;
  }
  if (body.status !== undefined) {
    if (!["draft", "published"].includes(asStr(body.status))) return fail("VALIDATION", "status 须为 draft 或 published", 400);
    patch.status = asStr(body.status);
  }
  // F3（C5）：到期日 YYYY-MM-DD，留空 = 清除到期（不过期）。
  if (body.expires_at !== undefined) {
    const v = asStr(body.expires_at) || null;
    if (!isValidExpiryDate(v)) return fail("VALIDATION", "expires_at 须为 YYYY-MM-DD 有效日期，留空表示不过期", 400);
    patch.expires_at = v;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  const runUpdate = async (p: Record<string, unknown>) => {
    const sets = Object.keys(p).map((k) => `${k} = ?`).join(", ");
    await db.prepare(`UPDATE platform_detail_sections SET ${sets} WHERE id = ?`).bind(...Object.values(p), sectionId).run();
  };
  try {
    await runUpdate(patch);
  } catch (e) {
    if (isMissingColumnError(e) && patch.expires_at === null) {
      // 旧库无 expires_at 列且只是清除到期（空值）：去掉该列重试，不阻塞保存。
      const rest = { ...patch };
      delete rest.expires_at;
      await runUpdate(rest);
    } else if (isMissingColumnError(e)) {
      return fail("NOT_READY", NOT_READY_029, 503);
    } else {
      throw e;
    }
  }
  const after = await selectSection(db, "id = ?", sectionId);
  await audit(db, user, "platform.detail_section.update", "platform_detail_sections", sectionId, before, after, req);
  revalidateHome();
  revalidatePlatformDetail(platform.slug);
  return ok({ item: after });
}

/** DELETE /api/admin/platforms/[id]/detail-sections/[sectionId] — 删行（前台回退到模板/覆盖）。 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; sectionId: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id, sectionId } = await ctx.params;
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  let before: Record<string, unknown> | null;
  try {
    before = await selectSection(db, "id = ? AND platform_id = ?", sectionId, id);
  } catch (e) {
    if (isMissingTable(e)) return fail("NOT_READY", NOT_READY, 503);
    throw e;
  }
  if (!before) return fail("NOT_FOUND", "详情区不存在", 404);
  await db.prepare("DELETE FROM platform_detail_sections WHERE id = ?").bind(sectionId).run();
  await audit(db, user, "platform.detail_section.delete", "platform_detail_sections", sectionId, before, null, _req);
  revalidateHome();
  revalidatePlatformDetail(platform.slug);
  return ok({ id: sectionId, deleted: true });
}
