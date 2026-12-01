/**
 * POST /api/auth/email/logout — 退出登录：吊销当前会话并清除 jb8-user Cookie。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/lib/d1";
import { USER_COOKIE, revokeSessionByToken } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const db = getDb();
  const store = await cookies();
  const token = store.get(USER_COOKIE)?.value;
  if (db && token) {
    try {
      await revokeSessionByToken(db, token);
    } catch {
      // 忽略：会话吊销失败不阻塞退出（Cookie 仍会被清除）。
    }
  }
  store.set(USER_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return NextResponse.json({ ok: true, data: { loggedOut: true } });
}
