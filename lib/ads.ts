/**
 * lib/ads.ts — JB8.ai 广告系统（类型、广告位、示例广告、内存统计）
 *
 * 依据：需求书第 8 节（广告管理与商业投放）与第 14 节（ad_slots /
 * advertisers / ad_campaigns / ad_creatives / ad_impressions / ad_clicks /
 * ad_billing_records 表）。
 *
 * 广告位 A–F 与需求书附表一致（F 为 2026-11-30 第二阶段新增：
 * 底部悬浮广告条专用位，仅浮条使用，不与任何卡片位共用）：
 *   A 浏览器地址详情页右侧（交易 / Token / 区块详情页可独立配置）
 *   B 首页 Banner、精选合作广告
 *   C CEX / DEX / Crypto Casino 分类页
 *   D 平台详情、趣站详情、资讯详情页
 *   E 手机端独立广告卡片 / 内容间广告（独立尺寸和位置）
 *   F 底部悬浮广告条（仅浮条使用，同一创意不得在同一页与 E 位卡片同时出现）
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

// ---------------------------------------------------------------------------
// 广告总开关（2026-12-03，用户令：全站广告全部关掉）
// 关掉 ≠ 删除：广告数据（D1 ad_* 表）、后台管理入口、曝光/点击上报与
// 结算口径全部保留，只是不再向前台投放；恢复时把下面的默认值改回
// true 即可。默认 false：serveAd 一律返回 null（含无 D1 时的 SAMPLE_ADS
// 演示回落），弹窗 resolveServe 同样经 isAdsEnabled() 拦截。
// ---------------------------------------------------------------------------

/** 广告总开关：false = 全站停投（默认，2026-12-03 用户令）。 */
let adsEnabled = false;

/** 总开关读数（供 lib/popup.ts 与测试用）。 */
export function isAdsEnabled(): boolean {
  return adsEnabled;
}

/**
 * 总开关设置（仅供测试用：投放逻辑测试在 beforeEach 开、afterEach 关；
 * 生产代码任何地方不调用；恢复投放时改上面的默认值）。
 */
export function setAdsEnabled(enabled: boolean): void {
  adsEnabled = enabled;
}

export type AdSlotId = "A" | "B" | "C" | "D" | "E" | "F";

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
  contactName?: string;
  contactEmail?: string;
  contactIm?: string;
  notes?: string;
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
  {
    id: "F",
    name: "底部悬浮广告条",
    placement: "全站底部悬浮横条（仅浮条使用，不与任何卡片位共用）",
    sizes: ["720x66", "100%x109"],
    description: "底部悬浮广告条专用位；同一创意不得在同一页与 E 位卡片同时出现。",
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

// ---------------------------------------------------------------------------
// D1 真实投放 / 追踪 / 报表（2026-11-25 整改，子代理 C）
// 数据表：ad_slots / ad_creatives / ad_campaigns / ad_events（见
// database/d1-schema.sql）。无 D1 绑定时回落到本文件的 SAMPLE_ADS 与内存
// 统计（recorded: "memory"，并明确标注 demo），绝不伪造数字。
// ---------------------------------------------------------------------------

import { getDb, newId, type D1Like } from "./d1";

export interface ServedAd {
  campaignId: string;
  campaignName: string;
  creativeId: string;
  title: string;
  body: string;
  imageUrl: string;
  targetUrl: string;
  advertiser: string;
  slotCode: string;
  locale: string;
  device: string;
  priority: number;
  weight: number;
  /**
   * AD-B：该活动的每日频次上限（ad_campaigns.freq_cap_per_day）。
   * null = 未设置（默认不限频，具体数值由用户/运营定，不编数）。
   */
  freqCapPerDay: number | null;
  /** true = 内置演示广告（无 D1 时的回落），不是真实投放。 */
  demo?: boolean;
  source: "d1" | "sample";
}

interface CampaignCandidate {
  campaign_id: string;
  campaign_name: string;
  creative_id: string;
  advertiser: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  creative_locale: string;
  priority: number;
  weight: number;
  max_impressions: number | null;
  max_clicks: number | null;
  /** AD-B：每日频次上限；null = 未设置（默认不限频）。 */
  freq_cap_per_day: number | null;
}

export async function sha256HexShort(text: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    return `fnv_${(h >>> 0).toString(16)}`;
  }
}

