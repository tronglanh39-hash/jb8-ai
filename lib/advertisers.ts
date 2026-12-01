/**
 * JB8.ai — 广告主读取层（F4 组，2026-11-28，G13 广告主独立表，migration-031）。
 *
 * 表结构见 database/migration-031-advertisers.sql：
 *   advertisers（id、name UNIQUE COLLATE NOCASE、contact_name、contact_email、
 *   contact_im、status draft/active/suspended、notes）
 *   ad_creatives.advertiser_id（外键；advertiser 文本列保留作展示冗余）。
 *
 * 显示口径（与 serveAd、素材列表、报表一致）：
 *   广告主名 = COALESCE(advertisers.name, ad_creatives.advertiser)。
 *   素材无 advertiser_id 时回退显示 advertiser 文本（旧数据/旧接口兼容）。
 *
 * 结算归属口径（报表用）：一次曝光/点击归属到其活动所用素材的广告主——
 *   有 advertiser_id 按 id 归属；无 advertiser_id 的旧素材按 advertiser
 *   文本（大小写不敏感）匹配同名广告主行归属；两者皆无时不归属到任何
 *   广告主（不编造归属）。
 *
 * 停用语义：status='suspended' 或 'draft' 的广告主名下素材不投放
 *   （serveAd 排除），素材 approved 状态与活动状态均不动，恢复 active
 *   后即恢复投放。
 *
 * 旧库（未应用 migration-031）时本文件函数抛错，调用方（后台 API）须
 *   捕获并返回 ADVERTISERS_TABLE_MISSING；前台投放入口 serveAd 另有
 *   回退查询，不走本文件。
 */
import type { D1Like } from "./d1";

export const ADVERTISER_STATUSES = ["draft", "active", "suspended"] as const;
export type AdvertiserStatus = (typeof ADVERTISER_STATUSES)[number];

export const ADVERTISER_STATUS_LABEL: Record<AdvertiserStatus, string> = {
  draft: "未启用",
  active: "投放中",
  suspended: "已停用",
};

export interface AdvertiserAdminRow {
  id: string;
  name: string;
  contact_name: string;
  contact_email: string;
  contact_im: string;
  status: AdvertiserStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  /** 关联素材数（advertiser_id 指向本行）。 */
  creative_count: number;
  /** 其中已审核通过的素材数。 */
  approved_creative_count: number;
  /** 引用其素材的活动数。 */
  campaign_count: number;
  /** 归属到本广告主的真实曝光/点击（ad_events 口径，见文件头）。 */
  impressions: number;
  clicks: number;
}

export interface AdvertiserCreativeSummary {
  id: string;
  title: string;
  slot_id: string;
  slot_code: string | null;
  status: string;
}

/** 素材 JOIN 广告主的 SQL 片段（素材表别名须为 c）。 */
export const ADVERTISER_JOIN =
  "LEFT JOIN advertisers a ON a.id = c.advertiser_id";
/** 素材展示用广告主名（有行取行名，无行回退素材文本）。 */
export const ADVERTISER_NAME_EXPR = "COALESCE(a.name, c.advertiser)";

/**
 * 归属条件：事件所属活动 → 素材 → 广告主（事件表别名 e、活动表别名 camp、
 * 素材表别名 cr）。有 advertiser_id 按 id；无 id 的旧素材按文本匹配。
 */
export function advertiserAttributionCondition(advertiserIdParam: string, advertiserNameParam: string): string {
  return `(cr.advertiser_id = ${advertiserIdParam} OR (cr.advertiser_id IS NULL AND cr.advertiser = ${advertiserNameParam}))`;
}

interface AdvertiserRowRaw {
  id: string;
  name: string;
  contact_name: string;
  contact_email: string;
  contact_im: string;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
  creative_count: number;
  approved_creative_count: number;
  campaign_count: number;
  impressions: number;
  clicks: number;
}

function toAdminRow(r: AdvertiserRowRaw): AdvertiserAdminRow {
  return {
    ...r,
    status: (ADVERTISER_STATUSES as readonly string[]).includes(r.status)
      ? (r.status as AdvertiserStatus)
      : "active",
  };
}

