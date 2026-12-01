/**
 * GET /api/ads/popup/serve?path=/zh-CN&device=h5 — 公开弹窗投放接口。
 * 无广告 / 停用 / 排期外 / 页面或设备不匹配 / 服务端频控命中时返回 { ad: null, reason }，
 * 前端不弹任何东西、不展示示例弹窗。device 省略时按 UA 判断（移动端=h5）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { resolveServe } from "@/lib/popup";

export const dynamic = "force-dynamic";

const MOBILE_UA = /mobi|android|iphone|ipad|ipod|windows phone/i;

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: true, data: { ad: null, reason: "db_unavailable" } });
  const sp = new URL(req.url).searchParams;
  const pathname = sp.get("path") ?? "/";
  const deviceParam = sp.get("device") ?? "";
  const ua = req.headers.get("user-agent") ?? "";
  const device = deviceParam === "pc" || deviceParam === "h5" ? deviceParam : MOBILE_UA.test(ua) ? "h5" : "pc";
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "";
  const { ad, reason } = await resolveServe(db, { pathname, device, ip, ua });
  return NextResponse.json({ ok: true, data: { ad, reason } });
}
