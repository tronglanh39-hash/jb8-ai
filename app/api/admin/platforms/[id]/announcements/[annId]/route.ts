import {
  guard, ok, fail, parseBody, asStr, asInt, audit, nowIso,
} from '../../../../_lib';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

const SELECT = "id, platform_id, locale, title, body, sort_order, status, published_at, created_at, updated_at";

/** PATCH /api/admin/platforms/[id]/announcements/[annId] — 编辑一条公告。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; annId: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id, annId } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM platform_announcements WHERE id = ? AND platform_id = ?`).bind(annId, id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "公告不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  for (const f of ["title", "body"] as const) {
    if (body[f] !== undefined) {
      if (!asStr(body[f])) return fail("VALIDATION", `${f} 不能为空`, 400);
      patch[f] = asStr(body[f]);
    }
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.status !== undefined) {
    if (!["draft", "published"].includes(asStr(body.status))) return fail("VALIDATION", "status 须为 draft/published", 400);
    patch.status = asStr(body.status);
    // 草稿→发布时补 published_at；发布→草稿时清空。
    if (asStr(body.status) === "published" && !before.published_at) patch.published_at = nowIso();
    if (asStr(body.status) === "draft") patch.published_at = null;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
  await db.prepare(`UPDATE platform_announcements SET ${sets} WHERE id = ?`).bind(...Object.values(patch), annId).run();
  const after = await db.prepare(`SELECT ${SELECT} FROM platform_announcements WHERE id = ?`).bind(annId).first<Record<string, unknown>>();
  await audit(db, user, "platform_announcement.update", "platform_announcements", annId, before, after, req);
  return ok({ ...after, completeness: await platformCompleteness(db, id) });
}

/** DELETE /api/admin/platforms/[id]/announcements/[annId] — 删除一条公告（记审计）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string; annId: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id, annId } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM platform_announcements WHERE id = ? AND platform_id = ?`).bind(annId, id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "公告不存在", 404);
  await db.prepare("DELETE FROM platform_announcements WHERE id = ?").bind(annId).run();
  await audit(db, user, "platform_announcement.delete", "platform_announcements", annId, before, null, req);
  return ok({ id: annId, deleted: true });
}
