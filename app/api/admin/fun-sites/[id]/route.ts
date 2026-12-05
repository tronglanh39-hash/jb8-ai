import { guard, ok, fail, parseBody, asStr, asInt, asBool, isHttpUrl, isSlug, isUniqueViolation, nowIso, audit } from '../../_lib';

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, title, summary, url, category, cover_color, logo_path, views, likes, featured, status, sort_order, source, submitter, review_note, reviewed_by, link_status, link_checked_at, deleted_at, created_at, updated_at";

/** GET /api/admin/fun-sites/[id] — 详情，附带举报与审核记录。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db.prepare(`SELECT ${SELECT} FROM fun_sites WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "趣站不存在", 404);
  const { results: reports } = await g.db.prepare("SELECT * FROM fun_site_reports WHERE site_id = ? ORDER BY created_at DESC").bind(id).all<Record<string, unknown>>();
  const { results: reviews } = await g.db.prepare("SELECT * FROM fun_site_reviews WHERE site_id = ? ORDER BY created_at DESC LIMIT 20").bind(id).all<Record<string, unknown>>();
  return ok({ ...row, reports, reviews });
}

/** PATCH /api/admin/fun-sites/[id] — 编辑趣站。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM fun_sites WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "趣站不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的趣站请先恢复再编辑", 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM fun_sites WHERE slug = ? AND id != ? AND deleted_at IS NULL").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.title !== undefined) {
    if (!asStr(body.title)) return fail("VALIDATION", "标题不能为空", 400);
    patch.title = asStr(body.title);
  }
  if (body.url !== undefined) {
    if (!isHttpUrl(asStr(body.url))) return fail("VALIDATION", "链接须为 http(s) URL", 400);
    patch.url = asStr(body.url);
  }
  for (const f of ["summary", "category", "cover_color", "logo_path", "review_note"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.featured !== undefined) patch.featured = asBool(body.featured) ? 1 : 0;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE fun_sites SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM fun_sites WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "fun_site.update", "fun_sites", id, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/fun-sites/[id] — 软删除。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, title FROM fun_sites WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "趣站不存在或已删除", 404);
  await db.prepare("UPDATE fun_sites SET deleted_at = ?, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), id).run();
  await audit(db, user, "fun_site.delete", "fun_sites", id, before, { deleted_at: nowIso() }, req);
  return ok({ id, deleted: true });
}
