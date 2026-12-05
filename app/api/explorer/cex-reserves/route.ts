/**
 * GET /api/explorer/cex-reserves — 交易所资产看板公开读 API（只读最新快照）。
 * 返回 { ok, data: { snapshotDate, fetchedAt, rows } }；无快照（表未建 / 未采集）
 * 时 rows 为空数组，不 500。快照日期为 DefiLlama 数据点本身的 UTC 日期
 *（日快照口径），不是抓取时间。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getLatestCexReserves } from "@/lib/cex-reserves";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getLatestCexReserves(getDb());
  return NextResponse.json({
    ok: true,
    data: snapshot ?? { snapshotDate: null, fetchedAt: null, rows: [] },
  });
}
