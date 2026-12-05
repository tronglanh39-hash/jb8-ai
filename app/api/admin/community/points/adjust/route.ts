/**
 * POST /api/admin/community/points/adjust {user_id, change, reason} — 手动加减分，
 * 须填原因，记审计并通知用户（手动调整不受每日上限约束）。
 */
import { guard, ok, fail, parseBody, asStr, asInt, audit } from "../../../_lib";
import { awardPoints } from "@/lib/community";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const userId = asStr(body.user_id);
  const reason = asStr(body.reason);
  const change = asInt(body.change, 0);
  if (!userId) return fail("VALIDATION", "请填写用户 ID", 400);
  if (!reason) return fail("VALIDATION", "手动调整积分须填写原因", 400);
  if (change === 0 || Math.abs(change) > 100000) return fail("VALIDATION", "change 须为非零整数且绝对值不超过 100000", 400);
  const target = await g.db.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
  if (!target) return fail("NOT_FOUND", "用户不存在", 404);
  const r = await awardPoints(g.db, userId, change, `管理员手动调整：${reason}`, "manual", `admin:${g.user.id}:${Date.now()}`, { bypassCap: true });
  // F2 G7：积分通知按用户语言生成。
  await notifyUserTemplated(g.db, userId, "points", change > 0 ? "points_add" : "points_deduct", { amount: Math.abs(r.awarded), reason }, "/zh-CN/community/mine");
  await audit(g.db, g.user, "community.points.adjust", "user_points", userId, null, { change: r.awarded, reason }, req);
  return ok({ awarded: r.awarded, pointsTotal: r.pointsTotal, pointsAvailable: r.pointsAvailable, level: r.level });
}
