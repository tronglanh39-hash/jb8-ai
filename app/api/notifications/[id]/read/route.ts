/**
 * POST /api/notifications/[id]/read — 单条标记已读（只能标记自己的通知，
 * 别人的 id 返回 404，不泄露是否存在）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getCurrentUser, markNotificationRead } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const s = await getCurrentUser(db);
  if (!s) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: "未登录" } }, { status: 401 });
  const { id } = await ctx.params;
  const okMarked = await markNotificationRead(db, s.user.id, id);
  if (!okMarked) return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "通知不存在或已读" } }, { status: 404 });
  return NextResponse.json({ ok: true, data: { read: true } });
}