/** 广告主列表（含素材/活动/曝光/点击计数；?q 按名称/联系人/邮箱搜索，?status 筛选）。 */
export async function listAdvertisersAdmin(
  db: D1Like,
  opts: { q?: string; status?: string } = {},
): Promise<AdvertiserAdminRow[]> {
  const conds: string[] = [];
  const args: unknown[] = [];
  if (opts.q) {
    conds.push("(a.name LIKE ? OR a.contact_name LIKE ? OR a.contact_email LIKE ?)");
    args.push(`%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`);
  }
  if (opts.status) {
    conds.push("a.status = ?");
    args.push(opts.status);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT a.*,
              (SELECT COUNT(*) FROM ad_creatives c WHERE c.advertiser_id = a.id) AS creative_count,
              (SELECT COUNT(*) FROM ad_creatives c WHERE c.advertiser_id = a.id AND c.status = 'approved') AS approved_creative_count,
              (SELECT COUNT(*) FROM ad_campaigns camp JOIN ad_creatives c ON c.id = camp.creative_id WHERE c.advertiser_id = a.id) AS campaign_count,
              (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns camp ON camp.id = e.campaign_id JOIN ad_creatives cr ON cr.id = camp.creative_id
                WHERE e.event_type = 'impression' AND (cr.advertiser_id = a.id OR (cr.advertiser_id IS NULL AND cr.advertiser = a.name))) AS impressions,
              (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns camp ON camp.id = e.campaign_id JOIN ad_creatives cr ON cr.id = camp.creative_id
                WHERE e.event_type = 'click' AND (cr.advertiser_id = a.id OR (cr.advertiser_id IS NULL AND cr.advertiser = a.name))) AS clicks
         FROM advertisers a ${where} ORDER BY a.updated_at DESC, a.name ASC`,
    )
    .bind(...args)
    .all<AdvertiserRowRaw>();
  return results.map(toAdminRow);
}

/** 单个广告主（含计数；不存在返回 null）。 */
export async function getAdvertiserAdmin(db: D1Like, id: string): Promise<AdvertiserAdminRow | null> {
  const rows = await listAdvertisersAdmin(db);
  return rows.find((r) => r.id === id) ?? null;
}

/** 某广告主名下的素材摘要（供详情/删除拦截提示）。 */
export async function listAdvertiserCreatives(
  db: D1Like,
  advertiserId: string,
): Promise<AdvertiserCreativeSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.title, c.slot_id, s.code AS slot_code, c.status
         FROM ad_creatives c LEFT JOIN ad_slots s ON s.id = c.slot_id
        WHERE c.advertiser_id = ? ORDER BY c.updated_at DESC`,
    )
    .bind(advertiserId)
    .all<AdvertiserCreativeSummary>();
  return results;
}

/** 按名称找广告主行（大小写不敏感；供素材写接口自动关联用）。 */
export async function findAdvertiserByName(
  db: D1Like,
  name: string,
): Promise<{ id: string; name: string; status: string } | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;
  return db
    .prepare("SELECT id, name, status FROM advertisers WHERE name = ?")
    .bind(trimmed)
    .first<{ id: string; name: string; status: string }>();
}

export interface CreativeAdvertiserResolution {
  /** 关联的广告主 id（无则 null：纯文本素材）。 */
  advertiserId: string | null;
  /** 双写进 ad_creatives.advertiser 的展示文本。 */
  advertiserText: string;
  /** 非空 = 校验失败，调用方返回 400。 */
  error?: string;
}

/**
 * 素材写接口的广告主解析（POST/PATCH 共用，双写规则）：
 * - 传 advertiser_id：须存在（否则 400），展示文本取广告主当前标准名；
 * - 只传 advertiser 文本：按名自动关联已建广告主行（大小写不敏感），
 *   无同名行时保持纯文本、advertiser_id 为 null（旧接口兼容）；
 * - advertiser_id 显式传 null/""：解除关联，展示文本用传入文本或原值。
 */
export async function resolveCreativeAdvertiser(
  db: D1Like,
  input: { advertiserId?: unknown; advertiserText?: string; currentAdvertiserId?: string | null; currentAdvertiserText?: string },
): Promise<CreativeAdvertiserResolution> {
  const text = (input.advertiserText ?? "").trim();
  if (input.advertiserId !== undefined && input.advertiserId !== null && String(input.advertiserId).trim() !== "") {
    const row = await db
      .prepare("SELECT id, name FROM advertisers WHERE id = ?")
      .bind(String(input.advertiserId).trim())
      .first<{ id: string; name: string }>();
    if (!row) return { advertiserId: null, advertiserText: text, error: "广告主不存在" };
    return { advertiserId: row.id, advertiserText: row.name };
  }
  if (input.advertiserId !== undefined && (input.advertiserId === null || String(input.advertiserId).trim() === "")) {
    // 显式解除关联。
    return { advertiserId: null, advertiserText: text || input.currentAdvertiserText || "" };
  }
  if (text) {
    const linked = await findAdvertiserByName(db, text);
    if (linked) return { advertiserId: linked.id, advertiserText: linked.name };
    return { advertiserId: null, advertiserText: text };
  }
  return { advertiserId: input.currentAdvertiserId ?? null, advertiserText: input.currentAdvertiserText ?? "" };
}

