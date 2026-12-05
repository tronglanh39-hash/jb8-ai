/**
 * GET /api/admin/community/categories — 分类列表（含已隐藏，附各分类未删帖子数）。
 * POST /api/admin/community/categories {slug, name_zh, name_en, sort_order?, active?}
 *   — 新建分类；slug 是主键，创建后不可改（帖子存的就是 slug）。
 * 权限：guard("communities")；全部写操作记审计日志。
 * 前台唯一事实来源就是 community_categories 表（migration-003 已有）；
 * 改名/排序/显隐保存后前台立即生效（社区页 force-dynamic，每请求实时读库）。
 */
import { guard, ok, fail, parseBody, audit } from "../../_lib";
import {
  createCommunityCategory,
  toAdminCommunityCategory,
  validateCommunityCategoryInput,
} from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare(
      `SELECT c.slug, c.name_zh, c.name_en, c.sort_order, c.active,
              COUNT(p.id) AS posts_count
       FROM community_categories c
       LEFT JOIN community_posts p ON p.category = c.slug AND p.deleted_at IS NULL
       GROUP BY c.slug ORDER BY c.sort_order ASC, c.slug ASC`,
    )
    .all<Record<string, unknown>>();
  return ok({
    items: results.map((r) => ({
      slug: String(r.slug),
      name_zh: String(r.name_zh ?? ""),
      name_en: String(r.name_en ?? ""),
      sort_order: Number(r.sort_order ?? 0),
      active: Number(r.active ?? 0) === 1,
      posts_count: Number(r.posts_count ?? 0),
    })),
  });
}

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const v = validateCommunityCategoryInput(body);
  if ("error" in v) return fail("VALIDATION", v.error, 400);
  const created = await createCommunityCategory(g.db, v.value);
  if ("error" in created) return fail("VALIDATION", created.error, 409);
  await audit(g.db, g.user, "community.category.create", "community_categories", v.value.slug, null, created.category, req);
  return ok({ category: toAdminCommunityCategory(created.category) }, 201);
}
