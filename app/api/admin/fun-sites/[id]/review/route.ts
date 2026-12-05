import { guard, ok, fail, parseBody, asStr, nowIso, audit, newId } from '../../../_lib';

export const dynamic = "force-dynamic";

const ACTIONS = ["approve", "reject", "changes_requested"] as const;
const STATUS: Record<string, string> = { approve: "approved", reject: "rejected", changes_requested: "changes_requested" };

/**
 * POST /api/admin/fun-sites/[id]/review — 审核：
 * {action: approve|reject|changes_requested, note}，写 fun_site_reviews。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, title, status FROM fun_sites WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "趣站不存在或已删除", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  if (!(ACTIONS as readonly string[]).includes(action)) return fail("VALIDATION", "action 须为 approve/reject/changes_requested", 400);
  if (action !== "approve" && !asStr(body.note)) return fail("VALIDATION", "驳回或要求修改时须填写审核意见", 400);
  const status = STATUS[action];
  await db.prepare("UPDATE fun_sites SET status = ?, review_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?")
    .bind(status, asStr(body.note), user.id, nowIso(), id).run();
  await db.prepare("INSERT INTO fun_site_reviews (id, site_id, action, note, reviewer, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId("rev"), id, action, asStr(body.note), user.email, nowIso()).run();
  await audit(db, user, `fun_site.review_${action}`, "fun_sites", id, before, { status }, req);
  const after = await db.prepare("SELECT id, slug, title, status, review_note FROM fun_sites WHERE id = ?").bind(id).first<Record<string, unknown>>();
  return ok(after);
}
