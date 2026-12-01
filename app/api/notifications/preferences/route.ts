/**
 * GET / POST /api/notifications/preferences — 通知类型开关。
 * GET 返回当前开关；POST { system?, reply?, moderation?, ban?, demotion? }
 * 写入 Cookie jb8-notif-prefs（1 年，HttpOnly，服务端过滤用）。
 * 说明：migration-003 没有用户偏好表，开关目前按浏览器 Cookie 保存
 * （跨设备不同步）；需跨设备同步时补 user_notification_prefs 表（见汇报）。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { NOTIF_PREFS_COOKIE, defaultNotifPrefs, parseNotifPrefs, type NotifPrefs, type NotifType, NOTIF_TYPES } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await cookies();
  const prefs = parseNotifPrefs(store.get(NOTIF_PREFS_COOKIE)?.value);
  return NextResponse.json({ ok: true, data: { prefs } });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: "VALIDATION", message: "请求体须为 JSON 对象" } }, { status: 400 });
  }
  const b = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b) return NextResponse.json({ ok: false, error: { code: "VALIDATION", message: "请求体须为 JSON 对象" } }, { status: 400 });
  const prefs: NotifPrefs = defaultNotifPrefs();
  for (const t of NOTIF_TYPES) {
    if (typeof b[t] === "boolean") prefs[t as NotifType] = b[t] as boolean;
  }
  const store = await cookies();
  store.set(NOTIF_PREFS_COOKIE, JSON.stringify(prefs), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  return NextResponse.json({ ok: true, data: { prefs } });
}
