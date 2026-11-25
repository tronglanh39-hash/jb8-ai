import { NextResponse } from "next/server";
import { CHAIN_IDS } from "@/lib/blockchain/types";
import { PLATFORMS } from "@/lib/data/platforms";
import { LOCALES } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/** GET /api/health — 健康检查：链 / 平台 / 语言数均由真实数据源得出，不硬编码。 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    chains: CHAIN_IDS.length,
    platforms: PLATFORMS.length,
    locales: LOCALES.length,
  });
}
