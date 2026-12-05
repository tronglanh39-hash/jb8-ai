/**
 * 单个资讯频道 API（2026-12-02，migration-077）。
 * GET /api/admin/cms-categories/[id] — 详情（id 即 slug，slug 是 cms_categories 主键）；
 * PATCH — 改名（按语言）/排序/启用/公开，slug 不可改；
 * DELETE — 仅无文章在用时可删（有文章时 409，须先把文章改到别的频道）。
 * 名称空字符串 = 删除该语言行（前台回退英文并标注）；英文名不可删空。
 */
import {
  asBool,
  asInt,
  audit,
  fail,
  guard,
  nowIso,
  ok,
  parseBody,
} from "../../_lib";
import { listCategoriesAdmin, parseCategoryLabels } from "@/lib/cms-categories";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  let item;
  try {
    item = (await listCategoriesAdmin(g.db)).find((c) => c.slug === id) ?? null;
  } catch {
    return fail("CATEGORY_TABLE_MISSING", "频道表尚未建立，请先应用 database/migration-077-cms-categories-20261202.sql", 500);
  }
  if (!item) return fail("NOT_FOUND", "频道不存在", 404);
  return ok(item);
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const before = (await listCategoriesAdmin(db)).find((c) => c.slug === id) ?? null;
  if (!before) return fail("NOT_FOUND", "频道不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  // 名称：按语言合并；空字符串删行；合并后英文名必须非空。
  if (body.labels !== undefined) {
    if (body.labels === null || typeof body.labels !== "object" || Array.isArray(body.labels)) {
      return fail("VALIDATION", "labels 须为对象（按语言：{ locale: 名称 }）", 400);
    }
    const merged: Record<string, string> = { ...before.labels };
    for (const [locale, value] of Object.entries(body.labels as Record<string, unknown>)) {
      if (typeof value !== "string") {
        return fail("VALIDATION", `名称须为字符串：${locale}`, 400);
      }
      const v = value.trim();
      if (v) merged[locale] = v;
      else delete merged[locale];
    }
    if (!merged.en) {
      return fail("VALIDATION", "英文名称（en）不可删空，它是前台回退语言", 400);
    }
    // 先校验语言合法性（parseCategoryLabels 要求 en 必填，merged 已满足；
    // 这里只借它的语言白名单校验）。
    const check = parseCategoryLabels(merged);
    if (check.error) return fail("VALIDATION", check.error, 400);
    await db
      .prepare("UPDATE cms_categories SET labels_json = ? WHERE slug = ?")
      .bind(JSON.stringify(merged), id)
      .run();
  }
  const patch: Record<string, unknown> = {};
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, before.sortOrder);
  if (body.is_active !== undefined) patch.is_active = asBool(body.is_active, before.isActive) ? 1 : 0;
  if (body.is_public !== undefined) patch.is_public = asBool(body.is_public, before.isPublic) ? 1 : 0;
  if (Object.keys(patch).length > 0 || body.labels !== undefined) {
    patch.updated_at = nowIso();
    const sets = Object.keys(patch)
      .map((k) => `${k} = ?`)
      .join(", ");
    await db
      .prepare(`UPDATE cms_categories SET ${sets} WHERE slug = ?`)
      .bind(...Object.values(patch), id)
      .run();
  }
  const after = (await listCategoriesAdmin(db)).find((c) => c.slug === id) ?? null;
  await audit(db, user, "cms_category.update", "cms_categories", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const before = (await listCategoriesAdmin(db)).find((c) => c.slug === id) ?? null;
  if (!before) return fail("NOT_FOUND", "频道不存在", 404);
  if (before.usageCount > 0) {
    return fail(
      "CATEGORY_IN_USE",
      `频道正被 ${before.usageCount} 篇文章使用，须先把文章改到别的频道再删除`,
      409,
    );
  }
  await db.prepare("DELETE FROM cms_categories WHERE slug = ?").bind(id).run();
  await audit(db, user, "cms_category.delete", "cms_categories", id, before, { deleted: true }, req);
  return ok({ id, deleted: true });
}
