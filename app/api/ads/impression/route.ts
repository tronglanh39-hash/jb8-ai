import { NextResponse } from "next/server";
import { recordImpression } from "@/lib/ads";

export const dynamic = "force-dynamic";

/**
 * POST /api/ads/impression — 记录一次广告曝光。
 * Body: { slot: "A" | "B" | "C" | "D" | "E", adId: string }
 * 当前写入服务端内存（recorded: "memory"）；接 Supabase 后写入
 * ad_impressions 表。不伪造 CTR：CTR 只能由真实记录算出。
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { slot, adId } = (body ?? {}) as { slot?: unknown; adId?: unknown };
  if (typeof slot !== "string" || !["A", "B", "C", "D", "E"].includes(slot)) {
    return NextResponse.json({ ok: false, error: "slot 须为 A–E 之一" }, { status: 400 });
  }
  if (typeof adId !== "string" || adId.trim() === "") {
    return NextResponse.json({ ok: false, error: "adId 不能为空" }, { status: 400 });
  }
  const stat = recordImpression(slot, adId);
  return NextResponse.json({
    ok: true,
    recorded: "memory",
    note: "接 Supabase 后写入 ad_impressions",
    stat,
  });
}
