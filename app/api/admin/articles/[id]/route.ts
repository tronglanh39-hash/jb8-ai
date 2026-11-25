import { guard, ok, fail, parseBody, asStr, isSlug, isUniqueViolation, nowIso, audit } from '../../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "published", "archived"];
const SELECT = "id, slug, title, body, category, cover_color, status, published_at, deleted_at, created_at, updated_at";

/** GET /api/admin/articles/[id] — 文章详情。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db.prepare(`SELECT ${SELECT} FROM articles WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "文章不存在", 404);
  return ok(row);
}

/** PATCH /api/admin/articles/[id] — 编辑文章（发布/归档改状态与 published_at）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM articles WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文章不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的文章请先恢复再编辑", 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM articles WHERE slug = ? AND id != ? AND deleted_at IS NULL").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.title !== undefined) {
    if (!asStr(body.title)) return fail("VALIDATION", "标题不能为空", 400);
    patch.title = asStr(body.title);
  }
  for (const f of ["body", "category", "cover_color"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(asStr(body.status))) return fail("VALIDATION", "status 须为 draft/published/archived", 400);
    patch.status = asStr(body.status);
    if (asStr(body.status) === "published" && !before.published_at) patch.published_at = nowIso();
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE articles SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM articles WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "article.update", "articles", id, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/articles/[id] — 软删除。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, title FROM articles WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文章不存在或已删除", 404);
  await db.prepare("UPDATE articles SET deleted_at = ?, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), id).run();
  await audit(db, user, "article.delete", "articles", id, before, { deleted_at: nowIso() }, req);
  return ok({ id, deleted: true });
}
