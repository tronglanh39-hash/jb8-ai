import { NextResponse } from "next/server";
import { CHAIN_IDS20 } from "@/lib/chains/types";
import { PLATFORMS } from "@/lib/data/platforms";
import { LOCALES } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/** GET /api/health — 健康检查：链 / 平台 / 语言数均由真实数据源得出，不硬编码。链数以 V3.8 的 21 条链注册表为准（旧 lib/blockchain 的 5 链表已废弃，2026-11-25 质量审计修正）。 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    chains: CHAIN_IDS20.length,
    platforms: PLATFORMS.length,
    locales: LOCALES.length,
  });
}
