/**
 * lib/traffic-beacon.ts — 前台流量上报的纯逻辑（B 组，与组件分离以便单测）
 *
 * 设计：本模块不直接碰 window / navigator / sessionStorage，所有浏览器
 * 全局量都由调用方（components/TrafficBeacon.tsx）或测试以参数注入，
 * 因此可在 node 环境下用 vitest 完整覆盖：DNT 跳过、同一 path 会话内
 * 只发一次、后台路由不发、sendBeacon 失败回落 fetch、300ms 节流。
 *
 * 隐私：不写 Cookie、不做指纹、不引第三方脚本；sessionId 只存
 * sessionStorage，关闭标签页即丢；DNT=1 时不上报。
 */

export const TRAFFIC_SESSION_KEY = "jb8_traffic_session";

/** 同一 tab 内两次上报的最短间隔（路由快速切换防抖）。 */
export const TRAFFIC_REPORT_MIN_INTERVAL_MS = 300;

/** 去掉 search 中的 utm_* 营销参数；入参可带或不带前导 '?'。 */
export function stripMarketingParams(search: string): string {
  const raw = (search || "").replace(/^\?/, "");
  if (!raw) return "";
  const params = new URLSearchParams(raw);
  for (const key of [...params.keys()]) {
    if (key.toLowerCase().startsWith("utm_")) params.delete(key);
  }
  const out = params.toString();
  return out ? `?${out}` : "";
}

/** 上报 path = pathname + 去营销参数后的 search。 */
export function buildPageviewPath(pathname: string, search: string): string {
  return `${pathname || "/"}${stripMarketingParams(search)}`;
}

