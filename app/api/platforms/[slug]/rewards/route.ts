import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPlatformReward } from "@/lib/rewards";

export const dynamic = "force-dynamic";

/**
 * GET /api/platforms/[slug]/rewards?locale=xx — 公开读取某平台奖励卡。
 * 请求语言无非草稿行时先回退中文，再回退英文，响应带 translation_status
 * （'fallback_zh' / 'fallback_en'）/ fallback_locale / machine_translated=true
 * 标注，绝不悄悄回退；英文也没有时 404（前台此时应隐藏奖励区，不编造内容）。
 * 公开状态为四种（migration-011）：published 已核实 / pending_verification
 * 待核实 / ended 已结束 / no_activity 无公开活动；草稿不公开。
 */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "Database unavailable" } }, { status: 503 });
  const { slug } = await ctx.params;
  const locale = new URL(req.url).searchParams.get("locale") ?? "en";
  const reward = await getPlatformReward(db, slug, locale);
  if (!reward) return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "No reward available" } }, { status: 404 });
  return NextResponse.json({ ok: true, data: reward });
}
