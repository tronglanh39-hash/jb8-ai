/**
 * GET /api/notifications/unread — 当前用户未读通知数（顶部铃铛用；
 * 已在类型开关里关闭的类型不计入）。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { NOTIF_PREFS_COOKIE, countUnread, getCurrentUser, parseNotifPrefs } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const s = await getCurrentUser(db);
  if (!s) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: "未登录" } }, { status: 401 });
  const store = await cookies();
  const prefs = parseNotifPrefs(store.get(NOTIF_PREFS_COOKIE)?.value);
  const unread = await countUnread(db, s.user.id, prefs);
  return NextResponse.json({ ok: true, data: { unread } });
}
