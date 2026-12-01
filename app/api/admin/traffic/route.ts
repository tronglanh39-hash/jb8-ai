/**
 * GET /api/admin/traffic — 流量统计报表（管理权限，guard("dashboard")）。
 * ?range=7d|30d|90d 或 ?from=&to=（YYYY-MM-DD，默认 30d）。
 * 返回 { summary, today, daily[], topPages[], referrers[], devices[],
 * browsers[], countries[], locales[], from, to }，无数据全 0 / 空数组；
 * 表不存在时降级为 0，不崩（见 lib/traffic.ts getTrafficStats）。
 */
import { guard, ok } from "../_lib";
import { getTrafficStats, parseTrafficRange } from "@/lib/traffic";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("dashboard");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const range = parseTrafficRange(sp);
  const stats = await getTrafficStats(g.db, range);
  return ok(stats);
}