export interface AdvertiserReportCampaignRow {
  campaignId: string;
  campaignName: string;
  slotCode: string;
  impressions: number;
  clicks: number;
  uniqueUsers: number;
  ctr: number | null;
}

export interface AdvertiserReport {
  advertiserId: string;
  advertiserName: string;
  totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null; campaigns: number };
  rows: AdvertiserReportCampaignRow[];
}

/**
 * 按广告主聚合报表（ad_events 真实记录；from/to 为 YYYY-MM-DD 含当日，
 * 与 lib/ads.ts getAdReport 同款日期口径）。归属口径见文件头。
 * 广告主不存在返回 null。
 */
export async function getAdvertiserReport(
  db: D1Like,
  advertiserId: string,
  filters: { from?: string; to?: string } = {},
): Promise<AdvertiserReport | null> {
  const adv = await db
    .prepare("SELECT id, name FROM advertisers WHERE id = ?")
    .bind(advertiserId)
    .first<{ id: string; name: string }>();
  if (!adv) return null;
  const conds: string[] = [];
  const args: unknown[] = [];
  if (filters.from) {
    conds.push("e.created_at >= ?");
    args.push(`${filters.from} 00:00:00`);
  }
  if (filters.to) {
    conds.push("e.created_at < ?");
    const to = new Date(`${filters.to}T00:00:00.000Z`);
    to.setUTCDate(to.getUTCDate() + 1);
    args.push(`${to.toISOString().slice(0, 10)} 00:00:00`);
  }
  const where = conds.length ? `AND ${conds.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT camp.id AS campaign_id, camp.name AS campaign_name, s.code AS slot_code,
              SUM(CASE WHEN e.event_type = 'impression' THEN 1 ELSE 0 END) AS impressions,
              SUM(CASE WHEN e.event_type = 'click' THEN 1 ELSE 0 END) AS clicks,
              COUNT(DISTINCT e.ip_hash) AS unique_users
         FROM ad_events e
         JOIN ad_campaigns camp ON camp.id = e.campaign_id
         JOIN ad_creatives cr ON cr.id = camp.creative_id
         LEFT JOIN ad_slots s ON s.id = camp.slot_id
        WHERE (cr.advertiser_id = ? OR (cr.advertiser_id IS NULL AND cr.advertiser = ?)) ${where}
        GROUP BY camp.id, camp.name, s.code
        ORDER BY impressions DESC, camp.name ASC`,
    )
    .bind(adv.id, adv.name, ...args)
    .all<{
      campaign_id: string;
      campaign_name: string;
      slot_code: string | null;
      impressions: number;
      clicks: number;
      unique_users: number;
    }>();
  const rows: AdvertiserReportCampaignRow[] = results.map((r) => ({
    campaignId: r.campaign_id,
    campaignName: r.campaign_name,
    slotCode: r.slot_code ?? "",
    impressions: r.impressions,
    clicks: r.clicks,
    uniqueUsers: r.unique_users,
    ctr: r.impressions > 0 ? r.clicks / r.impressions : null,
  }));
  const impressions = rows.reduce((a, r) => a + r.impressions, 0);
  const clicks = rows.reduce((a, r) => a + r.clicks, 0);
  // 独立用户须整广告主去重，不能把各活动去重数相加（同一用户可能点多个活动）。
  const totalsRow = await db
    .prepare(
      `SELECT COUNT(DISTINCT e.ip_hash) AS unique_users
         FROM ad_events e
         JOIN ad_campaigns camp ON camp.id = e.campaign_id
         JOIN ad_creatives cr ON cr.id = camp.creative_id
        WHERE (cr.advertiser_id = ? OR (cr.advertiser_id IS NULL AND cr.advertiser = ?)) ${where}`,
    )
    .bind(adv.id, adv.name, ...args)
    .first<{ unique_users: number }>();
  const uniqueUsers = totalsRow?.unique_users ?? 0;
  return {
    advertiserId: adv.id,
    advertiserName: adv.name,
    totals: {
      impressions,
      clicks,
      uniqueUsers,
      ctr: impressions > 0 ? clicks / impressions : null,
      campaigns: rows.length,
    },
    rows,
  };
}
