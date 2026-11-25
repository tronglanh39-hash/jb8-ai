import { guard, ok, pageParams, pageResult, asStr } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/audit — 审计日志只读列表：?q（操作人/动作）、?entity、?actor、分页。 */
export async function GET(req: Request) {
  const g = await guard("audit:read");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const entity = asStr(sp.get("entity"));
  const actor = asStr(sp.get("actor"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (entity) { conds.push("entity = ?"); args.push(entity); }
  if (actor) { conds.push("actor_email LIKE ?"); args.push(`%${actor}%`); }
  if (q) { conds.push("(action LIKE ? OR actor_email LIKE ? OR entity_id LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM audit_logs ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT id, actor_id, actor_email, action, entity, entity_id, before_json, after_json, ip, created_at FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
