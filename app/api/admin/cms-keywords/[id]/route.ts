/** 文章 CMS — 关键词库单条：编辑 / 删除。 */
import { guard, ok, fail, parseBody, asStr, isUniqueViolation, nowIso, audit } from "../../_lib";

export const dynamic = "force-dynamic";

const SELECT = "id, keyword, locale, category, search_volume_note, difficulty_note, status, created_by, created_at, updated_at";
const STATUSES = ["active", "paused", "archived"] as const;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM cms_article_keywords WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "关键词不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  for (const f of ["keyword", "locale", "category", "search_volume_note", "difficulty_note"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(asStr(body.status))) {
      return fail("VALIDATION", "status 须为 active/paused/archived", 400);
    }
    patch.status = asStr(body.status);
  }
  if (patch.keyword !== undefined && !patch.keyword) return fail("VALIDATION", "keyword 不能为空", 400);
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE cms_article_keywords SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "该语言下关键词已存在", 409);
    throw e;
  }
  const after = await db.prepare(`SELECT ${SELECT} FROM cms_article_keywords WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "cms_keyword.update", "cms_article_keywords", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, keyword FROM cms_article_keywords WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "关键词不存在", 404);
  await db.prepare("DELETE FROM cms_article_keywords WHERE id = ?").bind(id).run();
  await audit(db, user, "cms_keyword.delete", "cms_article_keywords", id, before, { deleted: true }, req);
  return ok({ id, deleted: true });
}