/** 取客户端 IP（只用于哈希去重，不存原文；取不到时为空字符串）。 */
export function getClientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() ?? "";
  const xr = request.headers.get("x-real-ip");
  if (xr) return xr.trim();
  return "";
}

function utcDay(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function utcHour(d = new Date()): string {
  return d.toISOString().slice(0, 13).replace("T", "-");
}

/**
 * 曝光去重键：impression:{campaign}:{ipHash}:{YYYY-MM-DD}
 * 点击去重键：click:{campaign}:{ipHash}:{YYYY-MM-DD-HH}
 * 同一 IP 同一天的重复曝光 / 同一小时内的重复点击只计一次。
 */
export function adDedupeKey(
  eventType: "impression" | "click",
  campaignId: string,
  ipHash: string,
  now = new Date(),
): string {
  return eventType === "impression"
    ? `impression:${campaignId}:${ipHash}:${utcDay(now)}`
    : `click:${campaignId}:${ipHash}:${utcHour(now)}`;
}

function sampleToServed(ad: Ad, slot: AdSlotId): ServedAd {
  return {
    campaignId: ad.campaignId,
    campaignName: "",
    creativeId: ad.id,
    title: ad.title,
    body: "",
    imageUrl: ad.imageUrl ?? "",
    targetUrl: ad.targetUrl,
    advertiser: "",
    slotCode: slot,
    locale: "",
    device: "all",
    priority: ad.priority,
    weight: 1,
    freqCapPerDay: null,
    demo: ad.demo ?? true,
    source: "sample",
  };
}

/**
 * 取某广告位当前有效的广告（D1）：campaign status=active、时间窗内、
 * device/locale 匹配、创意 approved、未超 max_impressions/max_clicks、
 * 未超 freq_cap_per_day（当日曝光数，null = 未设置、默认不限频），
 * 按 priority DESC、weight DESC 排序，取第一条。无有效广告返回 null
 *（调用方隐藏容器，不留空白占位）。无 D1 时回落到 SAMPLE_ADS（demo）。
 *
 * AD-B 跨插槽去重：opts.excludeCreativeIds 列出的创意一律跳过、取次优
 *（同一页面、同一视口、同一创意只出现一次；先渲染的插槽优先）。
 * AD-B 设备端：opts.device 为 "desktop" | "mobile" | "all" 时按设备端
 * 过滤；不传（undefined）时不过滤设备（调用方无请求上下文、设备未知
 * 时的回退，与旧 d1AdForSlot 无设备过滤的行为一致）。
 *
 * G13（migration-031）：素材挂广告主行时，广告主 status 须为 active
 * 才投放（suspended/draft 名下素材立即停投，素材 approved 状态不动，
 * 恢复 active 即恢复投放）；展示名取广告主标准名，无 advertiser_id
 * 的旧素材回退显示 advertiser 文本。旧库（无 advertisers 表）回退
 * 旧查询，前台展示不受影响。
 */
export async function serveAd(
  db: D1Like | null,
  slotCode: string,
  opts: { locale?: string; device?: string; excludeCreativeIds?: string[] } = {},
): Promise<ServedAd | null> {
  // 广告总开关关闭时一律不投放（含无 D1 时的 SAMPLE_ADS 演示回落）；
  // 调用方（AdSlot / /api/ads/serve / 曝光点击校验）隐藏容器、不留空白。
  if (!adsEnabled) return null;
  const locale = (opts.locale ?? "").trim();
  const device = (opts.device ?? "").trim().toLowerCase();
  const deviceFilter =
    device === "mobile" ? "mobile" : device === "desktop" ? "desktop" : device === "all" ? "all" : undefined;
  const excluded = new Set(opts.excludeCreativeIds ?? []);
  if (!db) {
    const ads = getActiveAdsForSlot(slotCode as AdSlotId).filter((ad) => !excluded.has(ad.id));
    const ad = ads[0] ?? null;
    return ad ? sampleToServed(ad, slotCode as AdSlotId) : null;
  }
  const now = new Date().toISOString();
  const baseWhere = `s.code = ? AND s.active = 1
          AND c.status = 'active' AND cr.status = 'approved'
          AND (c.starts_at IS NULL OR c.starts_at <= ?)
          AND (c.ends_at IS NULL OR c.ends_at >= ?)
          AND (c.locale = '' OR c.locale = ?)`;
  // 设备端未知（deviceFilter 为 undefined）时不过滤设备；明确传
  // desktop / mobile / all 时只投 device='all' 或匹配的活动。
  const deviceWhere = deviceFilter ? `AND (c.device = 'all' OR c.device = ?)` : "";
  const orderBy = `ORDER BY (CASE WHEN cr.locale = ? THEN 0 ELSE 1 END), c.priority DESC, c.weight DESC
        LIMIT 10`;
  const bindArgs: unknown[] = [slotCode, now, now, locale];
  if (deviceFilter) bindArgs.push(deviceFilter);
  bindArgs.push(locale);
  let rows: CampaignCandidate[];
  try {
    ({ results: rows } = await db
      .prepare(
        `SELECT c.id AS campaign_id, c.name AS campaign_name, c.priority, c.weight,
              c.max_impressions, c.max_clicks, c.freq_cap_per_day,
              cr.id AS creative_id, COALESCE(a.name, cr.advertiser) AS advertiser, cr.title, cr.body, cr.image_url, cr.target_url,
              cr.locale AS creative_locale
         FROM ad_campaigns c
         JOIN ad_creatives cr ON cr.id = c.creative_id
         JOIN ad_slots s ON s.id = c.slot_id
         LEFT JOIN advertisers a ON a.id = cr.advertiser_id
        WHERE ${baseWhere}
          ${deviceWhere}
          AND (a.id IS NULL OR a.status = 'active')
        ${orderBy}`,
      )
      .bind(...bindArgs)
      .all<CampaignCandidate>());
  } catch {
    // 旧库（未应用 migration-031）：无 advertisers 表，回退旧查询。
    ({ results: rows } = await db
      .prepare(
        `SELECT c.id AS campaign_id, c.name AS campaign_name, c.priority, c.weight,
              c.max_impressions, c.max_clicks, c.freq_cap_per_day,
              cr.id AS creative_id, cr.advertiser, cr.title, cr.body, cr.image_url, cr.target_url,
              cr.locale AS creative_locale
         FROM ad_campaigns c
         JOIN ad_creatives cr ON cr.id = c.creative_id
         JOIN ad_slots s ON s.id = c.slot_id
        WHERE ${baseWhere}
        ${deviceWhere}
        ${orderBy}`,
      )
      .bind(...bindArgs)
      .all<CampaignCandidate>());
  }
  for (const row of rows) {
    // AD-B 跨插槽去重：本创意已在先渲染的插槽出现，跳过、取次优。
    if (excluded.has(row.creative_id)) continue;
    if (row.max_impressions !== null) {
      const counted = await db
        .prepare("SELECT COUNT(*) AS n FROM ad_events WHERE campaign_id = ? AND event_type = 'impression'")
        .bind(row.campaign_id)
        .first<{ n: number }>();
      if ((counted?.n ?? 0) >= row.max_impressions) continue;
    }
    if (row.max_clicks !== null) {
      const counted = await db
        .prepare("SELECT COUNT(*) AS n FROM ad_events WHERE campaign_id = ? AND event_type = 'click'")
        .bind(row.campaign_id)
        .first<{ n: number }>();
      if ((counted?.n ?? 0) >= row.max_clicks) continue;
    }
    // AD-B 每日频次上限：只计当日（UTC 日期）的曝光事件；null = 未设置、
    // 默认不限频（全库现为 NULL，回填值由用户/运营定，不编数）。
    if (row.freq_cap_per_day !== null) {
      const counted = await db
        .prepare(
          "SELECT COUNT(*) AS n FROM ad_events WHERE campaign_id = ? AND event_type = 'impression' AND substr(created_at, 1, 10) = ?",
        )
        .bind(row.campaign_id, utcDay())
        .first<{ n: number }>();
      if ((counted?.n ?? 0) >= row.freq_cap_per_day) continue;
    }
    return {
      campaignId: row.campaign_id,
      campaignName: row.campaign_name,
      creativeId: row.creative_id,
      title: row.title,
      body: row.body ?? "",
      imageUrl: row.image_url ?? "",
      targetUrl: row.target_url,
      advertiser: row.advertiser ?? "",
      slotCode,
      locale: row.creative_locale ?? "",
      device: deviceFilter ?? "all",
      priority: row.priority,
      weight: row.weight,
      freqCapPerDay: row.freq_cap_per_day,
      source: "d1",
    };
  }
  return null;
}

/** 按创意 id 找其当前有效的活动（供只传 adId 的旧调用兼容）。 */
export async function findCampaignByCreative(
  db: D1Like,
  creativeId: string,
): Promise<{ campaignId: string; targetUrl: string; slotCode: string } | null> {
  const row = await db
    .prepare(
      `SELECT c.id AS campaign_id, cr.target_url AS target_url, s.code AS slot_code
         FROM ad_campaigns c
         JOIN ad_creatives cr ON cr.id = c.creative_id
         JOIN ad_slots s ON s.id = c.slot_id
        WHERE cr.id = ? AND c.status = 'active' AND cr.status = 'approved'
        ORDER BY c.priority DESC LIMIT 1`,
    )
    .bind(creativeId)
    .first<{ campaign_id: string; target_url: string; slot_code: string }>();
  if (!row) return null;
  return { campaignId: row.campaign_id, targetUrl: row.target_url, slotCode: row.slot_code };
}

export interface AdEventInput {
  eventType: "impression" | "click";
  campaignId: string;
  slotCode: string;
  ip: string;
  userAgent: string;
  locale: string;
  device: string;
}

export interface AdEventResult {
  counted: boolean;
  /** true = 本次因去重键已存在而未重复计。 */
  deduped: boolean;
  recorded: "d1" | "memory";
  dedupeKey: string;
  campaignId: string;
}

const memoryDedupe = new Set<string>();

/**
 * 写 ad_events（D1）：dedupe_key 唯一，重复 INSERT OR IGNORE 不计两次。
 * 无 D1 时回落内存统计（recorded: "memory"），内存内同样按 dedupe_key 去重。
 */
export async function recordAdEvent(
  db: D1Like | null,
  input: AdEventInput,
): Promise<AdEventResult> {
  const ipHash = await sha256HexShort(input.ip || "unknown");
  const dedupeKey = adDedupeKey(input.eventType, input.campaignId, ipHash);
  if (!db) {
    if (memoryDedupe.has(dedupeKey)) {
      return { counted: false, deduped: true, recorded: "memory", dedupeKey, campaignId: input.campaignId };
    }
    memoryDedupe.add(dedupeKey);
    if (memoryDedupe.size > 10000) memoryDedupe.clear();
    if (input.eventType === "impression") recordImpression(input.slotCode, input.campaignId);
    else recordClick(input.slotCode, input.campaignId);
    return { counted: true, deduped: false, recorded: "memory", dedupeKey, campaignId: input.campaignId };
  }
  const res = await db
    .prepare(
      "INSERT OR IGNORE INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash, user_agent, locale, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      newId("adev"),
      input.eventType,
      input.campaignId,
      input.slotCode,
      dedupeKey,
      ipHash,
      (input.userAgent || "").slice(0, 300),
      input.locale || "",
      input.device || "",
    )
    .run();
  const counted = (res.meta?.changes ?? 1) > 0;
  return { counted, deduped: !counted, recorded: "d1", dedupeKey, campaignId: input.campaignId };
}

export interface AdReportRow {
  campaignId: string;
  slotCode: string;
  day: string;
  impressions: number;
  clicks: number;
  uniqueUsers: number;
  ctr: number | null;
}

export interface AdReport {
  rows: AdReportRow[];
  totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null };
  recordedFrom: "d1" | "memory";
}

