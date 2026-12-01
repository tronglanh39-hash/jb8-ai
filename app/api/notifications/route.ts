/**
 * GET /api/notifications — 当前用户的站内通知列表。
 * ?type=system|reply|moderation|ban|demotion&unread_only=1&page&limit
 * 类型开关（Cookie jb8-notif-prefs）关闭的类型不返回、不计未读数。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import {
  NOTIF_PREFS_COOKIE, getCurrentUser, listNotifications, parseNotifPrefs,
} from "@/lib/user-auth";

export const dynamic = "force-dynamic";

function fail(code: string, message: string, status = 400) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const s = await getCurrentUser(db);
  if (!s) return fail("UNAUTHENTICATED", "未登录", 401);
  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  const store = await cookies();
  const prefs = parseNotifPrefs(store.get(NOTIF_PREFS_COOKIE)?.value);
  const { items, total, unread } = await listNotifications(db, s.user.id, {
    page,
    limit,
    type: sp.get("type") ?? undefined,
    unreadOnly: sp.get("unread_only") === "1",
    prefs,
  });
  return NextResponse.json({
    ok: true,
    data: { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), unread },
  });
}
