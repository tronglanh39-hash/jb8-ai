/**
 * GET /api/community/points/me — 我的积分与等级（需登录；含最近 20 条流水）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET() {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const user = await getSessionUser(db);
  if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
  const level = await getUserLevel(db, user.id);
  const { results } = await db
    .prepare("SELECT change_amount, reason, ref_type, ref_id, created_at FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .bind(user.id)
    .all<Record<string, unknown>>();
  return ok({
    userId: user.id,
    pointsTotal: level.pointsTotal,
    pointsAvailable: level.pointsAvailable,
    level: level.level,
    levelName: level.name,
    badge: level.badge,
    perks: level.perks,
    manualLock: level.manualLock,
    nextLevel: level.nextLevel,
    nextMinPoints: level.nextMinPoints,
    progress: level.progress,
    ledger: results,
  });
}
