/**
 * POST /api/admin/community/reports/[id]/resolve {action:'upheld'|'dismissed', hide_target?}
 * - upheld（举报成立）：扣被举报作者积分（report_penalty）、通知作者；
 *   hide_target=1 时同时下架目标帖子/评论；
 * - dismissed：驳回举报，不扣分。全部操作记审计。
 */
import { guard, ok, fail, parseBody, asStr, asBool, audit, nowIso } from "../../../../_lib";
import { awardPoints } from "@/lib/community";
import { getPointsConfig } from "@/lib/user-points";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const report = await g.db.prepare("SELECT * FROM community_reports WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!report) return fail("NOT_FOUND", "举报不存在", 404);
  if (report.status !== "open") return fail("CONFLICT", "该举报已处理", 409);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  if (action !== "upheld" && action !== "dismissed") return fail("VALIDATION", "action 须为 upheld 或 dismissed", 400);
  const hideTarget = asBool(body.hide_target);
  const cfg = await getPointsConfig(g.db);
  const targetType = String(report.target_type);
  const targetId = String(report.target_id);
  let authorId = "";
  let targetTitle = targetId;
  if (targetType === "post") {
    const p = await g.db.prepare("SELECT author_user_id, title FROM community_posts WHERE id = ?").bind(targetId).first<{ author_user_id: string; title: string }>();
    authorId = p?.author_user_id ?? "";
    targetTitle = p?.title ?? targetId;
  } else {
    const c = await g.db.prepare("SELECT author_user_id, body FROM community_comments WHERE id = ?").bind(targetId).first<{ author_user_id: string; body: string }>();
    authorId = c?.author_user_id ?? "";
    targetTitle = c?.body?.slice(0, 40) ?? targetId;
  }
  await g.db.prepare("UPDATE community_reports SET status = ?, resolved_at = ? WHERE id = ?").bind(action === "upheld" ? "resolved" : "dismissed", nowIso(), id).run();
  let pointsDelta = 0;
  if (action === "upheld" && authorId) {
    const r = await awardPoints(g.db, authorId, -cfg.reportPenalty, `举报成立：${String(report.reason)}`, "report_upheld", id);
    pointsDelta = r.awarded;
    // F2 G7：举报成立通知按用户语言生成。
    await notifyUserTemplated(g.db, authorId, "report", "report_upheld", { postTitle: targetTitle, penalty: cfg.reportPenalty }, "/zh-CN/community/mine?type=posts");
  }
  if (action === "upheld" && hideTarget) {
    if (targetType === "post") {
      await g.db.prepare("UPDATE community_posts SET status = 'hidden', updated_at = ? WHERE id = ?").bind(nowIso(), targetId).run();
    } else {
      await g.db.prepare("UPDATE community_comments SET status = 'hidden', updated_at = ? WHERE id = ?").bind(nowIso(), targetId).run();
    }
  }
  await audit(g.db, g.user, `community.report.${action}`, "community_report", id, report, { action, hideTarget, pointsDelta }, req);
  return ok({ resolved: true, action, pointsDelta });
}
