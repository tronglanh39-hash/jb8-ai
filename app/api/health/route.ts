import { NextResponse } from "next/server";
import { CHAIN_IDS20 } from "@/lib/chains/types";
import { PLATFORMS } from "@/lib/data/platforms";
import { LOCALES } from "@/lib/i18n";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

/** GET /api/health — 健康检查：平台数以生产 D1 在线数（active=1 且未删除）为准，与 /apps 口径一致（49：CEX 14 + DEX 13 + Betting 14 + Fun 8）；D1 不可用时回退静态注册表 active 数并在响应里注明来源。链数以 V3.8 的 21 条链注册表为准（旧 lib/blockchain 的 5 链表已废弃，2026-11-25 质量审计修正）。 */
export async function GET() {
  let platforms = PLATFORMS.filter((p) => p.active).length;
  let platformsSource: "d1" | "registry" = "registry";
  try {
    const db = getDb();
    if (db) {
      const row = await db
        .prepare("SELECT COUNT(*) AS n FROM platforms WHERE active = 1 AND deleted_at IS NULL")
        .first<{ n: number }>();
      if (row && typeof row.n === "number") {
        platforms = row.n;
        platformsSource = "d1";
      }
    }
  } catch {
    // D1 查询失败时回退注册表（platformsSource 保持 registry），不 500。
  }
  return NextResponse.json({
    ok: true,
    chains: CHAIN_IDS20.length,
    platforms,
    platformsSource,
    locales: LOCALES.length,
  });
}
