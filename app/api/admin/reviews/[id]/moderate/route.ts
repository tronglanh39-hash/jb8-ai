import { guard, ok, fail, parseBody, asStr, audit, nowIso } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/reviews/[id]/moderate — 平台评价审核（F2）。
 * {action: approve|reject, reason?}：驳回须填原因（记审计）。
 * 只 approved 的评价才会在前台展示并计入综合评分。
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const before = await g.db
    .prepare("SELECT * FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "评价不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  if (!["approve", "reject"].includes(action)) {
    return fail("VALIDATION", "action 须为 approve 或 reject", 400);
  }
  const reason = asStr(body.reason);
  if (action === "reject" && reason.length < 2) {
    return fail("VALIDATION", "驳回须填写原因（至少 2 个字符）", 400);
  }
  const target = action === "approve" ? "approved" : "rejected";
  if (before.status === target) {
    return fail("CONFLICT", `该评价已是「${target === "approved" ? "已通过" : "已驳回"}」状态`, 409);
  }
  await g.db
    .prepare("UPDATE platform_reviews SET status = ?, updated_at = ? WHERE id = ?")
    .bind(target, nowIso(), id)
    .run();
  const after = await g.db
    .prepare("SELECT * FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  await audit(g.db, g.user, `platform_review.${action}`, "platform_reviews", id, before, { ...after, reason }, req);
  return ok(after);
}
