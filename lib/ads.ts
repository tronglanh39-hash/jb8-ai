/**
 * lib/ads.ts — JB8.ai 广告系统（类型、广告位、示例广告、内存统计）
 *
 * 依据：需求书第 8 节（广告管理与商业投放）与第 14 节（ad_slots /
 * advertisers / ad_campaigns / ad_creatives / ad_impressions / ad_clicks /
 * ad_billing_records 表）。
 *
 * 广告位 A–E 与需求书附表一致：
 *   A 浏览器地址详情页右侧（交易 / Token / 区块详情页可独立配置）
 *   B 首页 Banner、精选合作广告
 *   C CEX / DEX / Crypto Casino 分类页
 *   D 平台详情、趣站详情、资讯详情页
 *   E 手机端独立广告卡片 / 内容间广告（独立尺寸和位置）
 *
 * 真实性原则：本文件只做内存统计占位，绝不伪造曝光 / 点击 / CTR /
 * 收入。SAMPLE_ADS 仅为演示数据，标注了 `demo: true`。
 *
 * 真实入库替换点（接 Supabase 后）：
 * - recordImpression() → INSERT INTO ad_impressions
 *   (slot, ad_id, campaign_id, locale, device, region, created_at)
 * - recordClick() → INSERT INTO ad_clicks
 *   (slot, ad_id, campaign_id, locale, device, region, created_at)
 * - 统计读取改为按 ad_impressions / ad_clicks 聚合查询；
 *   CTR = 有效点击 / 有效曝光，仅由真实记录算出。
 * 内存 Map 在进程重启后丢失、多实例间不共享，仅用于本地演示。
 */

export type AdSlotId = "A" | "B" | "C" | "D" | "E";

export type AdFormat = "image" | "text" | "banner" | "native" | "html";

export type AdStatus = "draft" | "pending_review" | "active" | "paused" | "expired";

export type PricingModel = "fixed" | "cpm" | "cpc";

export interface AdSlot {
  id: AdSlotId;
  name: string;
  placement: string;
  sizes: string[];
  description: string;
}

export interface Advertiser {
  id: string;
  name: string;
  contactEmail?: string;
  /** draft | active | suspended */
  status: "draft" | "active" | "suspended";
}

export interface Campaign {
  id: string;
  name: string;
  advertiserId: string;
  pricing: PricingModel;
  /** 固定收费金额（按天 / 周 / 月，币种以账单记录为准）；CPM/CPC 为空 */
  fixedPrice?: number;
  /** CPM 单价（每千次有效曝光）；CPC 单价（每次有效点击） */
  unitPrice?: number;
  startAt: string;
  endAt: string;
  status: AdStatus;
}

export interface Ad {
  id: string;
  title: string;
  advertiserId: string;
  campaignId: string;
  slotIds: AdSlotId[];
  format: AdFormat;
  imageUrl?: string;
  targetUrl: string;
  status: AdStatus;
  /** ISO 时间；开始 / 结束时间，到期自动下线 */
  startAt: string;
  endAt: string;
  priority: number;
  targetLocales?: string[];
  targetDevices?: Array<"desktop" | "mobile">;
  /** true = 演示示例广告，不是真实投放 */
  demo?: boolean;
}

export const AD_SLOTS: AdSlot[] = [
  {
    id: "A",
    name: "浏览器详情右侧",
    placement: "浏览器地址详情页右侧；交易、Token、区块详情页可独立配置",
    sizes: ["300x250", "300x600"],
    description: "需求书参考布局：Etherscan 钱包地址详情右侧广告区。不得遮挡余额、地址或交易内容，必须标记 Sponsored / 广告。",
  },
  {
    id: "B",
    name: "首页 Banner",
    placement: "首页 Banner、精选合作广告",
    sizes: ["970x250", "728x90"],
    description: "首页品牌主视觉之外的合作广告位，可配置 Banner 或精选赞助。",
  },
  {
    id: "C",
    name: "分类页广告",
    placement: "CEX、Chain DEX、Crypto Casino 分类页",
    sizes: ["728x90", "970x250"],
    description: "三条平台分类页的横幅广告位。",
  },
  {
    id: "D",
    name: "详情页广告",
    placement: "平台详情、趣站详情、资讯详情页",
    sizes: ["300x250", "336x280"],
    description: "内容详情页内的广告位，不得遮挡正文内容。",
  },
  {
    id: "E",
    name: "移动端广告卡片",
    placement: "手机端独立广告卡片 / 内容间广告，独立尺寸和位置",
    sizes: ["320x100", "300x250"],
    description: "仅移动端展示，独立尺寸和位置，与桌面端广告位分开配置。",
  },
];

export const SAMPLE_ADVERTISERS: Advertiser[] = [
  { id: "adv-demo-1", name: "演示广告主 A", contactEmail: "ads@example.com", status: "active" },
  { id: "adv-demo-2", name: "演示广告主 B", status: "draft" },
];

