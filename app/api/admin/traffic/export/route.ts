/**
 * GET /api/admin/traffic/export — 流量统计 CSV 导出（管理权限）。
 * ?from=&to=（YYYY-MM-DD，默认近 30 天；与 /api/admin/traffic 同一
 * parseTrafficRange 解析）。第一段按日汇总（date,pv,uv,sessions），
 * 第二段 Top 页面（path,pv,uv）；UTF-8 BOM；Content-Disposition attachment。
 */
import { guard } from "../../_lib";
import { getTrafficStats, parseTrafficRange, trafficStatsToCsv } from "@/lib/traffic";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("dashboard");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const range = parseTrafficRange(sp);
  const stats = await getTrafficStats(g.db, range);
  const csv = trafficStatsToCsv(stats);
  const filename = `traffic-${stats.from}_to_${stats.to}.csv`;
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
