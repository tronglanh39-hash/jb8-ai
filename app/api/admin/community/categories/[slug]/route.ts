/**
 * PATCH /api/admin/community/categories/[slug]
 *   {name_zh?, name_en?, sort_order?, active?} — 改名/排序/显隐；
 *   slug 本身不可改（帖子存的就是 slug，改 slug 会让已有帖子掉分类）。
 * DELETE /api/admin/community/categories/[slug] — 删除分类；
 *   home 聚合分类不可删；仍有未删帖子的分类不可删（先隐藏，已有帖子不受影响）。
 * 权限：guard("communities")；全部写操作记审计日志。
 */
import { guard, ok, fail, parseBody, asStr, asInt, asBool, audit } from "../../../_lib";
import {
  deleteCommunityCategory,
  toAdminCommunityCategory,
  updateCommunityCategory,
} from "@/lib/community";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { slug } = await params;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (body.slug !== undefined && asStr(body.slug) !== slug) {
    return fail("VALIDATION", "slug 创建后不可改（帖子存的就是 slug）", 400);
  }
  const before = await g.db
    .prepare("SELECT slug, name_zh, name_en, sort_order, active FROM community_categories WHERE slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const patch: { nameZh?: string; nameEn?: string; nameRu?: string; sortOrder?: number; active?: boolean } = {};
  if (body.name_zh !== undefined) patch.nameZh = asStr(body.name_zh);
  if (body.name_en !== undefined) patch.nameEn = asStr(body.name_en);
  if (body.name_ru !== undefined) patch.nameRu = asStr(body.name_ru);
  if (body.sort_order !== undefined) patch.sortOrder = asInt(body.sort_order, 0);
  if (body.active !== undefined) patch.active = asBool(body.active);
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  const updated = await updateCommunityCategory(g.db, slug, patch);
  if ("error" in updated) return fail("VALIDATION", updated.error, 400);
  await audit(g.db, g.user, "community.category.update", "community_categories", slug, before, updated.category, req);
  return ok({ category: toAdminCommunityCategory(updated.category) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { slug } = await params;
  const before = await g.db
    .prepare("SELECT slug, name_zh, name_en, sort_order, active FROM community_categories WHERE slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const deleted = await deleteCommunityCategory(g.db, slug);
  if ("error" in deleted) return fail("VALIDATION", deleted.error, 400);
  await audit(g.db, g.user, "community.category.delete", "community_categories", slug, before, null, req);
  return ok({ deleted: slug });
}
