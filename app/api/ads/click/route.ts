import { NextResponse } from "next/server";
import { recordClick } from "@/lib/ads";

export const dynamic = "force-dynamic";

/**
 * POST /api/ads/click — 记录一次广告点击。
 * Body: { adId: string, slot: "A" | "B" | "C" | "D" | "E" }
 * 当前写入服务端内存（recorded: "memory"）；接 Supabase 后写入
 * ad_clicks 表。无效点击识别见 docs/ADS.md；不伪造 CTR。
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { adId, slot } = (body ?? {}) as { adId?: unknown; slot?: unknown };
  if (typeof adId !== "string" || adId.trim() === "") {
    return NextResponse.json({ ok: false, error: "adId 不能为空" }, { status: 400 });
  }
  if (typeof slot !== "string" || !["A", "B", "C", "D", "E"].includes(slot)) {
    return NextResponse.json({ ok: false, error: "slot 须为 A–E 之一" }, { status: 400 });
  }
  const stat = recordClick(slot, adId);
  return NextResponse.json({
    ok: true,
    recorded: "memory",
    note: "接 Supabase 后写入 ad_clicks",
    stat,
  });
}
