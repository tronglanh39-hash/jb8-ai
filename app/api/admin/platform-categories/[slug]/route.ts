import { guard, ok, fail, parseBody, asStr, asInt, asBool, nowIso, audit } from '../../_lib';
import { isValidLocalizedText } from '@/lib/categories';

export const dynamic = "force-dynamic";

/** PATCH /api/admin/platform-categories/[slug] — 编辑分类（名称/描述/排序/启用）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM platform_categories WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    // F1（N03）：名称不得为空；九语言 JSON 对象须至少含一个非空语言值。
    if (!isValidLocalizedText(body.name)) return fail("VALIDATION", "名称不能为空（九语言名至少填一种语言）", 400);
    patch.name = asStr(body.name);
  }
  if (body.description !== undefined) patch.description = asStr(body.description);
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
  await db.prepare(`UPDATE platform_categories SET ${sets} WHERE slug = ?`).bind(...Object.values(patch), slug).run();
  const after = await db.prepare("SELECT * FROM platform_categories WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
  await audit(db, user, "platform_category.update", "platform_categories", slug, before, after, req);
  return ok(after);
}

/** DELETE /api/admin/platform-categories/[slug] — 仅当分类下无平台时可删。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM platform_categories WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = ? AND deleted_at IS NULL").bind(slug).first<{ n: number }>();
  if ((n?.n ?? 0) > 0) return fail("CONFLICT", `分类下仍有 ${n?.n} 个平台，须先移走或删除这些平台`, 409);
  await db.prepare("DELETE FROM platform_categories WHERE slug = ?").bind(slug).run();
  await audit(db, user, "platform_category.delete", "platform_categories", slug, before, null, req);
  return ok({ slug, deleted: true });
}