export const SAMPLE_CAMPAIGNS: Campaign[] = [
  {
    id: "camp-demo-1",
    name: "演示活动：首页 Banner（固定收费）",
    advertiserId: "adv-demo-1",
    pricing: "fixed",
    fixedPrice: 0,
    startAt: "2026-01-01T00:00:00.000Z",
    endAt: "2027-01-01T00:00:00.000Z",
    status: "active",
  },
  {
    id: "camp-demo-2",
    name: "演示活动：详情页 CPC",
    advertiserId: "adv-demo-1",
    pricing: "cpc",
    unitPrice: 0,
    startAt: "2026-01-01T00:00:00.000Z",
    endAt: "2027-01-01T00:00:00.000Z",
    status: "paused",
  },
];

/** 演示广告：价格、曝光、点击均为 0 / 占位，不代表真实投放与收入。 */
export const SAMPLE_ADS: Ad[] = [
  {
    id: "ad-demo-1",
    title: "演示广告：首页精选合作（Sponsored）",
    advertiserId: "adv-demo-1",
    campaignId: "camp-demo-1",
    slotIds: ["B"],
    format: "banner",
    targetUrl: "https://jb8.ai",
    status: "active",
    startAt: "2026-01-01T00:00:00.000Z",
    endAt: "2027-01-01T00:00:00.000Z",
    priority: 10,
    targetLocales: ["en", "zh-CN"],
    targetDevices: ["desktop", "mobile"],
    demo: true,
  },
  {
    id: "ad-demo-2",
    title: "演示广告：浏览器详情右侧（Sponsored）",
    advertiserId: "adv-demo-1",
    campaignId: "camp-demo-2",
    slotIds: ["A"],
    format: "native",
    targetUrl: "https://jb8.ai",
    status: "paused",
    startAt: "2026-01-01T00:00:00.000Z",
    endAt: "2027-01-01T00:00:00.000Z",
    priority: 5,
    demo: true,
  },
];

/** 广告是否处于可投放状态：active 且在开始 / 结束时间之内。 */
export function isAdActive(ad: Ad, now: Date = new Date()): boolean {
  if (ad.status !== "active") return false;
  const start = new Date(ad.startAt).getTime();
  const end = new Date(ad.endAt).getTime();
  const t = now.getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  return t >= start && t <= end;
}

/** 取某广告位当前可投放的广告，按 priority 降序。无广告时返回 []，调用方须隐藏容器、不留空白。 */
export function getActiveAdsForSlot(slot: AdSlotId, now: Date = new Date()): Ad[] {
  return SAMPLE_ADS.filter((ad) => ad.slotIds.includes(slot) && isAdActive(ad, now)).sort(
    (a, b) => b.priority - a.priority,
  );
}

// ---------------------------------------------------------------------------
// 服务端内存统计（演示占位）
// 真实入库替换点：把下面的 Map 操作换成 Supabase 写入
//   ad_impressions / ad_clicks（见文件头注释），并按表聚合出统计。
// CTR 只能由真实记录算出：ctr = clicks / impressions（impressions 为 0 时为 null）。
// ---------------------------------------------------------------------------

export interface AdStat {
  slot: string;
  adId: string;
  impressions: number;
  clicks: number;
  /** 有效点击 / 有效曝光；无曝光时为 null，不伪造。 */
  ctr: number | null;
}

const memoryStats = new Map<string, { impressions: number; clicks: number }>();

function statKey(slot: string, adId: string): string {
  return `${slot}:${adId}`;
}

function toStat(slot: string, adId: string): AdStat {
  const row = memoryStats.get(statKey(slot, adId)) ?? { impressions: 0, clicks: 0 };
  return {
    slot,
    adId,
    impressions: row.impressions,
    clicks: row.clicks,
    ctr: row.impressions > 0 ? row.clicks / row.impressions : null,
  };
}

/** 记录一次曝光（内存占位）。真实入库点：INSERT INTO ad_impressions。 */
export function recordImpression(slot: string, adId: string): AdStat {
  const key = statKey(slot, adId);
  const row = memoryStats.get(key) ?? { impressions: 0, clicks: 0 };
  row.impressions += 1;
  memoryStats.set(key, row);
  return toStat(slot, adId);
}

/** 记录一次有效点击（内存占位）。真实入库点：INSERT INTO ad_clicks。无效点击识别见 docs/ADS.md。 */
export function recordClick(slot: string, adId: string): AdStat {
  const key = statKey(slot, adId);
  const row = memoryStats.get(key) ?? { impressions: 0, clicks: 0 };
  row.clicks += 1;
  memoryStats.set(key, row);
  return toStat(slot, adId);
}

export function getAdStat(slot: string, adId: string): AdStat {
  return toStat(slot, adId);
}

export function listAdStats(): AdStat[] {
  return [...memoryStats.keys()].map((key) => {
    const [slot, adId] = key.split(":");
    return toStat(slot, adId);
  });
}