/**
 * 广告报表聚合（D1）：按活动 / 广告位 / 日期汇总曝光、点击、独立用户
 *（COUNT DISTINCT ip_hash）、CTR（点击/曝光，无曝光为 null）。
 * from/to 为 YYYY-MM-DD（含当日）；slot / campaign 可选过滤。
 */
export async function getAdReport(
  db: D1Like | null,
  filters: { from?: string; to?: string; slot?: string; campaign?: string },
): Promise<AdReport> {
  if (!db) {
    const rows: AdReportRow[] = listAdStats().map((s) => ({
      campaignId: s.adId,
      slotCode: s.slot,
      day: utcDay(),
      impressions: s.impressions,
      clicks: s.clicks,
      uniqueUsers: 0,
      ctr: s.ctr,
    }));
    const impressions = rows.reduce((a, r) => a + r.impressions, 0);
    const clicks = rows.reduce((a, r) => a + r.clicks, 0);
    return {
      rows,
      totals: { impressions, clicks, uniqueUsers: 0, ctr: impressions > 0 ? clicks / impressions : null },
      recordedFrom: "memory",
    };
  }
  const conds: string[] = [];
  const args: unknown[] = [];
  // 注意：D1 的 datetime('now') 默认值是 "YYYY-MM-DD HH:MM:SS"（空格分隔），
  // 不能用 ISO 的 "T00:00:00.000Z" 做字符串比较（空格 < 'T'，会把当天事件全滤掉）。
  if (filters.from) {
    conds.push("created_at >= ?");
    args.push(`${filters.from} 00:00:00`);
  }
  if (filters.to) {
    conds.push("created_at < ?");
    const to = new Date(`${filters.to}T00:00:00.000Z`);
    to.setUTCDate(to.getUTCDate() + 1);
    args.push(`${to.toISOString().slice(0, 10)} 00:00:00`);
  }
  if (filters.slot) {
    conds.push("slot_code = ?");
    args.push(filters.slot);
  }
  if (filters.campaign) {
    conds.push("campaign_id = ?");
    args.push(filters.campaign);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT campaign_id, slot_code, substr(created_at, 1, 10) AS day,
              SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions,
              SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) AS clicks,
              COUNT(DISTINCT ip_hash) AS unique_users
         FROM ad_events ${where}
        GROUP BY campaign_id, slot_code, day
        ORDER BY day DESC, campaign_id ASC`,
    )
    .bind(...args)
    .all<{
      campaign_id: string;
      slot_code: string;
      day: string;
      impressions: number;
      clicks: number;
      unique_users: number;
    }>();
  const rows: AdReportRow[] = results.map((r) => ({
    campaignId: r.campaign_id,
    slotCode: r.slot_code,
    day: r.day,
    impressions: r.impressions,
    clicks: r.clicks,
    uniqueUsers: r.unique_users,
    ctr: r.impressions > 0 ? r.clicks / r.impressions : null,
  }));
  const totalsRow = await db
    .prepare(
      `SELECT SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions,
              SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) AS clicks,
              COUNT(DISTINCT ip_hash) AS unique_users
         FROM ad_events ${where}`,
    )
    .bind(...args)
    .first<{ impressions: number; clicks: number; unique_users: number }>();
  const impressions = totalsRow?.impressions ?? 0;
  const clicks = totalsRow?.clicks ?? 0;
  return {
    rows,
    totals: {
      impressions,
      clicks,
      uniqueUsers: totalsRow?.unique_users ?? 0,
      ctr: impressions > 0 ? clicks / impressions : null,
    },
    recordedFrom: "d1",
  };
}

export function adReportToCsv(report: AdReport): string {
  const esc = (v: string | number | null): string => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    "campaign_id,slot_code,day,impressions,clicks,unique_users,ctr",
    ...report.rows.map((r) =>
      [
        esc(r.campaignId),
        esc(r.slotCode),
        esc(r.day),
        r.impressions,
        r.clicks,
        r.uniqueUsers,
        r.ctr === null ? "" : r.ctr.toFixed(4),
      ].join(","),
    ),
    [
      "TOTAL",
      "",
      "",
      report.totals.impressions,
      report.totals.clicks,
      report.totals.uniqueUsers,
      report.totals.ctr === null ? "" : report.totals.ctr.toFixed(4),
    ].join(","),
  ];
  return `${lines.join("\n")}\n`;
}

export function getDbOrNull(): D1Like | null {
  return getDb();
}
