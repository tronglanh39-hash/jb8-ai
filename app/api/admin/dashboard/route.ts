import { guard, ok } from '../_lib';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/dashboard — 真实 D1 计数，无数据返回 0，绝不编造。
 * 平台总数/已上架、待审趣站、今日广告曝光/点击、Affiliate 点击、
 * 近 7 天链查询数、审计日志最新 10 条。
 */
export async function GET() {
  const g = await guard("dashboard");
  if ("res" in g) return g.res;
  const { db } = g;
  const count = async (sql: string, ...args: unknown[]) => {
    const row = await db.prepare(sql).bind(...args).first<{ n: number }>();
    return row?.n ?? 0;
  };
  const [platformsTotal, platformsActive, funPending, adImpToday, adClickToday, affClicks, affClicksToday, chainQueries7d, usersTotal] =
    await Promise.all([
      count("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL"),
      count("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL AND active = 1"),
      count("SELECT COUNT(*) AS n FROM fun_sites WHERE status = 'pending' AND deleted_at IS NULL"),
      count("SELECT COUNT(*) AS n FROM ad_events WHERE event_type = 'impression' AND date(created_at) = date('now')"),
      count("SELECT COUNT(*) AS n FROM ad_events WHERE event_type = 'click' AND date(created_at) = date('now')"),
      count("SELECT COUNT(*) AS n FROM affiliate_events WHERE event_type = 'click'"),
      count("SELECT COUNT(*) AS n FROM affiliate_events WHERE event_type = 'click' AND date(created_at) = date('now')"),
      count("SELECT COUNT(*) AS n FROM browser_query_logs WHERE created_at >= datetime('now', '-7 days')"),
      count("SELECT COUNT(*) AS n FROM users WHERE status = 'active'"),
    ]);
  const { results: auditRecent } = await db
    .prepare("SELECT id, actor_email, action, entity, entity_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 10")
    .all<Record<string, unknown>>();
  const { results: chainCounts } = await db
    .prepare("SELECT chain, COUNT(*) AS n FROM browser_query_logs WHERE created_at >= datetime('now', '-7 days') GROUP BY chain ORDER BY n DESC")
    .all<{ chain: string; n: number }>();
  return ok({
    platforms: { total: platformsTotal, active: platformsActive },
    funSitesPending: funPending,
    adsToday: { impressions: adImpToday, clicks: adClickToday },
    affiliate: { clicksTotal: affClicks, clicksToday: affClicksToday },
    chainQueries7d,
    chainQueriesByChain7d: chainCounts,
    usersActive: usersTotal,
    auditRecent,
  });
}
