/**
 * GET /api/community/checkin — 签到状态（今日是否已签、连续天数、当月日历、明日奖励）。
 * POST /api/community/checkin — 每日签到一次（需登录；连续奖励上限后台可配）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { doCheckin, isUserBanned } from "@/lib/community";
import { getCheckinStatus } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET() {
  // P0-4：包 try/catch，异常返回 JSON fail（CHECKIN_FAILED，500），
  // 不再让 Next.js 吐 500 HTML（客户端 r.json() 会解析失败、签到卡片卡死 Loading…）。
  try {
    const db = getDb();
    if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
    const user = await getSessionUser(db);
    if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
    return ok(await getCheckinStatus(db, user.id));
  } catch {
    return fail("CHECKIN_FAILED", "签到状态读取失败", 500);
  }
}

export async function POST() {
  try {
    const db = getDb();
    if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
    const user = await getSessionUser(db);
    if (!user) return fail("UNAUTHENTICATED", "请先登录", 401);
    const ban = await isUserBanned(db, user.id);
    if (ban.banned) return fail("BANNED", `账号已被封禁：${ban.reason}`, 403);
    const result = await doCheckin(db, user.id);
    return ok(result, result.checkedIn ? 201 : 200);
  } catch {
    return fail("CHECKIN_FAILED", "签到失败", 500);
  }
}
