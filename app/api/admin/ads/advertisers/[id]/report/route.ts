/**
 * 按广告主看报表（F4 组，2026-11-28，G13 广告主独立表，migration-031）。
 * GET /api/admin/ads/advertisers/[id]/report?from=YYYY-MM-DD&to=YYYY-MM-DD
 * 归属口径：一次曝光/点击归属到其活动所用素材的广告主（有 advertiser_id
 * 按 id，无 id 的旧素材按 advertiser 文本匹配同名广告主行；见
 * lib/advertisers.ts getAdvertiserReport）。只读真实 ad_events 记录。
 * 权限：ads。
 */
import { fail, guard, ok } from "../../../../_lib";
import { getAdvertiserReport } from "@/lib/advertisers";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from") ?? undefined;
  const to = sp.get("to") ?? undefined;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return fail("VALIDATION", "from/to 须为 YYYY-MM-DD", 400);
  }
  const report = await getAdvertiserReport(g.db, id, { from, to });
  if (!report) return fail("NOT_FOUND", "广告主不存在", 404);
  return ok(report);
}
