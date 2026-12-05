/**
 * /api/admin/games/[id] — JB8 游戏单条管理（fun-removal 阶段 3，迁移 089）。
 * PATCH：编辑字段；status 只能为 draft / published / archived，
 * 发布时写 published_at，下架/归档时保留原 published_at；restore=true 恢复软删除。
 * DELETE：软删除（deleted_at），不物理删行。
 */
import {
  guard, ok, fail, parseBody, asStr, asInt, asBool,
  isHttpUrl, isUniqueViolation, nowIso, audit,
} from "../../_lib";
import { isValidGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, title, summary, description, rules, category_id, provider_id, status, featured, sort_order, play_url, logo_path, cover_color, published_at, created_by, updated_by, deleted_at, created_at, updated_at";

/** GET /api/admin/games/[id] — 详情。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("games");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db.prepare(`SELECT ${SELECT} FROM games WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "游戏不存在", 404);
  return ok(row);
}

/** PATCH /api/admin/games/[id] — 编辑 / 上下架 / 恢复。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM games WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "游戏不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (before.deleted_at && !asBool(body.restore)) {
    return fail("VALIDATION", "已删除的游戏请先恢复再编辑", 400);
  }
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isValidGameSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM games WHERE slug = ? AND id != ? AND deleted_at IS NULL").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.title !== undefined) {
    if (!asStr(body.title)) return fail("VALIDATION", "标题不能为空", 400);
    patch.title = asStr(body.title);
  }
  if (body.play_url !== undefined) {
    const playUrl = asStr(body.play_url);
    if (playUrl && !isHttpUrl(playUrl)) return fail("VALIDATION", "试玩链接须为 http(s) URL，留空则不显示试玩入口", 400);
    patch.play_url = playUrl;
  }
  if (body.status !== undefined) {
    const status = asStr(body.status);
    if (!["draft", "published", "archived"].includes(status)) {
      return fail("VALIDATION", "状态只能为 draft / published / archived", 400);
    }
    patch.status = status;
    if (status === "published" && !before.published_at) patch.published_at = nowIso();
  }
  if (body.category_id !== undefined) {
    const categoryId = asStr(body.category_id);
    if (categoryId) {
      const cat = await db.prepare("SELECT id FROM game_categories WHERE id = ?").bind(categoryId).first();
      if (!cat) return fail("VALIDATION", "分类不存在", 400);
    }
    patch.category_id = categoryId;
  }
  if (body.provider_id !== undefined) {
    const providerId = asStr(body.provider_id);
    if (providerId) {
      const prov = await db.prepare("SELECT id FROM game_providers WHERE id = ?").bind(providerId).first();
      if (!prov) return fail("VALIDATION", "供应商不存在", 400);
    }
    patch.provider_id = providerId;
  }
  for (const f of ["summary", "description", "rules", "logo_path", "cover_color"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.featured !== undefined) patch.featured = asBool(body.featured) ? 1 : 0;
  if (asBool(body.restore)) patch.deleted_at = null;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE games SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM games WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "game.update", "games", id, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/games/[id] — 软删除。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM games WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "游戏不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "游戏已删除", 400);
  const now = nowIso();
  await db.prepare("UPDATE games SET deleted_at = ?, updated_by = ?, updated_at = ? WHERE id = ?").bind(now, user.id, now, id).run();
  await audit(db, user, "game.delete", "games", id, before, { ...before, deleted_at: now }, req);
  return ok({ id, deleted_at: now });
}
