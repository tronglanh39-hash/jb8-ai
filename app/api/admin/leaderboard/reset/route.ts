/**
 * POST /api/admin/leaderboard/reset — 重置点击统计（B 组）。
 * Body: { scope?: 'today' | 'week' | 'month' | 'all' }，默认 'all'。
 * 删除对应范围的 platform_clicks 行（榜单随即变为空 / 重新累计），
 * leaderboard_config 与 overrides 不受影响。requireAdmin("ads") + writeAudit。
 */
import { guard, ok, fail, parseBody, asStr, audit } from "../../_lib";
import { rangeStartDay, type LeaderboardRange } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const scope = asStr(body.scope) || "all";
  if (!["today", "week", "month", "all"].includes(scope)) {
    return fail("VALIDATION", "scope 须为 today、week、month 或 all", 400);
  }
  const { db, user } = g;
  const before = await db
    .prepare("SELECT COUNT(*) AS n FROM platform_clicks")
    .first<{ n: number }>();
  let deleted = 0;
  if (scope === "all") {
    const r = await db.prepare("DELETE FROM platform_clicks").run();
    deleted = r.meta?.changes ?? 0;
  } else {
    const start = rangeStartDay(scope as LeaderboardRange);
    const r = await db.prepare("DELETE FROM platform_clicks WHERE day >= ?").bind(start).run();
    deleted = r.meta?.changes ?? 0;
  }
  await audit(
    db,
    user,
    "leaderboard.stats.reset",
    "platform_clicks",
    scope,
    { total_before: before?.n ?? 0, scope },
    { deleted },
    req,
  );
  return ok({ scope, deleted });
}
