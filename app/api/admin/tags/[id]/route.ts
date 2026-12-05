/**
 * 单个标签 API（C 组，2026-11-27，migration-016）。
 * GET /api/admin/tags/[id] — 详情；PATCH — 改名（按语言）/排序/启用；
 * DELETE — 仅无打标时可删（有平台在用时 409，须先取消打标）。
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
import { listTagsAdmin } from "@/lib/tags";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  let tag;
  try {
    tag = (await listTagsAdmin(g.db)).find((t) => t.id === id) ?? null;
  } catch {
    return fail("TAG_TABLE_MISSING", "标签表尚未建立，请先应用 database/migration-016-tags.sql", 500);
  }
  if (!tag) return fail("NOT_FOUND", "标签不存在", 404);
  return ok(tag);
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const before = (await listTagsAdmin(db)).find((t) => t.id === id) ?? null;
  if (!before) return fail("NOT_FOUND", "标签不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  // 名称：按语言合并；空字符串删行；合并后英文名必须非空。
  if (body.names !== undefined) {
    if (body.names === null || typeof body.names !== "object" || Array.isArray(body.names)) {
      return fail("VALIDATION", "names 须为对象（按语言：{ locale: 名称 }）", 400);
    }
    const merged: Record<string, string> = { ...before.names };
    for (const [locale, value] of Object.entries(body.names as Record<string, unknown>)) {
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
    // 先删后插：保证空字符串的语言行真正消失（回退英文），而非留空行。
    await db.prepare("DELETE FROM tag_translations WHERE tag_id = ?").bind(id).run();
    for (const [locale, name] of Object.entries(merged)) {
      await db
        .prepare("INSERT INTO tag_translations (tag_id, locale, name) VALUES (?, ?, ?)")
        .bind(id, locale, name)
        .run();
    }
  }
  const patch: Record<string, unknown> = {};
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, before.sortOrder);
  if (body.active !== undefined) patch.active = asBool(body.active, before.active) ? 1 : 0;
  if (Object.keys(patch).length > 0 || body.names !== undefined) {
    patch.updated_at = nowIso();
    const sets = Object.keys(patch)
      .map((k) => `${k} = ?`)
      .join(", ");
    await db
      .prepare(`UPDATE tags SET ${sets} WHERE id = ?`)
      .bind(...Object.values(patch), id)
      .run();
  }
  const after = (await listTagsAdmin(db)).find((t) => t.id === id) ?? null;
  await audit(db, user, "tag.update", "tags", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const before = (await listTagsAdmin(db)).find((t) => t.id === id) ?? null;
  if (!before) return fail("NOT_FOUND", "标签不存在", 404);
  if (before.usageCount > 0) {
    return fail(
      "TAG_IN_USE",
      `标签正被 ${before.usageCount} 个平台使用（${before.platformSlugs.join("、")}），须先取消打标再删除`,
      409,
    );
  }
  await db.prepare("DELETE FROM tag_translations WHERE tag_id = ?").bind(id).run();
  await db.prepare("DELETE FROM tags WHERE id = ?").bind(id).run();
  await audit(db, user, "tag.delete", "tags", id, before, { deleted: true }, req);
  return ok({ id, deleted: true });
}
