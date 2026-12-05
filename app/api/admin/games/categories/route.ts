/**
 * /api/admin/games/categories — 游戏分类管理（fun-removal 阶段 3，迁移 089）。
 * GET 列表（含停用）；POST 新增；PATCH 编辑/启用停用；DELETE 删除
 * （分类下已有游戏时返回 409，不可删除）。
 */
import {
  guard, ok, fail, parseBody, asStr, asInt, asBool,
  isUniqueViolation, newId, nowIso, audit,
} from "../../_lib";
import { isValidGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

const SELECT = "id, slug, name, description, icon, sort_order, active, created_at, updated_at";

export async function GET(req: Request) {
  const g = await guard("games");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const q = asStr(sp.get("q"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (q) {
    conds.push("(name LIKE ? OR slug LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM game_categories ${where} ORDER BY sort_order ASC, created_at ASC`)
    .bind(...args)
    .all<Record<string, unknown>>();
  return ok({ items: results, total: results.length });
}

export async function POST(req: Request) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isValidGameSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  if (!asStr(body.name)) return fail("VALIDATION", "名称为必填", 400);
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM game_categories WHERE slug = ?").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  const id = newId("gcat");
  const now = nowIso();
  const row = {
    id, slug, name: asStr(body.name), description: asStr(body.description),
    icon: asStr(body.icon), sort_order: asInt(body.sort_order, 0),
    active: asBool(body.active, true) ? 1 : 0,
  };
  try {
    await db.prepare(
      "INSERT INTO game_categories (id, slug, name, description, icon, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(row.id, row.slug, row.name, row.description, row.icon, row.sort_order, row.active, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  await audit(db, user, "game_category.create", "game_categories", id, null, row, req);
  return ok({ ...row, created_at: now, updated_at: now }, 201);
}

export async function PATCH(req: Request) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const id = asStr(body.id);
  if (!id) return fail("VALIDATION", "id 为必填", 400);
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM game_categories WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isValidGameSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM game_categories WHERE slug = ? AND id != ?").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  for (const f of ["description", "icon"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE game_categories SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM game_categories WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "game_category.update", "game_categories", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const id = asStr(body.id);
  if (!id) return fail("VALIDATION", "id 为必填", 400);
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM game_categories WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "分类不存在", 404);
  const used = await db.prepare("SELECT id FROM games WHERE category_id = ? AND deleted_at IS NULL").bind(id).first();
  if (used) return fail("CONFLICT", "该分类下已有游戏，不可删除", 409);
  await db.prepare("DELETE FROM game_categories WHERE id = ?").bind(id).run();
  await audit(db, user, "game_category.delete", "game_categories", id, before, null, req);
  return ok({ id });
}
