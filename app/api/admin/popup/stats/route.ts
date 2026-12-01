/**
 * GET /api/admin/popup/stats — 弹窗广告去重统计；?format=csv 导出 CSV 报表。
 * 口径（lib/popup.ts）：曝光/点击/关闭均按 (viewer_hash, day) 去重；
 * CTR = 去重点击 / 去重曝光 × 100%。
 * 统计为全轮换 id + 旧 id='popup' 的汇总（getPopupStatsTotal，popup_id='all'），
 * 缺陷 A 修复后事件按当日轮换 id 记录，单查 'popup' 会误报 0。
 */
import { guard, ok, fail } from "../../_lib";
import { getPopupStatsTotal } from "@/lib/popup";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const format = new URL(req.url).searchParams.get("format") ?? "";
  const stats = await getPopupStatsTotal(g.db);
  if (format === "csv") {
    const header = "popup_id,impressions,clicks,closes,ctr_percent,close_rate_percent";
    const line = [
      stats.popup_id,
      stats.impressions,
      stats.clicks,
      stats.closes,
      stats.ctr,
      stats.close_rate,
    ].join(",");
    return new Response(`${header}\n${line}\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="popup-stats.csv"',
      },
    });
  }
  if (format && format !== "json") return fail("VALIDATION", "format 须为 json 或 csv", 400);
  return ok(stats);
}
