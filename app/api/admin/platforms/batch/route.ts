import { guard, ok, fail, parseBody, asStr, nowIso, audit, revalidateHome} from '../../_lib';

export const dynamic = "force-dynamic";

/** POST /api/admin/platforms/batch — 批量启用/停用/归档，返回逐条结果。 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
  const action = asStr(body.action);
  if (ids.length === 0) return fail("VALIDATION", "ids 不能为空", 400);
  if (!["enable", "disable", "archive"].includes(action)) return fail("VALIDATION", "action 须为 enable/disable/archive", 400);
  const { db, user } = g;
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const id of ids) {
    const row = await db.prepare("SELECT id, name, active FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
    if (!row) { results.push({ id, ok: false, error: "不存在或已删除" }); continue; }
    const active = action === "enable" ? 1 : 0;
    await db.prepare("UPDATE platforms SET active = ?, updated_at = ? WHERE id = ?").bind(active, nowIso(), id).run();
    await audit(db, user, `platform.batch_${action}`, "platforms", id, row, { active }, req);
    results.push({ id, ok: true });
  }
  revalidateHome();
  return ok({ action, results, succeeded: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
}
