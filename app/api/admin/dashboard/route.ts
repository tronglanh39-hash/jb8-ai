import { guard, ok } from "../_lib";
import { getTrafficStats, utcDay } from "@/lib/traffic";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/dashboard — 真实 D1 计数，无数据返回 0，绝不编造。
 * ?range=7d|30d（默认 7d）：趋势序列按天聚合。
 * 兼容说明：migration-003 的新表（platform_clicks / community_* / popup_*）
 * 在旧库不存在时安全降级为 0/[]，不让总览崩掉。
 */
export async function GET(req?: Request) {
  const g = await guard("dashboard");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = req ? new URL(req.url).searchParams : new URLSearchParams();
  const days = sp.get("range") === "30d" ? 30 : 7;

  const count = async (sql: string, ...args: unknown[]) => {
    try {
      const row = await db.prepare(sql).bind(...args).first<{ n: number }>();
      return row?.n ?? 0;
    } catch {
      return 0;
    }
  };
  const safeAll = async <T,>(sql: string, ...args: unknown[]): Promise<T[]> => {
    try {
      const { results } = await db.prepare(sql).bind(...args).all<T>();
      return results;
    } catch {
      return [];
    }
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

  // 待办：趣社区待审帖、未处理举报、待审趣站；异常：降级/停用链、有效封禁数。
  const [communityPending, reportsOpen, chainsDegraded, bansActive, popupEnabled, popupImpToday, popupClickToday, usersNew7d, postsTotal] =
    await Promise.all([
      count("SELECT COUNT(*) AS n FROM community_posts WHERE status = 'pending' AND deleted_at IS NULL"),
      count("SELECT COUNT(*) AS n FROM community_reports WHERE status = 'open'"),
      count("SELECT COUNT(*) AS n FROM browser_chains WHERE status != 'active'"),
      count("SELECT COUNT(*) AS n FROM user_bans WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > datetime('now'))"),
      count("SELECT COUNT(*) AS n FROM popup_ad WHERE enabled = 1"),
      count("SELECT COUNT(*) AS n FROM popup_events WHERE type = 'impression' AND date(created_at) = date('now')"),
      count("SELECT COUNT(*) AS n FROM popup_events WHERE type = 'click' AND date(created_at) = date('now')"),
      count("SELECT COUNT(*) AS n FROM users WHERE datetime(created_at) >= datetime('now', '-7 days')"),
      count("SELECT COUNT(*) AS n FROM community_posts WHERE deleted_at IS NULL"),
    ]);

  // 趋势序列：按天聚合（近 N 天，含今天；无数据的天补 0）。
  const dayLabels: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    dayLabels.push(d.toISOString().slice(0, 10));
  }
  const since = dayLabels[0];
  const series = async (sql: string) => {
    const rows = await safeAll<{ day: string; n: number }>(sql, since);
    const map = new Map(rows.map((r) => [String(r.day), r.n]));
    return dayLabels.map((d) => map.get(d) ?? 0);
  };
  const [clicksTrend, postsTrend, usersTrend, adImpTrend, affTrend] = await Promise.all([
    series("SELECT day, COUNT(*) AS n FROM platform_clicks WHERE day >= ? GROUP BY day"),
    series("SELECT date(created_at) AS day, COUNT(*) AS n FROM community_posts WHERE date(created_at) >= ? GROUP BY day"),
    series("SELECT date(created_at) AS day, COUNT(*) AS n FROM users WHERE date(created_at) >= ? GROUP BY day"),
    series("SELECT date(created_at) AS day, COUNT(*) AS n FROM ad_events WHERE event_type = 'impression' AND date(created_at) >= ? GROUP BY day"),
    series("SELECT date(created_at) AS day, COUNT(*) AS n FROM affiliate_events WHERE event_type = 'click' AND date(created_at) >= ? GROUP BY day"),
  ]);

  const { results: auditRecent } = await db
    .prepare("SELECT id, actor_email, action, entity, entity_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 10")
    .all<Record<string, unknown>>();
  // 流量统计今日 PV / UV（2026-11-28 流量模块 C 组）：traffic_events 表
  // 不存在时 getTrafficStats 降级为 0，总览不崩。
  const today = utcDay();
  const trafficTodayStats = await getTrafficStats(db, { from: today, to: today });
  const trafficToday = { pv: trafficTodayStats.summary.pv, uv: trafficTodayStats.summary.uv };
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
    range: `${days}d`,
    trend: { days: dayLabels, clicks: clicksTrend, posts: postsTrend, users: usersTrend, adImpressions: adImpTrend, affiliateClicks: affTrend },
    pending: { communityPosts: communityPending, reportsOpen, funSites: funPending },
    popup: { enabled: popupEnabled, impressionsToday: popupImpToday, clicksToday: popupClickToday },
    usersNew7d,
    postsTotal,
    trafficToday,
    alerts: { chainsDegraded, bansActive },
  });
}
