import { guard, ok } from "../../_lib";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/ads/report — 数据报表服务端全表聚合（ad_events 真实记录）。
 * 背景：报表页此前在浏览器端对 limit=100 的活动列表求和（ads/page.tsx），
 * 100 条以外的活动事件全被漏计，总曝光/总点击与广告主行（服务端全表
 * join）对不上；按广告位汇总的活动数同样只计前 100 个活动里的分布，
 * 与广告位页的服务端全表计数（ads/slots/route.ts）不一致。
 * 本接口直接在服务端对全表聚合：总数与按位汇总同口径（事件 join 活动，
 * 活动被删的事件不计），保证总数 = 各位之和、按位活动数 = 广告位页计数。
 */
export async function GET() {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const { db } = g;
  const totalRow = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE e.event_type = 'impression') AS impressions,
         (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE e.event_type = 'click') AS clicks`,
    )
    .first<{ impressions: number; clicks: number }>();
  const { results } = await db
    .prepare(
      `SELECT s.code AS slot,
         (SELECT COUNT(*) FROM ad_campaigns c WHERE c.slot_id = s.id) AS campaigns,
         (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE c.slot_id = s.id AND e.event_type = 'impression') AS impressions,
         (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE c.slot_id = s.id AND e.event_type = 'click') AS clicks
         FROM ad_slots s ORDER BY s.code`,
    )
    .all<{ slot: string; campaigns: number; impressions: number; clicks: number }>();
  return ok({
    totals: { impressions: totalRow?.impressions ?? 0, clicks: totalRow?.clicks ?? 0 },
    bySlot: results,
  });
}
