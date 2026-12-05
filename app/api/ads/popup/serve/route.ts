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
  // 浏览器侧 viewer token（2026-12-01 挂载修复）：优先用 ?viewer= 参数，
  // 未带时读 jb8_viewer Cookie；都没有则回退 IP+UA（见 lib/popup.ts
  // viewerHashForRequest）。共享出口 IP 下各浏览器互不干扰。
  const cookieToken = req.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("jb8_viewer="))
    ?.slice("jb8_viewer=".length);
  let viewerToken = sp.get("viewer") ?? "";
  if (!viewerToken && cookieToken) {
    try {
      viewerToken = decodeURIComponent(cookieToken);
    } catch {
      viewerToken = cookieToken;
    }
  }
  const { ad, reason } = await resolveServe(db, { pathname, device, ip, ua, viewerToken });
  return NextResponse.json({ ok: true, data: { ad, reason } });
}
