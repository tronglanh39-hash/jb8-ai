/**
 * lib/traffic.ts — JB8.ai 轻量流量统计（数据层，2026-11-28 流量统计模块 A 组）
 *
 * 数据表：traffic_events（见 database/migration-039-traffic-analytics-20261128.sql）。
 * 口径：PV = 去重事件数；UV = COUNT DISTINCT visitor_hash；
 * sessions = COUNT DISTINCT session_id。
 *
 * 隐私：不存原始 IP / UA。visitor_hash = SHA-256(ip + '|' + user_agent
 * + '|' + event_date)（按日加盐，跨日不可追踪；见 app/api/track/pageview）。
 * session_id 为浏览器端 sessionStorage 随机值，关闭标签页即丢。
 *
 * 去重与防刷（与 recordAdEvent 同一模式，见 lib/ads.ts）：
 * - dedupe_key = session_id + '|' + event_date + '|' + path，
 *   同一会话同一页一天只计一次 PV（INSERT OR IGNORE + UNIQUE 约束）。
 * - 同一 session 当日事件数上限 500，超了返回 counted:false（limited:true）。
 * - 机器人 UA（bot / crawler / spider / headless 等）不入库，由调用方
 *   isBotUserAgent() 先行过滤。
 * - 无 D1 时回落内存去重（Set + 会话计数，上限 10000，超了清空重记，
 *   与 recordAdEvent 的 memoryDedupe 同一做法），绝不伪造数字。
 * - 表不存在时聚合返回空结果不抛错（旧库兼容；dashboard 同款降级）。
 */
import { sha256HexShort } from "./ads";
import { newId, type D1Like } from "./d1";
import { LOCALES } from "./i18n";

export { sha256HexShort };

export const TRAFFIC_LOCALES: readonly string[] = LOCALES;

/** 同一 session 当日最多计入的事件数（防刷上限）。 */
export const TRAFFIC_SESSION_DAILY_LIMIT = 500;

/** 内存回落去重集上限（与 lib/ads.ts memoryDedupe 一致）。 */
const MEMORY_DEDUPE_LIMIT = 10000;

