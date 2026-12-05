/**
 * GET /api/admin/community/points — 积分规则配置 + 积分统计。
 * POST — 更新积分规则（各行为分值、每日上限、签到奖励、补签规则），记审计。
 */
import { guard, ok, fail, parseBody, asInt, audit, nowIso } from "../../_lib";
import { DEFAULT_POINTS_CONFIG, getPointsConfig } from "@/lib/user-points";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const config = await getPointsConfig(g.db);
  const issued = await g.db.prepare("SELECT COALESCE(SUM(change_amount), 0) AS s FROM points_ledger WHERE change_amount > 0").first<{ s: number }>();
  const deducted = await g.db.prepare("SELECT COALESCE(SUM(change_amount), 0) AS s FROM points_ledger WHERE change_amount < 0").first<{ s: number }>();
  const checkinToday = await g.db.prepare("SELECT COUNT(*) AS n FROM checkins WHERE check_date = substr(?, 1, 10)").bind(nowIso()).first<{ n: number }>();
  const { results: streaks } = await g.db
    .prepare("SELECT streak, COUNT(*) AS n FROM checkins WHERE check_date = substr(?, 1, 10) GROUP BY streak ORDER BY streak")
    .bind(nowIso())
    .all<{ streak: number; n: number }>();
  return ok({
    config,
    stats: {
      issuedTotal: issued?.s ?? 0,
      deductedTotal: Math.abs(deducted?.s ?? 0),
      checkinToday: checkinToday?.n ?? 0,
      streakDistribution: streaks,
    },
  });
}

const NUM_FIELDS = [
  "checkin_points", "streak_bonus_per_day", "streak_bonus_cap", "post_points", "comment_points",
  "liked_points", "favorited_points", "recommended_points", "report_penalty", "violation_penalty",
  "daily_cap", "post_interval_seconds", "comment_interval_seconds", "makeup_checkin_cost", "makeup_checkin_max",
] as const;

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const before = await getPointsConfig(g.db);
  const next: Record<string, number> = {};
  for (const f of NUM_FIELDS) {
    if (body[f] === undefined) {
      const camel = f.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()) as keyof typeof DEFAULT_POINTS_CONFIG;
      next[f] = Number(before[camel] ?? 0);
    } else {
      const v = asInt(body[f], -1);
      if (v < 0 || v > 100000) return fail("VALIDATION", `${f} 须为 0–100000 的整数`, 400);
      next[f] = v;
    }
  }
  const allowMakeup = body.allow_makeup_checkin === undefined ? (before.allowMakeupCheckin ? 1 : 0) : (body.allow_makeup_checkin ? 1 : 0);
  await g.db
    .prepare(
      `UPDATE points_config SET checkin_points = ?, streak_bonus_per_day = ?, streak_bonus_cap = ?, post_points = ?,
       comment_points = ?, liked_points = ?, favorited_points = ?, recommended_points = ?, report_penalty = ?,
       violation_penalty = ?, daily_cap = ?, post_interval_seconds = ?, comment_interval_seconds = ?,
       allow_makeup_checkin = ?, makeup_checkin_cost = ?, makeup_checkin_max = ?, updated_at = ? WHERE id = 'default'`,
    )
    .bind(
      next.checkin_points, next.streak_bonus_per_day, next.streak_bonus_cap, next.post_points,
      next.comment_points, next.liked_points, next.favorited_points, next.recommended_points,
      next.report_penalty, next.violation_penalty, next.daily_cap, next.post_interval_seconds,
      next.comment_interval_seconds, allowMakeup, next.makeup_checkin_cost, next.makeup_checkin_max, nowIso(),
    )
    .run();
  await audit(g.db, g.user, "community.points_config.update", "points_config", "default", before, next, req);
  return ok(await getPointsConfig(g.db));
}
