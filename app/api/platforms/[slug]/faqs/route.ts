import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPlatformFaqs } from "@/lib/rewards";

export const dynamic = "force-dynamic";

/**
 * GET /api/platforms/[slug]/faqs?locale=xx — 公开读取某平台 FAQ。
 * 请求语言无已发布条目时整组回退英文，每条带 translation_status /
 * machine_translated 标注，绝不悄悄回退中文。
 */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "Database unavailable" } }, { status: 503 });
  const { slug } = await ctx.params;
  const locale = new URL(req.url).searchParams.get("locale") ?? "en";
  const items = await getPlatformFaqs(db, slug, locale);
  const translation_status = items.length > 0 ? (items[0].translation_status ?? "native") : "native";
  return NextResponse.json({
    ok: true,
    data: { items, translation_status, fallback_locale: items[0]?.fallback_locale ?? null, machine_translated: items[0]?.machine_translated ?? false },
  });
}
