/**
 * /api/admin/games/providers — 游戏供应商管理（fun-removal 阶段 3，迁移 089）。
 * GET 列表；POST 新增；PATCH 编辑/启用停用/接入状态；DELETE 删除
 * （已有游戏引用时返回 409，不可删除）。
 * 接入状态（integration_status）只记录真实情况：not_connected / pending /
 * connected；仅当真实完成接入后才可改为 connected，禁伪造。
 */
import {
  guard, ok, fail, parseBody, asStr, asInt, asBool,
  isHttpUrl, isUniqueViolation, newId, nowIso, audit,
} from "../../_lib";
import { isValidGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

const SELECT = "id, slug, name, website_url, integration_status, api_base_url, notes, sort_order, active, created_at, updated_at";
const INTEGRATION_STATES = ["not_connected", "pending", "connected"];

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
    .prepare(`SELECT ${SELECT} FROM game_providers ${where} ORDER BY sort_order ASC, created_at ASC`)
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
  const website = asStr(body.website_url);
  if (website && !isHttpUrl(website)) return fail("VALIDATION", "官网链接须为 http(s) URL", 400);
  const integration = asStr(body.integration_status) || "not_connected";
  if (!INTEGRATION_STATES.includes(integration)) return fail("VALIDATION", "接入状态不合法", 400);
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM game_providers WHERE slug = ?").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  const id = newId("gprov");
  const now = nowIso();
  const row = {
    id, slug, name: asStr(body.name), website_url: website,
    integration_status: integration, api_base_url: asStr(body.api_base_url),
    notes: asStr(body.notes), sort_order: asInt(body.sort_order, 0),
    active: asBool(body.active, true) ? 1 : 0,
  };
  try {
    await db.prepare(
      "INSERT INTO game_providers (id, slug, name, website_url, integration_status, api_base_url, notes, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(row.id, row.slug, row.name, row.website_url, row.integration_status, row.api_base_url, row.notes, row.sort_order, row.active, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  await audit(db, user, "game_provider.create", "game_providers", id, null, row, req);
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
  const before = await db.prepare(`SELECT ${SELECT} FROM game_providers WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "供应商不存在", 404);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isValidGameSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM game_providers WHERE slug = ? AND id != ?").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.website_url !== undefined) {
    const website = asStr(body.website_url);
    if (website && !isHttpUrl(website)) return fail("VALIDATION", "官网链接须为 http(s) URL", 400);
    patch.website_url = website;
  }
  if (body.integration_status !== undefined) {
    const integration = asStr(body.integration_status);
    if (!INTEGRATION_STATES.includes(integration)) return fail("VALIDATION", "接入状态不合法", 400);
    patch.integration_status = integration;
  }
  for (const f of ["api_base_url", "notes"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE game_providers SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM game_providers WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "game_provider.update", "game_providers", id, before, after, req);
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
  const before = await db.prepare(`SELECT ${SELECT} FROM game_providers WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "供应商不存在", 404);
  const used = await db.prepare("SELECT id FROM games WHERE provider_id = ? AND deleted_at IS NULL").bind(id).first();
  if (used) return fail("CONFLICT", "已有游戏引用该供应商，不可删除", 409);
  await db.prepare("DELETE FROM game_providers WHERE id = ?").bind(id).run();
  await audit(db, user, "game_provider.delete", "game_providers", id, before, null, req);
  return ok({ id });
}