/** 后台路由不计入统计（只统计前台页面）。 */
export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function fallbackSessionId(): string {
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 取会话 id：sessionStorage 已有则复用，否则生成并存入；
 * crypto.randomUUID 不可用时回落 Math.random + 时间戳。
 * storage 读写抛错时返回内存 id（不上报失败、不阻塞页面）。
 */
export function getOrCreateSessionId(
  storage: SessionStorageLike,
  randomUUID?: () => string,
): string {
  try {
    const existing = storage.getItem(TRAFFIC_SESSION_KEY);
    if (existing) return existing;
    let id = "";
    try {
      id = randomUUID ? randomUUID() : crypto.randomUUID();
    } catch {
      id = fallbackSessionId();
    }
    if (!id) id = fallbackSessionId();
    try {
      storage.setItem(TRAFFIC_SESSION_KEY, id);
    } catch {
      // 存不进 sessionStorage 也继续用本次 id，不阻塞。
    }
    return id;
  } catch {
    return fallbackSessionId();
  }
}

export type PageviewReportReason = "sent" | "dnt" | "admin" | "duplicate" | "throttled" | "failed";
export interface PageviewReportResult {
  sent: boolean;
  reason: PageviewReportReason;
}

export interface PageviewReporterDeps {
  /** navigator.sendBeacon（未提供或返回 false 时回落 fetch）。 */
  sendBeacon?: (url: string, body: string) => boolean;
  /** fetch（须支持 keepalive；未提供时只试 sendBeacon）。 */
  fetchFn?: (url: string, init: { method: string; headers: Record<string, string>; body: string; keepalive: boolean }) => Promise<unknown>;
  now?: () => number;
}

/**
 * 上报器（同一 tab 会话内复用一个实例）：
 * - DNT / 后台路由 / 同一 path 已发过 → 跳过；
 * - 距上次上报 < 300ms → 跳过后一次；
 * - 否则 sendBeacon 优先，失败回落 fetch({ keepalive: true })；
 * - 所有失败静默（返回 { sent:false, reason:"failed" }，不抛错）。
 */
export function createPageviewReporter(deps: PageviewReporterDeps = {}) {
  const sentPaths = new Set<string>();
  let lastSentAt = 0;
  const now = deps.now ?? (() => Date.now());

  function report(opts: { path: string; referrerHost: string; sessionId: string; dnt: boolean }): PageviewReportResult {
    if (opts.dnt) return { sent: false, reason: "dnt" };
    const pathname = opts.path.split("?")[0] ?? opts.path;
    if (isAdminPath(pathname)) return { sent: false, reason: "admin" };
    if (sentPaths.has(opts.path)) return { sent: false, reason: "duplicate" };
    const t = now();
    if (t - lastSentAt < TRAFFIC_REPORT_MIN_INTERVAL_MS) return { sent: false, reason: "throttled" };
    const body = JSON.stringify({ path: opts.path, referrer: opts.referrerHost, sessionId: opts.sessionId });
    let ok = false;
    try {
      if (deps.sendBeacon) ok = deps.sendBeacon("/api/track/pageview", body);
    } catch {
      ok = false;
    }
    if (!ok && deps.fetchFn) {
      try {
        // fire-and-forget：同步抛错视为失败；异步 rejection 静默吞掉
        //（上报绝不能以未处理 rejection 惊动页面），发送已发起即算成功。
        const p = deps.fetchFn("/api/track/pageview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }) as unknown;
        if (p && typeof (p as { catch?: unknown }).catch === "function") {
          (p as Promise<unknown>).catch(() => {});
        }
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) return { sent: false, reason: "failed" };
    sentPaths.add(opts.path);
    lastSentAt = t;
    return { sent: true, reason: "sent" };
  }

  return { report };
}

// ---------------------------------------------------------------------------
// 互动事件（P2-4）：search / filter / reward_expand / outbound_click。
// 本模块的函数保持纯逻辑（不直接碰 window / document），DOM 元素的
// 查找与监听由 components/TrafficBeacon.tsx 负责；服务端清洗与去重
// 在 lib/traffic.ts（sanitizeInteractionDetail / interactionDedupeKey）。
// ---------------------------------------------------------------------------

export type TrafficInteractionType = "search" | "filter" | "reward_expand" | "outbound_click";

/** 两次互动上报的最短间隔（与 pageview 同口径，防一次操作刷多条）。 */
export const TRAFFIC_INTERACTION_MIN_INTERVAL_MS = 300;

/** 同一事件签名（类型 + 明细）去重窗口：窗口内重复触发只发一次。 */
export const TRAFFIC_INTERACTION_DEDUPE_WINDOW_MS = 5000;

/** 搜索词 / 筛选值 / 奖励标识的前端截断上限（与服务端清洗一致）。 */
export const TRAFFIC_QUERY_MAX = 100;
export const TRAFFIC_FILTER_VALUE_MAX = 80;
export const TRAFFIC_REWARD_LABEL_MAX = 80;

export type InteractionReportReason =
  | "sent"
  | "dnt"
  | "admin"
  | "duplicate"
  | "throttled"
  | "invalid"
  | "failed";

export interface InteractionReportResult {
  sent: boolean;
  reason: InteractionReportReason;
}

export interface InteractionReporterDeps {
  sendBeacon?: (url: string, body: string) => boolean;
  fetchFn?: (url: string, init: { method: string; headers: Record<string, string>; body: string; keepalive: boolean }) => Promise<unknown>;
  now?: () => number;
}

/**
 * 互动上报器（同一 tab 会话内复用一个实例）：
 * - DNT / 后台路由 → 跳过；同一签名 5s 内重复 → 跳过；
 * - 距上次上报 < 300ms → 跳过后一次；
 * - 否则 sendBeacon 优先，失败回落 fetch({ keepalive: true })；
 * - 所有失败静默（返回 { sent:false, reason:"failed" }，不抛错）。
 */
export function createInteractionReporter(deps: InteractionReporterDeps = {}) {
  const recent = new Map<string, number>();
  let lastSentAt = 0;
  const now = deps.now ?? (() => Date.now());

  function report(opts: {
    type: TrafficInteractionType;
    path: string;
    sessionId: string;
    detail: Record<string, unknown>;
    dnt: boolean;
  }): InteractionReportResult {
    if (opts.dnt) return { sent: false, reason: "dnt" };
    const pathname = opts.path.split("?")[0] ?? opts.path;
    if (isAdminPath(pathname)) return { sent: false, reason: "admin" };
    if (!opts.type || !opts.path || !opts.sessionId) return { sent: false, reason: "invalid" };
    const signature = `${opts.type}:${JSON.stringify(opts.detail)}`;
    const t = now();
    const prev = recent.get(signature);
    if (prev !== undefined && t - prev < TRAFFIC_INTERACTION_DEDUPE_WINDOW_MS) {
      return { sent: false, reason: "duplicate" };
    }
    if (t - lastSentAt < TRAFFIC_INTERACTION_MIN_INTERVAL_MS) {
      return { sent: false, reason: "throttled" };
    }
    const body = JSON.stringify({
      type: opts.type,
      path: opts.path,
      sessionId: opts.sessionId,
      detail: opts.detail,
    });
    let ok = false;
    try {
      if (deps.sendBeacon) ok = deps.sendBeacon("/api/track/event", body);
    } catch {
      ok = false;
    }
    if (!ok && deps.fetchFn) {
      try {
        const p = deps.fetchFn("/api/track/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }) as unknown;
        if (p && typeof (p as { catch?: unknown }).catch === "function") {
          (p as Promise<unknown>).catch(() => {});
        }
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) return { sent: false, reason: "failed" };
    recent.set(signature, t);
    lastSentAt = t;
    return { sent: true, reason: "sent" };
  }

  return { report };
}

/** 截断并规整自由文本（去首尾空白、折叠空白、截断）。 */
export function cleanInteractionText(v: string, max: number): string {
  return v.trim().replace(/\s+/g, " ").slice(0, max);
}

/**
 * 外链 host 提取：仅 http(s)、且 host 与本站不同时返回小写 host（去端口），
 * 否则返回 null。只记 host，不记路径、查询参数与 hash（不记录完整
 * Affiliate 链接参数）。
 */
export function extractOutboundHost(href: string, currentHost: string): string | null {
  let url: URL;
  try {
    url = new URL(href, `https://${currentHost || "localhost"}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.host.toLowerCase();
  if (!host || host === currentHost.toLowerCase()) return null;
  // 去端口；只要域名本身。
  const bare = host.split(":")[0] ?? "";
  return bare.includes(".") ? bare : null;
}

/** 筛选参数白名单（与服务端 TRAFFIC_FILTER_KEYS 一致；q 单独出现不算筛选）。 */
const FILTER_LINK_KEYS = ["sort", "sub", "tag", "compare"] as const;

/**
 * 从同站链接 href 解析筛选参数：含 sort / sub / tag / compare 任一键时
 * 返回该键值对（值截断 80 字符），否则返回 null。q 链在搜索页、chain 链在
 * 搜索框 select 里，不由链接筛选口径覆盖。
 */
export function parseFilterParamsFromHref(href: string): Record<string, string> | null {
  let url: URL;
  try {
    url = new URL(href, "https://localhost");
  } catch {
    return null;
  }
  const out: Record<string, string> = {};
  for (const k of FILTER_LINK_KEYS) {
    const v = url.searchParams.get(k);
    if (v !== null && v.trim() !== "") out[k] = cleanInteractionText(v, TRAFFIC_FILTER_VALUE_MAX);
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * 从 path 或 href 提取平台 slug：/<locale>/platform/<slug>（slug 为小写
 * 字母 / 数字 / 连字符），不匹配返回 null。
 */
export function platformSlugFromPath(pathOrHref: string): string | null {
  let pathname = pathOrHref;
  try {
    pathname = new URL(pathOrHref, "https://localhost").pathname;
  } catch {
    // 相对路径直接用原值匹配。
  }
  const m = /\/platform\/([a-z0-9][a-z0-9-]{0,79})(?:[/?#]|$)/.exec(pathname);
  return m ? (m[1] ?? null) : null;
}

/**
 * 搜索结果页判定：/<locale>/search?q=...（站内搜索）或
 * /<locale>/explorer/result?q=...（地址/交易查询）。返回查询词（截断
 * 100 字符），非搜索结果页返回 null。
 */
export function searchQueryFromLocation(
  pathname: string,
  search: string,
): { q: string; isSiteSearch: boolean } | null {
  const isSearchPage = /^\/(zh-CN|zh-TW|en|ko|ja|ar|th|es|fr)\/search$/.test(pathname);
  const isExplorerResult = /^\/(zh-CN|zh-TW|en|ko|ja|ar|th|es|fr)\/explorer\/result$/.test(pathname);
  if (!isSearchPage && !isExplorerResult) return null;
  let q = "";
  try {
    q = new URLSearchParams(search.replace(/^\?/, "")).get("q") ?? "";
  } catch {
    q = "";
  }
  q = cleanInteractionText(q, TRAFFIC_QUERY_MAX);
  if (!q) return null;
  return { q, isSiteSearch: isSearchPage };
}
