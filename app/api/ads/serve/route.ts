/**
 * GET /api/ads/serve?slot=B&locale=zh-CN&device=desktop
 * 返回某广告位当前有效的广告（D1：campaign active、时间窗内、device/locale
 * 匹配、创意 approved、未超上限，按 priority/weight 排序取第一条）。
 * 无有效广告返回 { ok:true, ad:null }，前端隐藏容器，不留空白占位。
 */
import { NextResponse } from "next/server";
import { serveAd } from "@/lib/ads";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

const SLOTS = new Set(["A", "B", "C", "D", "E"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slot = (url.searchParams.get("slot") ?? "").toUpperCase();
  const locale = url.searchParams.get("locale") ?? "";
  const device = url.searchParams.get("device") ?? "";
  if (!SLOTS.has(slot)) {
    return NextResponse.json({ ok: false, error: "slot 须为 A–E 之一" }, { status: 400 });
  }
  if (device && device !== "desktop" && device !== "mobile") {
    return NextResponse.json({ ok: false, error: "device 须为 desktop 或 mobile" }, { status: 400 });
  }
  try {
    const db = getDb();
    const ad = await serveAd(db, slot, { locale, device: device || undefined });
    return NextResponse.json({ ok: true, slot, ad });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "投放查询失败" },
      { status: 502 },
    );
  }
}
