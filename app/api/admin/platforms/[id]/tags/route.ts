/**
 * 平台打标 API（C 组，2026-11-27，migration-016）。
 * GET /api/admin/platforms/[id]/tags — 全部标签 + 该平台已打标签 id。
 * PUT /api/admin/platforms/[id]/tags — 全量替换打标（{ tagIds: string[] }，
 * 只接受启用中的标签；改动记审计，前台详情页缓存即刻失效）。
 */
import {
  audit,
  fail,
  guard,
  ok,
  parseBody,
  revalidatePlatformDetail,
} from "../../../_lib";
import { listTagsAdmin } from "@/lib/tags";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await g.db
    .prepare("SELECT id, slug, name, category FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string; category: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在或已删除", 404);
  let tags;
  try {
    tags = await listTagsAdmin(g.db);
  } catch {
    return fail("TAG_TABLE_MISSING", "标签表尚未建立，请先应用 database/migration-016-tags.sql", 500);
  }
  const { results } = await g.db
    .prepare("SELECT tag_id FROM platform_tags WHERE platform_id = ?")
    .bind(id)
    .all<{ tag_id: string }>();
  return ok({
    platform,
    tags,
    assigned: results.map((r) => r.tag_id),
  });
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const platform = await db
    .prepare("SELECT id, slug, name, category FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string; category: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在或已删除", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!Array.isArray(body.tagIds) || body.tagIds.some((t) => typeof t !== "string")) {
    return fail("VALIDATION", "tagIds 须为标签 id 数组", 400);
  }
  const tagIds = [...new Set(body.tagIds as string[])];
  const all = await listTagsAdmin(db);
  const byId = new Map(all.map((t) => [t.id, t]));
  for (const tagId of tagIds) {
    const tag = byId.get(tagId);
    if (!tag) return fail("VALIDATION", `标签不存在：${tagId}`, 400);
    if (!tag.active) return fail("VALIDATION", `标签已停用，不可打标：${tag.slug}`, 400);
  }
  const { results: beforeRows } = await db
    .prepare(
      `SELECT t.slug AS slug FROM platform_tags pt
          JOIN tags t ON t.id = pt.tag_id WHERE pt.platform_id = ? ORDER BY t.sort_order, t.slug`,
    )
    .bind(id)
    .all<{ slug: string }>();
  const before = beforeRows.map((r) => r.slug);
  await db.prepare("DELETE FROM platform_tags WHERE platform_id = ?").bind(id).run();
  for (const tagId of tagIds) {
    await db
      .prepare("INSERT INTO platform_tags (platform_id, tag_id, created_by) VALUES (?, ?, ?)")
      .bind(id, tagId, user.id)
      .run();
  }
  const after = tagIds
    .map((tagId) => byId.get(tagId)?.slug ?? tagId)
    .sort();
  await audit(
    db,
    user,
    "platform.tags.update",
    "platforms",
    id,
    { slug: platform.slug, tags: before },
    { slug: platform.slug, tags: after },
    req,
  );
  revalidatePlatformDetail(platform.slug);
  return ok({ platform: platform.slug, assigned: tagIds, tags: after });
}
