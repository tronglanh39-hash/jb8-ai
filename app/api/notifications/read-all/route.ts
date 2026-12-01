/**
 * POST /api/notifications/read-all — 全部标记已读（仅本人的通知）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getCurrentUser, markAllNotificationsRead } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const s = await getCurrentUser(db);
  if (!s) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: "未登录" } }, { status: 401 });
  const changed = await markAllNotificationsRead(db, s.user.id);
  return NextResponse.json({ ok: true, data: { marked: changed } });
}
