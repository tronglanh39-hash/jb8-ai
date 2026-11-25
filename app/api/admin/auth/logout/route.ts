import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { SESSION_COOKIE, sha256Hex } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** POST /api/admin/auth/logout — 删除当前会话并清除 Cookie。 */
export async function POST() {
  const db = getDb();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (db && token) {
    try {
      await db
        .prepare("DELETE FROM admin_sessions WHERE token_hash = ?")
        .bind(await sha256Hex(token))
        .run();
    } catch {
      // 会话清理失败不阻塞登出。
    }
  }
  const res = NextResponse.json({ ok: true, data: { loggedOut: true } });
  store.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
