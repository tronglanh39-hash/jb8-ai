import {
  guard, ok, fail, parseBody, asStr, asInt, asBool,
  isHttpUrl, isSlug, isUniqueViolation, shiftPlatformSort,
  nowIso, audit,
} from '../../_lib';

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, deleted_at, created_at, updated_at";

/** GET /api/admin/platforms/[id] — 详情，附带被引用计数（Affiliate 事件、翻译）。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db.prepare(`SELECT ${SELECT} FROM platforms WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "平台不存在", 404);
  const aff = await g.db.prepare("SELECT COUNT(*) AS n FROM affiliate_events WHERE platform_slug = ?").bind(String(row.slug)).first<{ n: number }>();
  const tr = await g.db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = ?").bind(id).first<{ n: number }>();
  return ok({ ...row, references: { affiliateEvents: aff?.n ?? 0, translations: tr?.n ?? 0 } });
}

/** PATCH /api/admin/platforms/[id] — 编辑（平台替换 = 改 slug/名称/链接/分类）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM platforms WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "平台不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的平台请先恢复再编辑", 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM platforms WHERE slug = ? AND id != ? AND deleted_at IS NULL").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.category !== undefined) {
    const cat = await db.prepare("SELECT slug FROM platform_categories WHERE slug = ?").bind(asStr(body.category)).first();
    if (!cat) return fail("VALIDATION", `分类不存在：${asStr(body.category)}`, 400);
    patch.category = asStr(body.category);
  }
  for (const f of ["brand_name", "tagline", "description", "logo_path", "logo_source"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  for (const f of ["official_url", "affiliate_url", "backup_url"] as const) {
    if (body[f] !== undefined) {
      if (asStr(body[f]) && !isHttpUrl(asStr(body[f]))) return fail("VALIDATION", `${f} 须为 http(s) URL`, 400);
      if (f === "official_url" && !asStr(body[f])) return fail("VALIDATION", "官方链接不能为空", 400);
      patch[f] = asStr(body[f]);
    }
  }
  if (body.brand_color !== undefined) {
    if (asStr(body.brand_color) && !/^#[0-9A-Fa-f]{6}$/.test(asStr(body.brand_color))) return fail("VALIDATION", "品牌色须为 #RRGGBB", 400);
    patch.brand_color = asStr(body.brand_color);
  }
  if (body.logo_kind !== undefined) patch.logo_kind = asStr(body.logo_kind) === "official" ? "official" : "jb8";
  if (body.featured !== undefined) patch.featured = asBool(body.featured) ? 1 : 0;
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  // 排序：换分类或改 sort_order 时，先顺移目标分类的冲突项。
  const newCategory = String(patch.category ?? before.category);
  const newSort = body.sort_order !== undefined ? asInt(body.sort_order, 0) : Number(before.sort_order);
  if (body.sort_order !== undefined || body.category !== undefined) {
    if (newSort <= 0) return fail("VALIDATION", "sort_order 须为正整数", 400);
    if (newSort !== Number(before.sort_order) || newCategory !== before.category) {
      await shiftPlatformSort(db, newCategory, newSort, id);
    }
    patch.sort_order = newSort;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
  try {
    await db.prepare(`UPDATE platforms SET ${sets} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 或排序冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM platforms WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "platform.update", "platforms", id, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/platforms/[id] — 软删除（deleted_at）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "平台不存在或已删除", 404);
  await db.prepare("UPDATE platforms SET deleted_at = ?, active = 0, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), id).run();
  await audit(db, user, "platform.delete", "platforms", id, before, { deleted_at: nowIso() }, req);
  return ok({ id, deleted: true });
}