export function utcDay(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

const BOT_SUBSTRINGS = [
  "bot",
  "crawler",
  "spider",
  "headless",
  "slurp",
  "baiduspider",
  "googlebot",
  "bingbot",
  "yandexbot",
  "duckduckbot",
  "facebookexternalhit",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "monitor",
  "uptime",
  "pingdom",
  "lighthouse",
  "pagespeed",
  "phantomjs",
  "selenium",
  "puppeteer",
  "scrapy",
  "curl",
  "wget",
  "python-requests",
  "httpx",
  "go-http-client",
  "ahrefs",
  "semrush",
  "mj12bot",
];

/** 机器人 UA 过滤：命中任一子串即视为机器人（空 UA 不算机器人）。 */
export function isBotUserAgent(userAgent: string): boolean {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return false;
  return BOT_SUBSTRINGS.some((s) => ua.includes(s));
}

export type TrafficDevice = "desktop" | "mobile" | "tablet";
export type TrafficBrowser = "chrome" | "safari" | "firefox" | "edge" | "other";

/** 轻量 UA 解析（服务端用；lib/ads.ts 没有可复用的 UA 解析，故在此新建）。 */
export function parseUserAgent(userAgent: string): { device: TrafficDevice; browser: TrafficBrowser } {
  const ua = (userAgent || "").toLowerCase();
  let device: TrafficDevice = "desktop";
  if (/ipad|tablet|playbook|silk/.test(ua) && !/mobile/.test(ua)) device = "tablet";
  else if (/mobile|iphone|ipod|android|windows phone/.test(ua)) {
    device = /ipad|tablet/.test(ua) ? "tablet" : "mobile";
    if (/android/.test(ua) && !/mobile/.test(ua)) device = "tablet";
  }
  let browser: TrafficBrowser = "other";
  if (/edg(e|a|ios)?\//.test(ua) || /edge\//.test(ua)) browser = "edge";
  else if (/firefox\//.test(ua)) browser = "firefox";
  else if (/chrome\//.test(ua) || /crios\//.test(ua)) browser = "chrome";
  else if (/safari\//.test(ua)) browser = "safari";
  return { device, browser };
}

/**
 * 归一化上报 path：必须以 / 开头（否则返回 null）；去掉 query 中的
 * utm_* 营销参数（保留其余参数）；去掉 # 片段；截断到 500 字符。
 * 非本站路径也接受，只记归一化后的 path 本身。
 */
export function normalizePath(raw: string): string | null {
  if (typeof raw !== "string") return null;
  let p = raw.trim();
  if (!p.startsWith("/")) return null;
  const hash = p.indexOf("#");
  if (hash >= 0) p = p.slice(0, hash);
  const q = p.indexOf("?");
  const pathname = q >= 0 ? p.slice(0, q) : p;
  let search = q >= 0 ? p.slice(q + 1) : "";
  if (search) {
    const params = new URLSearchParams(search);
    for (const key of [...params.keys()]) {
      if (key.toLowerCase().startsWith("utm_")) params.delete(key);
    }
    search = params.toString();
  }
  p = search ? `${pathname}?${search}` : pathname;
  if (p.length > 500) p = p.slice(0, 500);
  return p === "" ? "/" : p;
}

/** 从 path 第一段派生语言：9 语言之一返回本身，否则 ''。 */
export function localeFromPath(path: string): string {
  const first = path.split("/")[1] ?? "";
  return (LOCALES as readonly string[]).includes(first) ? first : "";
}

/** 去重键：session_id + '|' + event_date + '|' + path。 */
export function trafficDedupeKey(sessionId: string, eventDate: string, path: string): string {
  return `${sessionId}|${eventDate}|${path}`;
}

/**
 * 按日加盐的访客哈希：SHA-256(ip + '|' + user_agent + '|' + event_date)。
 * 复用 lib/ads.ts 的 sha256HexShort（WebCrypto，不可用时回落 FNV，不抛错）。
 */
export async function trafficVisitorHash(ip: string, userAgent: string, eventDate: string): Promise<string> {
  return sha256HexShort(`${ip || "unknown"}|${userAgent || ""}|${eventDate}`);
}

export interface TrafficEventInput {
  path: string;
  locale: string;
  referrerHost: string;
  device: string;
  browser: string;
  country: string;
  sessionId: string;
  visitorHash: string;
  eventDate: string;
}

export interface TrafficEventResult {
  counted: boolean;
  /** true = 本次因去重键已存在而未重复计。 */
  deduped: boolean;
  /** true = 命中同一 session 当日 500 条防刷上限。 */
  limited?: boolean;
  recorded: "d1" | "memory";
  dedupeKey: string;
}

// ---------------------------------------------------------------------------
// 互动事件（P2-4，migration-046）：search / filter / reward_expand /
// outbound_click。写 traffic_events 同一张表，event_type 区分，
// event_detail 存清洗后的明细 JSON（≤500 字符）。
// ---------------------------------------------------------------------------

export const TRAFFIC_EVENT_TYPES = ["pageview", "search", "filter", "reward_expand", "outbound_click"] as const;
export type TrafficEventType = (typeof TRAFFIC_EVENT_TYPES)[number];
export type TrafficInteractionType = Exclude<TrafficEventType, "pageview">;

export const TRAFFIC_INTERACTION_TYPES: readonly TrafficInteractionType[] = [
  "search",
  "filter",
  "reward_expand",
  "outbound_click",
];

export function isTrafficInteractionType(v: unknown): v is TrafficInteractionType {
  return (
    v === "search" || v === "filter" || v === "reward_expand" || v === "outbound_click"
  );
}

export interface TrafficInteractionInput {
  path: string;
  locale: string;
  referrerHost: string;
  device: string;
  browser: string;
  country: string;
  sessionId: string;
  visitorHash: string;
  eventDate: string;
  eventType: TrafficInteractionType;
  /** 清洗后的明细 JSON（sanitizeInteractionDetail 的返回值）。 */
  eventDetail: string;
}

/** 搜索词上限（字符）；筛选参数值上限；奖励标识上限；明细 JSON 总上限。 */
export const TRAFFIC_SEARCH_QUERY_MAX = 100;
export const TRAFFIC_FILTER_VALUE_MAX = 80;
export const TRAFFIC_REWARD_LABEL_MAX = 80;
export const TRAFFIC_EVENT_DETAIL_MAX = 500;

/** 筛选事件只收白名单键（其余键一律丢弃，防 Token / 敏感参数入库）。 */
export const TRAFFIC_FILTER_KEYS = ["sort", "sub", "tag", "compare", "q", "chain", "field", "value"] as const;

function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.trim().replace(/\s+/g, " ").slice(0, max);
}

/** 域名清洗：小写、去端口与前后空白；非法返回 ""。只记 host，不记路径与参数。 */
export function cleanHostname(v: unknown): string {
  if (typeof v !== "string") return "";
  let h = v.trim().toLowerCase();
  // 误传完整 URL 时只取 host 部分。
  if (h.includes("://")) {
    try {
      h = new URL(h).host;
    } catch {
      return "";
    }
  }
  // 去端口（不处理 IPv6 字面量，本站外链均为域名）。
  const colon = h.indexOf(":");
  if (colon >= 0) h = h.slice(0, colon);
  if (h.length === 0 || h.length > 253) return "";
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(h) || !h.includes(".")) return "";
  return h;
}

/** 平台 slug 清洗：小写字母 / 数字 / 连字符，1–80 字符。 */
export function cleanPlatformSlug(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(s) ? s : "";
}

/**
 * 清洗互动事件明细并序列化为 JSON（≤500 字符），非法返回 null。
 * - search：{ q, results }，q 必填（截断 100 字符），results 为 ≥0 整数或 null；
 * - filter：{ params }，只收白名单键、值截断 80 字符，至少 1 个有效键；
 * - reward_expand：{ slug, reward }，slug 必填合法，reward 可空（截断 80 字符）；
 * - outbound_click：{ host }，host 必填合法（仅域名，不含路径与参数）。
 * 任何情形都不保存密码、Token、完整 Affiliate 链接参数。
 */
export function sanitizeInteractionDetail(
  type: TrafficInteractionType,
  detail: unknown,
): string | null {
  const d = (detail ?? {}) as Record<string, unknown>;
  let out: Record<string, unknown>;
  if (type === "search") {
    const q = cleanText(d.q, TRAFFIC_SEARCH_QUERY_MAX);
    if (!q) return null;
    const r = d.results;
    out = {
      q,
      results: typeof r === "number" && Number.isInteger(r) && r >= 0 ? r : null,
    };
  } else if (type === "filter") {
    const params: Record<string, string> = {};
    const raw = (d.params ?? {}) as Record<string, unknown>;
    for (const k of TRAFFIC_FILTER_KEYS) {
      const v = cleanText(raw[k], TRAFFIC_FILTER_VALUE_MAX);
      if (v) params[k] = v;
    }
    if (Object.keys(params).length === 0) return null;
    out = { params };
  } else if (type === "reward_expand") {
    const slug = cleanPlatformSlug(d.slug);
    if (!slug) return null;
    out = { slug, reward: cleanText(d.reward, TRAFFIC_REWARD_LABEL_MAX) };
  } else {
    const host = cleanHostname(d.host);
    if (!host) return null;
    out = { host };
  }
  const json = JSON.stringify(out);
  return json.length > TRAFFIC_EVENT_DETAIL_MAX ? null : json;
}

/** 去重专用短哈希（FNV-1a，非密码学用途，只用于 dedupe_key 去重）。 */
export function dedupeHashShort(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** 互动事件去重键：session|date|event_type|detail 哈希（同一会话同一明细一天只计一次）。 */
export function interactionDedupeKey(
  sessionId: string,
  eventDate: string,
  eventType: TrafficInteractionType,
  eventDetail: string,
): string {
  return `${sessionId}|${eventDate}|${eventType}|${dedupeHashShort(eventDetail)}`;
}

/**
 * 写互动事件（D1）：与 recordTrafficEvent 同一防刷口径（同一 session 当日
 * 全部事件上限 500；dedupe_key 唯一，重复 INSERT OR IGNORE 不计两次）。
 * 无 D1 时回落内存去重（recorded: "memory"）。
 * 迁移 046 未应用时 INSERT 报缺列错误（isMissingColumnError 可识别），
 * 由调用方转 503 提示先应用迁移，不静默丢弃。
 */
export async function recordTrafficInteractionEvent(
  db: D1Like | null,
  input: TrafficInteractionInput,
): Promise<TrafficEventResult> {
  const dedupeKey = interactionDedupeKey(
    input.sessionId,
    input.eventDate,
    input.eventType,
    input.eventDetail,
  );
  if (!db) {
    if (memoryDedupe.has(dedupeKey)) {
      return { counted: false, deduped: true, recorded: "memory", dedupeKey };
    }
    const sKey = memorySessionKey(input.sessionId, input.eventDate);
    const n = memorySessionCounts.get(sKey) ?? 0;
    if (n >= TRAFFIC_SESSION_DAILY_LIMIT) {
      return { counted: false, deduped: false, limited: true, recorded: "memory", dedupeKey };
    }
    memoryDedupe.add(dedupeKey);
    memorySessionCounts.set(sKey, n + 1);
    if (memoryDedupe.size > MEMORY_DEDUPE_LIMIT) {
      memoryDedupe.clear();
      memorySessionCounts.clear();
    }
    return { counted: true, deduped: false, recorded: "memory", dedupeKey };
  }
  const countedRow = await db
    .prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE session_id = ? AND event_date = ?")
    .bind(input.sessionId, input.eventDate)
    .first<{ n: number }>();
  if ((countedRow?.n ?? 0) >= TRAFFIC_SESSION_DAILY_LIMIT) {
    return { counted: false, deduped: false, limited: true, recorded: "d1", dedupeKey };
  }
  const res = await db
    .prepare(
      "INSERT OR IGNORE INTO traffic_events (id, event_date, path, locale, referrer_host, device, browser, country, session_id, visitor_hash, dedupe_key, event_type, event_detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      newId("tev"),
      input.eventDate,
      input.path,
      input.locale || "",
      input.referrerHost || "",
      input.device || "",
      input.browser || "",
      input.country || "",
      input.sessionId,
      input.visitorHash || "",
      dedupeKey,
      input.eventType,
      input.eventDetail,
    )
    .run();
  const counted = (res.meta?.changes ?? 1) > 0;
  return { counted, deduped: !counted, recorded: "d1", dedupeKey };
}

/** 互动事件明细的可读摘要（后台列表展示用；解析失败时回落原文截断）。 */
export function summarizeInteractionDetail(type: string, detailJson: string): string {
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(detailJson) as Record<string, unknown>;
  } catch {
    return detailJson.slice(0, 80);
  }
  if (type === "search") {
    const q = typeof d.q === "string" ? d.q : "";
    const r = d.results;
    return typeof r === "number" ? `${q} · ${r} 个结果` : `${q} · 结果数未知`;
  }
  if (type === "filter") {
    const p = (d.params ?? {}) as Record<string, unknown>;
    const parts = Object.entries(p).map(([k, v]) => `${k}=${String(v)}`);
    return parts.length > 0 ? parts.join("，") : "—";
  }
  if (type === "reward_expand") {
    const slug = typeof d.slug === "string" ? d.slug : "";
    const reward = typeof d.reward === "string" && d.reward ? ` · ${d.reward}` : "";
    return `${slug}${reward}`;
  }
  if (type === "outbound_click") {
    return typeof d.host === "string" ? d.host : "—";
  }
  return detailJson.slice(0, 80);
}

const memoryDedupe = new Set<string>();
const memorySessionCounts = new Map<string, number>();

function memorySessionKey(sessionId: string, eventDate: string): string {
  return `${sessionId}|${eventDate}`;
}

/**
 * 写 traffic_events（D1）：dedupe_key 唯一，重复 INSERT OR IGNORE 不计两次。
 * 无 D1 时回落内存去重（recorded: "memory"），内存内同样按 dedupe_key
 * 去重、同样受 500/日防刷上限约束。
 */
export async function recordTrafficEvent(
  db: D1Like | null,
  input: TrafficEventInput,
): Promise<TrafficEventResult> {
  const dedupeKey = trafficDedupeKey(input.sessionId, input.eventDate, input.path);
  if (!db) {
    if (memoryDedupe.has(dedupeKey)) {
      return { counted: false, deduped: true, recorded: "memory", dedupeKey };
    }
    const sKey = memorySessionKey(input.sessionId, input.eventDate);
    const n = memorySessionCounts.get(sKey) ?? 0;
    if (n >= TRAFFIC_SESSION_DAILY_LIMIT) {
      return { counted: false, deduped: false, limited: true, recorded: "memory", dedupeKey };
    }
    memoryDedupe.add(dedupeKey);
    memorySessionCounts.set(sKey, n + 1);
    if (memoryDedupe.size > MEMORY_DEDUPE_LIMIT) {
      memoryDedupe.clear();
      memorySessionCounts.clear();
    }
    return { counted: true, deduped: false, recorded: "memory", dedupeKey };
  }
  const countedRow = await db
    .prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE session_id = ? AND event_date = ?")
    .bind(input.sessionId, input.eventDate)
    .first<{ n: number }>();
  if ((countedRow?.n ?? 0) >= TRAFFIC_SESSION_DAILY_LIMIT) {
    return { counted: false, deduped: false, limited: true, recorded: "d1", dedupeKey };
  }
  const res = await db
    .prepare(
      "INSERT OR IGNORE INTO traffic_events (id, event_date, path, locale, referrer_host, device, browser, country, session_id, visitor_hash, dedupe_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      newId("tev"),
      input.eventDate,
      input.path,
      input.locale || "",
      input.referrerHost || "",
      input.device || "",
      input.browser || "",
      input.country || "",
      input.sessionId,
      input.visitorHash || "",
      dedupeKey,
    )
    .run();
  const counted = (res.meta?.changes ?? 1) > 0;
  return { counted, deduped: !counted, recorded: "d1", dedupeKey };
}

// ---------------------------------------------------------------------------
// 聚合
// ---------------------------------------------------------------------------

export interface TrafficDailyRow {
  date: string;
  pv: number;
  uv: number;
  sessions: number;
}

export interface TrafficTopRow {
  path: string;
  pv: number;
  uv: number;
}

export interface TrafficDistRow {
  value: string;
  pv: number;
  uv: number;
}

export interface TrafficSummary {
  pv: number;
  uv: number;
  sessions: number;
}

/** 互动事件按类型计数（P2-4；只含 search / filter / reward_expand / outbound_click，不含 pageview）。 */
export interface TrafficEventCount {
  type: TrafficInteractionType;
  count: number;
}

/** 最近互动事件明细行（P2-4；后台 /admin/traffic 列表展示用）。 */
export interface TrafficRecentEvent {
  id: string;
  type: TrafficInteractionType;
  path: string;
  detail: string;
  summary: string;
  createdAt: string;
}

export interface TrafficStats {
  summary: TrafficSummary;
  today: TrafficSummary;
  daily: TrafficDailyRow[];
  topPages: TrafficTopRow[];
  referrers: TrafficDistRow[];
  devices: TrafficDistRow[];
  browsers: TrafficDistRow[];
  countries: TrafficDistRow[];
  locales: TrafficDistRow[];
  /** 互动事件按类型计数（旧库缺列时为空数组）。 */
  events: TrafficEventCount[];
  /** 最近 20 条互动事件（旧库缺列时为空数组）。 */
  recentEvents: TrafficRecentEvent[];
  from: string;
  to: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 列出 from..to（含两端）的全部 UTC 日期，上限 366 天。 */
export function dayList(from: string, to: string): string[] {
  const days: string[] = [];
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return days;
  for (let d = new Date(start); d <= end && days.length < 366; d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export function emptyTrafficStats(from: string, to: string): TrafficStats {
  const days = dayList(from, to);
  const zero: TrafficSummary = { pv: 0, uv: 0, sessions: 0 };
  return {
    summary: { ...zero },
    today: { ...zero },
    daily: days.map((date) => ({ date, ...zero })),
    topPages: [],
    referrers: [],
    devices: [],
    browsers: [],
    countries: [],
    locales: [],
    events: [],
    recentEvents: [],
    from,
    to,
  };
}

/**
 * 解析后台报表日期范围：?range=7d|30d|90d 或 ?from=&to=（YYYY-MM-DD，
 * 默认 30d，to 默认为今天）。非法值回落默认；范围超过 366 天时截断。
 */
export function parseTrafficRange(sp: URLSearchParams): { from: string; to: string } {
  const today = utcDay();
  const fromParam = sp.get("from") ?? "";
  const toParam = sp.get("to") ?? "";
  if (isValidDateString(fromParam) && isValidDateString(toParam) && fromParam <= toParam) {
    // D 组 2026-11-28：原来这里先调 dayList() 生成整段日期再数长度，
    // 而 getTrafficStats() 里又会再生成一次（重复计算）。改用日期算术
    // 直接算天数，超过 366 天时 from 截断为 to 前 365 天，行为与原来一致。
    const fromDate = new Date(`${fromParam}T00:00:00.000Z`);
    const toDate = new Date(`${toParam}T00:00:00.000Z`);
    const dayCount = Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
    if (dayCount > 366) {
      const cut = new Date(toDate);
      cut.setUTCDate(cut.getUTCDate() - 365);
      return { from: cut.toISOString().slice(0, 10), to: toParam };
    }
    return { from: fromParam, to: toParam };
  }
  const range = sp.get("range");
  const n = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const to = new Date(`${today}T00:00:00.000Z`);
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - (n - 1));
  return { from: from.toISOString().slice(0, 10), to: today };
}

/**
 * 流量聚合（D1）：按日序列（缺失的天补 0）、汇总、Top 页面、来源榜、
 * 设备 / 浏览器 / 国家 / 语言分布。无 D1 或表不存在时返回空结果不抛错。
 */
export async function getTrafficStats(
  db: D1Like | null,
  range: { from: string; to: string },
): Promise<TrafficStats> {
  const { from, to } = range;
  if (!db || !isValidDateString(from) || !isValidDateString(to) || from > to) {
    return emptyTrafficStats(isValidDateString(from) ? from : utcDay(), isValidDateString(to) ? to : utcDay());
  }
  try {
    const days = dayList(from, to);
    // 迁移 046 是否已应用：有 event_type 列时，PV/UV/分布等既有聚合只计
    // pageview 行（互动事件不计入 PV）；旧库无此列时沿用旧口径（全表即 PV）。
    let hasEventType = false;
    try {
      const col = await db
        .prepare("SELECT COUNT(*) AS n FROM pragma_table_info('traffic_events') WHERE name = 'event_type'")
        .first<{ n: number }>();
      hasEventType = (col?.n ?? 0) > 0;
    } catch {
      hasEventType = false;
    }
    const whereBase = "event_date >= ? AND event_date <= ?";
    const where = hasEventType ? `${whereBase} AND event_type = 'pageview'` : whereBase;
    const args: unknown[] = [from, to];
    const { results: dailyRows } = await db
      .prepare(
        `SELECT event_date AS date, COUNT(*) AS pv,
                COUNT(DISTINCT visitor_hash) AS uv,
                COUNT(DISTINCT session_id) AS sessions
           FROM traffic_events WHERE ${where}
          GROUP BY event_date ORDER BY event_date ASC`,
      )
      .bind(...args)
      .all<TrafficDailyRow>();
    const byDay = new Map(dailyRows.map((r) => [String(r.date), r]));
    const daily: TrafficDailyRow[] = days.map((date) => {
      const r = byDay.get(date);
      return { date, pv: r?.pv ?? 0, uv: r?.uv ?? 0, sessions: r?.sessions ?? 0 };
    });
    const summary: TrafficSummary = {
      pv: daily.reduce((a, r) => a + r.pv, 0),
      uv: 0,
      sessions: 0,
    };
    // 汇总 UV / 会话数须按整个区间去重，不能把按日 UV 直接相加。
    const totals = await db
      .prepare(
        `SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv,
                COUNT(DISTINCT session_id) AS sessions
           FROM traffic_events WHERE ${where}`,
      )
      .bind(...args)
      .first<{ pv: number; uv: number; sessions: number }>();
    summary.pv = totals?.pv ?? summary.pv;
    summary.uv = totals?.uv ?? 0;
    summary.sessions = totals?.sessions ?? 0;
    const today = utcDay();
    const todayRow = today >= from && today <= to ? byDay.get(today) : undefined;
    const dist = async (col: string, limit: number): Promise<TrafficDistRow[]> => {
      const { results } = await db
        .prepare(
          `SELECT ${col} AS value, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
             FROM traffic_events WHERE ${where}
            GROUP BY ${col} ORDER BY pv DESC, value ASC LIMIT ?`,
        )
        .bind(...args, limit)
        .all<TrafficDistRow>();
      return results;
    };
    const { results: topPages } = await db
      .prepare(
        `SELECT path, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
           FROM traffic_events WHERE ${where}
          GROUP BY path ORDER BY pv DESC, path ASC LIMIT 20`,
      )
      .bind(...args)
      .all<TrafficTopRow>();
    const [referrers, devices, browsers, countries, locales] = await Promise.all([
      dist("referrer_host", 20),
      dist("device", 10),
      dist("browser", 10),
      dist("country", 50),
      dist("locale", 20),
    ]);
    // 互动事件（P2-4）：按类型计数 + 最近 20 条明细。迁移 046 未应用的旧库
    // 缺 event_type / event_detail 列，直接跳过（events / recentEvents
    // 为空数组），不让整个报表崩掉；新库正常返回。
    let events: TrafficEventCount[] = [];
    let recentEvents: TrafficRecentEvent[] = [];
    if (hasEventType) {
      try {
        const { results: eventRows } = await db
          .prepare(
            `SELECT event_type AS type, COUNT(*) AS count
               FROM traffic_events WHERE ${whereBase} AND event_type <> 'pageview'
              GROUP BY event_type ORDER BY count DESC, event_type ASC`,
          )
          .bind(...args)
          .all<{ type: string; count: number }>();
        const order: TrafficInteractionType[] = ["search", "filter", "reward_expand", "outbound_click"];
        events = eventRows
          .filter((r) => isTrafficInteractionType(r.type))
          .map((r) => ({ type: r.type as TrafficInteractionType, count: r.count }))
          .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
        const { results: recentRows } = await db
          .prepare(
            `SELECT id, event_type AS type, path, event_detail AS detail, created_at AS createdAt
               FROM traffic_events WHERE ${whereBase} AND event_type <> 'pageview'
              ORDER BY created_at DESC, id DESC LIMIT 20`,
          )
          .bind(...args)
          .all<{ id: string; type: string; path: string; detail: string; createdAt: string }>();
        recentEvents = recentRows
          .filter((r) => isTrafficInteractionType(r.type))
          .map((r) => ({
            id: String(r.id),
            type: r.type as TrafficInteractionType,
            path: String(r.path),
            detail: String(r.detail ?? ""),
            summary: summarizeInteractionDetail(r.type, String(r.detail ?? "")),
            createdAt: String(r.createdAt),
          }));
      } catch {
        events = [];
        recentEvents = [];
      }
    }
    return {
      summary,
      today: todayRow ? { pv: todayRow.pv, uv: todayRow.uv, sessions: todayRow.sessions } : { pv: 0, uv: 0, sessions: 0 },
      daily,
      topPages,
      referrers,
      devices,
      browsers,
      countries,
      locales,
      events,
      recentEvents,
      from,
      to,
    };
  } catch {
    // 旧库（表不存在）或查询失败：降级为空结果，不让报表/总览崩掉。
    return emptyTrafficStats(from, to);
  }
}

/** CSV 导出文件名 / 链接（C 组报表页复用）。 */
export function buildTrafficExportUrl(from: string, to: string): string {
  return `/api/admin/traffic/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}

function csvEsc(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * 导出 CSV（三段）：第一段按日汇总（date,pv,uv,sessions），第二段 Top 页面
 * （path,pv,uv），第三段互动事件按类型计数（event_type,count，P2-4；
 * 旧库无数据时只有表头）。BOM 由调用方（export 路由）在头部加上。
 */
export function trafficStatsToCsv(stats: TrafficStats): string {
  const lines: string[] = [
    "date,pv,uv,sessions",
    ...stats.daily.map((r) => [csvEsc(r.date), r.pv, r.uv, r.sessions].join(",")),
    "",
    "path,pv,uv",
    ...stats.topPages.map((r) => [csvEsc(r.path), r.pv, r.uv].join(",")),
    "",
    "event_type,count",
    ...(stats.events ?? []).map((r) => [csvEsc(r.type), r.count].join(",")),
  ];
  return `${lines.join("\n")}\n`;
}
