/** GET /api/community/levels — 等级 V1–V10 配置（阈值/名称/徽章/权益，后台可改）。 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getLevelConfigs, parsePerks } from "@/lib/user-points";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const levels = await getLevelConfigs(db);
  return NextResponse.json({
    ok: true,
    data: {
      items: levels.map((l) => ({
        level: l.level,
        minPoints: l.minPoints,
        name: l.name,
        badge: l.badge,
        perks: parsePerks(JSON.stringify(l.perks)),
      })),
    },
  });
}
