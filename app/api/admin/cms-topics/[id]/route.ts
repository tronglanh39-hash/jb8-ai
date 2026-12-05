/** 文章 CMS — 选题库单条：编辑 / 删除。 */
import { guard, ok, fail, parseBody, asStr, nowIso, audit } from "../../_lib";
import { CMS_TOPIC_STATUSES } from "@/lib/cms-articles";

export const dynamic = "force-dynamic";

const SELECT = "id, title, category, angle, target_platform, keywords, intent, sources, status, assigned_to, due_date, created_by, created_at, updated_at";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare(`SELECT ${SELECT} FROM cms_article_topics WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "选题不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  for (const f of ["title", "category", "angle", "target_platform", "keywords", "intent", "sources", "assigned_to"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.due_date !== undefined) patch.due_date = asStr(body.due_date) || null;
  if (body.status !== undefined) {
    if (!(CMS_TOPIC_STATUSES as readonly string[]).includes(asStr(body.status))) {
      return fail("VALIDATION", `status 须为 ${CMS_TOPIC_STATUSES.join("、")}`, 400);
    }
    patch.status = asStr(body.status);
  }
  if (patch.title !== undefined && !patch.title) return fail("VALIDATION", "title 不能为空", 400);
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE cms_article_topics SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  const after = await db.prepare(`SELECT ${SELECT} FROM cms_article_topics WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  await audit(db, user, "cms_topic.update", "cms_article_topics", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, title FROM cms_article_topics WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "选题不存在", 404);
  await db.prepare("DELETE FROM cms_article_topics WHERE id = ?").bind(id).run();
  await audit(db, user, "cms_topic.delete", "cms_article_topics", id, before, { deleted: true }, req);
  return ok({ id, deleted: true });
}
