import { guard, ok, fail, parseBody, asStr, nowIso, audit } from '../../../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["open", "reviewing", "resolved", "dismissed"];

/** PATCH /api/admin/fun-sites/reports/[id] — 处理举报（状态/处理人/结论）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM fun_site_reports WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "举报不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (!STATUSES.includes(asStr(body.status))) return fail("VALIDATION", "status 须为 open/reviewing/resolved/dismissed", 400);
    patch.status = asStr(body.status);
  }
  if (body.resolution !== undefined) patch.resolution = asStr(body.resolution);
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.handled_by = user.id;
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE fun_site_reports SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  const after = await db.prepare("SELECT * FROM fun_site_reports WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "fun_site_report.handle", "fun_site_reports", id, before, after, req);
  return ok(after);
}
