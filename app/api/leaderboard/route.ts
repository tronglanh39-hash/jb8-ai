/**
 * GET /api/leaderboard?range=today|week|month — 点击榜单（B 组）。
 * 返回 { items: [{ slug, name, clicks }], updatedAt, range }；
 * 无点击数据时 items 为 []，前台显示“暂无数据”，绝不编造排名。
 * 未指定 range 时用 leaderboard_config 的 default_range。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getDb } from "@/lib/d1";
import { getLeaderboard, getLeaderboardConfig, parseRange } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  if (!db) {
    return apiFail("DB_UNAVAILABLE", "数据库未接通", 503);
  }
  const sp = new URL(req.url).searchParams;
  const config = await getLeaderboardConfig(db);
  const range = parseRange(sp.get("range"), config.defaultRange);
  const { items, updatedAt } = await getLeaderboard(db, { range });
  return NextResponse.json({ ok: true, items, updatedAt, range });
}
