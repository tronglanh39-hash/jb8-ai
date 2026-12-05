/**
 * PATCH /api/admin/glossary/[term] — 改术语的受保护标记与说明
 * （term 本身是主键，不可改名；改名请删旧建新）。
 * DELETE /api/admin/glossary/[term] — 删除术语（记审计）。
 * F2 G6（2026-11-28）：术语表增删改入口，改动记审计。
 */
import { guard, ok, fail, parseBody, asStr, asBool, audit } from "../../_lib";

export const dynamic = "force-dynamic";

const ctxTerm = async (ctx: { params: Promise<{ term: string }> }) =>
  decodeURIComponent((await ctx.params).term);

export async function PATCH(req: Request, ctx: { params: Promise<{ term: string }> }) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const term = await ctxTerm(ctx);
  const before = await g.db
    .prepare("SELECT term, protected, note FROM glossary WHERE term = ?")
    .bind(term)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", `术语不存在：${term}`, 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const note = body.note === undefined ? String(before.note ?? "") : asStr(body.note);
  if (note.length > 200) return fail("VALIDATION", "说明不超过 200 字", 400);
  const prot = body.protected === undefined ? Number(before.protected ?? 1) : asBool(body.protected, true) ? 1 : 0;
  await g.db
    .prepare("UPDATE glossary SET protected = ?, note = ? WHERE term = ?")
    .bind(prot, note, term)
    .run();
  const after = { term, protected: prot, note };
  await audit(g.db, g.user, "glossary.update", "glossary", term, before, after, req);
  return ok(after);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ term: string }> }) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const term = await ctxTerm(ctx);
  const before = await g.db
    .prepare("SELECT term, protected, note FROM glossary WHERE term = ?")
    .bind(term)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", `术语不存在：${term}`, 404);
  await g.db.prepare("DELETE FROM glossary WHERE term = ?").bind(term).run();
  await audit(g.db, g.user, "glossary.delete", "glossary", term, before, null, _req);
  return ok({ deleted: true, term });
}
