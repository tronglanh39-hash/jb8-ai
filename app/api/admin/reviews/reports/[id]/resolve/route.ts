import { guard, ok, fail, parseBody, asStr, audit, nowIso } from "../../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/reviews/reports/[id]/resolve — 处理一条评价举报（F2）。
 * {action: dismissed|resolved, hide_review?: boolean}
 * - dismissed：举报不成立，评价不动；
 * - resolved：举报成立；hide_review=true 时同时把评价置为 rejected（下架，不计入评分）。
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const before = await g.db
    .prepare("SELECT * FROM platform_review_reports WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "举报不存在", 404);
  if (before.status === "resolved" || before.status === "dismissed") {
    return fail("CONFLICT", "该举报已处理（终态）", 409);
  }
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  if (!["dismissed", "resolved"].includes(action)) {
    return fail("VALIDATION", "action 须为 dismissed 或 resolved", 400);
  }
  const hideReview = action === "resolved" && body.hide_review === true;
  const now = nowIso();
  await g.db
    .prepare("UPDATE platform_review_reports SET status = ?, updated_at = ? WHERE id = ?")
    .bind(action, now, id)
    .run();
  let reviewAfter: Record<string, unknown> | null = null;
  if (hideReview && typeof before.review_id === "string") {
    const review = await g.db
      .prepare("SELECT * FROM platform_reviews WHERE id = ?")
      .bind(before.review_id)
      .first<Record<string, unknown>>();
    if (review) {
      await g.db
        .prepare("UPDATE platform_reviews SET status = 'rejected', updated_at = ? WHERE id = ?")
        .bind(now, before.review_id)
        .run();
      reviewAfter = await g.db
        .prepare("SELECT * FROM platform_reviews WHERE id = ?")
        .bind(before.review_id)
        .first<Record<string, unknown>>();
      await audit(g.db, g.user, "platform_review.reject", "platform_reviews", String(before.review_id), review, reviewAfter, req);
    }
  }
  const after = await g.db
    .prepare("SELECT * FROM platform_review_reports WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  await audit(g.db, g.user, `platform_review_report.${action}`, "platform_review_reports", id, before, { ...after, hide_review: hideReview }, req);
  return ok({ report: after, review: reviewAfter });
}
