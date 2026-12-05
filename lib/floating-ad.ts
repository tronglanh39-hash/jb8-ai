/**
 * JB8.ai — 底部悬浮广告条 AD-A 共享逻辑（2026-11-30，第二批 AD-A 包）。
 *
 * 依据：docs/FIVE_PHASE_IMPL_PREP_20261130.md §6（底部悬浮广告定稿）
 * §6.1 形态尺寸 / §6.2 出现时机 / §6.3 关闭·收起·记忆·频控 / §6.4 不挡操作。
 * 形态结论：懂球帝式底部固定横条（图标 + 标题 + 副文案 + 右侧药丸 CTA，
 * 竞品报告 §1.7）+ 咖菲式最右侧 × 关闭符号（竞品报告 §1.8）。
 *
 * 本文件只放客户端安全的纯函数与常量（不 import 任何服务端模块），
 * DeferredExtras（互斥状态机）与 FloatingAdClient（条自身状态机）共用。
 * 服务端判定（弹窗是否符合展示条件）仍以 lib/popup.ts resolveServe 为准，
 * 客户端经 /api/ads/popup/serve 走同一路径，不另起一套判定，避免漂移；
 * lib/popup.ts 的 resolveFloatingBarGate 即该判定的命名入口。
 *
 * 关闭记忆（§6.3）：
 * - 键 jb8_floating_ad_dismissed_v1，值 JSON { dismissedAt, creativeId }；
 * - localStorage + Cookie 双写（复用 PopupAd 的双写模式）；
 * - 默认关闭后 7 天内不再出现——7 天是暂定值（D-2，待用户验收确认），
 *   后台可配 1–30 天：设置键 floating_ad_dismiss_days（system_settings，
 *   通用键值表，已有新增键入口，无需迁移）；读值用 getSetting(db, key)，
 *   校验用 resolveDismissDays（非法值回落默认 7 天）。本包独占文件不含
 *   后台设置页与 [locale]/layout  wiring，故客户端先以常量默认 7 天，
 *   待协调人接线（见 docs/BATCH2_ADA_20261130.md §关闭记忆）。
 * - 关闭是整条级的（任意创意关闭后 7 天内整条不再出现）；creativeId
 *   只用于归因（知道关掉的是哪条创意），不做按创意分别记忆。
 * - 同一会话内即使存储失效也不重现：FloatingAdClient 另有内存标志兜底。
 */

export const FLOATING_AD_STORAGE_KEY = "jb8_floating_ad_dismissed_v1";
/** 与 PopupAd.suppressedToday 同键（jb8-popup-closed-<id>），只读，不写。 */
export const FLOATING_AD_POPUP_CLOSED_KEY_PREFIX = "jb8-popup-closed-";
/** 浮条投放专用广告位 F，与任何卡片位互不共用（2026-11-30 第二阶段：
 * 旧口径复用 E 位，同一页同一创意可能在 E 卡片与浮条同时出现；F 位
 * 仅浮条使用，/api/ads/serve 只接受 A–F）。 */
export const FLOATING_AD_SLOT = "F";
/** 关闭后不再出现天数：建议默认 7 天（D-2 待用户确认）；后台可配 1–30 天。 */
export const FLOATING_AD_DISMISS_DAYS_DEFAULT = 7;
export const FLOATING_AD_DISMISS_DAYS_MIN = 1;
export const FLOATING_AD_DISMISS_DAYS_MAX = 30;
/** 每日每用户浮条上限：默认 3 次（2026-11-30 第二阶段，客户端计数；
 * 后台可配，设置键 floating_ad_freq_cap_per_day；下限 1，不设上限）。 */
export const FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT = 3;
/** 当日已展示次数存储键，值 JSON { date: "YYYY-MM-DD", count: number }。 */
export const FLOATING_AD_SHOWN_COUNT_KEY = "jb8_floating_ad_shown_v1";
/**
 * 浏览器侧 viewer token 存储键（2026-12-01 悬浮条/弹窗挂载修复）：
 * 每个浏览器一个随机 UUID，localStorage + Cookie 双写（隐私模式下
 * localStorage 不可用时仍有 Cookie 兜底）。弹窗服务端频控改按此 token
 * 识别 viewer（见 lib/popup.ts viewerHashForRequest），同一出口 IP 下
 * 的不同浏览器互不干扰；频控规则本身不变（仍每天 1 次，按 viewer 计）。
 * token 是随机值，不含任何个人信息，服务端只存其哈希。
 */
export const VIEWER_TOKEN_KEY = "jb8_viewer";

/** 读或创建一个浏览器侧 viewer token；存储不可用时返回一次性的内存值。 */
export function getOrCreateViewerToken(): string {
  try {
    const fromLs = localStorage.getItem(VIEWER_TOKEN_KEY);
    if (fromLs) return fromLs;
  } catch {
    // 隐私模式下 localStorage 不可用，落到 Cookie。
  }
  try {
    const m = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${VIEWER_TOKEN_KEY}=`));
    if (m) {
      const v = decodeURIComponent(m.slice(VIEWER_TOKEN_KEY.length + 1));
      if (v) {
        try {
          localStorage.setItem(VIEWER_TOKEN_KEY, v);
        } catch {
          // 忽略，Cookie 已有值即可。
        }
        return v;
      }
    }
  } catch {
    // 忽略，继续生成新 token。
  }
  const token =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    localStorage.setItem(VIEWER_TOKEN_KEY, token);
  } catch {
    // 忽略，Cookie 仍会写。
  }
  try {
    document.cookie = `${VIEWER_TOKEN_KEY}=${encodeURIComponent(token)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // 忽略，localStorage 已有值即可。
  }
  return token;
}
/** 出现时机（§6.2）：滚动超 120px 或加载后 5 秒，先到为准。 */
export const FLOATING_AD_SCROLL_THRESHOLD_PX = 120;
export const FLOATING_AD_SHOW_DELAY_MS = 5000;
/** 曝光：IntersectionObserver 阈值 0.5（复用 AdSlotClient 模式）。 */
export const FLOATING_AD_IMPRESSION_THRESHOLD = 0.5;
/** 键盘判定（§6.4）：visualViewport 高度 < innerHeight × 0.75 即键盘打开。 */
export const FLOATING_AD_KEYBOARD_RATIO = 0.75;
/** 横屏：视口高度 < 500px 时隐藏横条。 */
export const FLOATING_AD_SHORT_LANDSCAPE_MAX_HEIGHT_PX = 500;

export interface FloatingAdDismissedValue {
  dismissedAt: string;
  creativeId: string;
}

function dayStr(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** 关闭记忆值：JSON { dismissedAt: ISO 时间, creativeId }。 */
export function buildDismissedValue(creativeId: string, now = new Date()): string {
  return JSON.stringify({ dismissedAt: now.toISOString(), creativeId } satisfies FloatingAdDismissedValue);
}

/** 解析关闭记忆值；格式不对返回 null（不抛错、不当作已关闭）。 */
export function parseDismissedValue(raw: string | null | undefined): FloatingAdDismissedValue | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<FloatingAdDismissedValue>;
    if (typeof v.dismissedAt !== "string" || typeof v.creativeId !== "string") return null;
    if (Number.isNaN(new Date(v.dismissedAt).getTime())) return null;
    return { dismissedAt: v.dismissedAt, creativeId: v.creativeId };
  } catch {
    return null;
  }
}

/**
 * 是否仍在关闭记忆窗口内（整条级，不分创意；creativeId 只用于归因）。
 * 窗口 = dismissedAt + dismissDays 天；超过即失效，可再次出现。
 */
export function isDismissedWithin(
  raw: string | null | undefined,
  dismissDays: number,
  now = new Date(),
): boolean {
  const v = parseDismissedValue(raw);
  if (!v) return false;
  const days = resolveDismissDays(dismissDays);
  const elapsedMs = now.getTime() - new Date(v.dismissedAt).getTime();
  return elapsedMs >= 0 && elapsedMs < days * 24 * 60 * 60 * 1000;
}

/**
 * 后台可配天数校验（1–30）：数值取整后夹在 [1, 30]；非数值/缺失回落默认 7 天。
 * 服务端读 system_settings.floating_ad_dismiss_days 后同样用本函数校验。
 */
export function resolveDismissDays(raw: unknown, fallback = FLOATING_AD_DISMISS_DAYS_DEFAULT): number {
  // 空字符串 / 纯空白 = 未设置，回落默认（Number("") 是 0，不能直接 Number 转换）。
  if (typeof raw === "string" && raw.trim() === "") return fallback;
  // null / undefined = 未设置，回落默认（Number(null) 是 0，同样不能直接转换）。
  if (raw === null || raw === undefined) return fallback;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const days = Math.trunc(n);
  if (days < FLOATING_AD_DISMISS_DAYS_MIN) return FLOATING_AD_DISMISS_DAYS_MIN;
  if (days > FLOATING_AD_DISMISS_DAYS_MAX) return FLOATING_AD_DISMISS_DAYS_MAX;
  return days;
}

export interface FloatingAdShownCount {
  date: string;
  count: number;
}

/**
 * 每日每用户上限校验：缺失/非法回落默认 3 次；下限 1，不设上限
 * （决策未给定上限，不编）。服务端读
 * system_settings.floating_ad_freq_cap_per_day 后同样用本函数校验。
 */
export function resolveFreqCap(
  raw: unknown,
  fallback = FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT,
): number {
  if (typeof raw === "string" && raw.trim() === "") return fallback;
  if (raw === null || raw === undefined) return fallback;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const cap = Math.trunc(n);
  if (cap < 1) return 1;
  return cap;
}

/** 解析当日展示计数值；格式不对或日期不是今天返回 null（跨天自动归零）。 */
export function parseShownCount(
  raw: string | null | undefined,
  today = dayStr(),
): FloatingAdShownCount | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<FloatingAdShownCount>;
    if (typeof v.date !== "string" || typeof v.count !== "number") return null;
    if (v.date !== today) return null;
    if (!Number.isFinite(v.count) || v.count < 0) return null;
    return { date: v.date, count: Math.trunc(v.count) };
  } catch {
    return null;
  }
}

/** 读当日已展示次数：localStorage 优先，Cookie 兜底；无记录/跨天/格式错按 0 次。 */
export function readShownCount(
  storageKey = FLOATING_AD_SHOWN_COUNT_KEY,
  today = dayStr(),
): number {
  const readRaw = (): string | null => {
    try {
      const fromLs = localStorage.getItem(storageKey);
      if (fromLs) return fromLs;
    } catch {
      // 隐私模式下 localStorage 不可用，落到 Cookie。
    }
    try {
      const m = document.cookie
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith(`${storageKey}=`));
      if (!m) return null;
      return decodeURIComponent(m.slice(storageKey.length + 1));
    } catch {
      return null;
    }
  };
  return parseShownCount(readRaw(), today)?.count ?? 0;
}

/** Cookie 双写（复用关闭记忆模式）：path=/、max-age=1 天、SameSite=Lax。 */
export function buildShownCountCookie(storageKey: string, value: string): string {
  return `${storageKey}=${encodeURIComponent(value)}; path=/; max-age=${24 * 60 * 60}; SameSite=Lax`;
}

/**
 * 记一次展示（条首次可见时调用，与曝光上报同一触发点）：
 * 当日计数 +1，localStorage + Cookie 双写，返回记后当日总数。
 * 服务端强制执行本次不做（ad_events 按 (campaign, ip_hash, 当日) 去重，
 * 数不出每用户每天 3 次）；客户端计数可被清存储绕过，与关闭记忆同一局限。
 */
export function recordShown(
  storageKey = FLOATING_AD_SHOWN_COUNT_KEY,
  today = dayStr(),
): number {
  const next = readShownCount(storageKey, today) + 1;
  const value = JSON.stringify({ date: today, count: next } satisfies FloatingAdShownCount);
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // 隐私模式下 localStorage 不可用时仍有 Cookie 兜底。
  }
  try {
    document.cookie = buildShownCountCookie(storageKey, value);
  } catch {
    // Cookie 不可用时仍有 localStorage 兜底。
  }
  return next;
}

/** Cookie 双写（复用 PopupAd 模式）：path=/、max-age=天数、SameSite=Lax。 */
export function buildDismissCookie(
  storageKey: string,
  value: string,
  dismissDays: number,
): string {
  const days = resolveDismissDays(dismissDays);
  return `${storageKey}=${encodeURIComponent(value)}; path=/; max-age=${days * 24 * 60 * 60}; SameSite=Lax`;
}

/** 读关闭记忆：localStorage 优先，Cookie 兜底；存储不可用时返回 null。 */
export function readDismissedValue(storageKey = FLOATING_AD_STORAGE_KEY): string | null {
  try {
    const fromLs = localStorage.getItem(storageKey);
    if (fromLs) return fromLs;
  } catch {
    // 隐私模式下 localStorage 不可用，落到 Cookie。
  }
  try {
    const m = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${storageKey}=`));
    if (!m) return null;
    return decodeURIComponent(m.slice(storageKey.length + 1));
  } catch {
    return null;
  }
}

/**
 * 弹窗当日是否已被抑制（与 PopupAd.suppressedToday 同逻辑，只读）：
 * localStorage jb8-popup-closed-<id> 或同名 Cookie 等于当天日期。
 * DeferredExtras 用它判断弹窗资格（与服务端 serve 结果一起决定互斥）。
 */
export function isPopupSuppressedToday(popupId: string, today = dayStr()): boolean {
  const key = `${FLOATING_AD_POPUP_CLOSED_KEY_PREFIX}${popupId}`;
  try {
    if (localStorage.getItem(key) === today) return true;
  } catch {
    // 忽略，落到 Cookie。
  }
  try {
    return document.cookie.split(";").some((c) => c.trim() === `${key}=${today}`);
  } catch {
    return false;
  }
}

/**
 * 弹窗会话抑制（与 PopupAd.suppressedThisSession 同键 jb8-popup-shown-<id>，
 * 只读）：展示成功即写，会话内不再弹。DeferredExtras 用它判断弹窗资格，
 * 与当日抑制并列——任一命中即切浮条。
 */
export function isPopupShownThisSession(popupId: string): boolean {
  try {
    return sessionStorage.getItem(`jb8-popup-shown-${popupId}`) === "1";
  } catch {
    return false;
  }
}

/**
 * 互斥决策（2026-11-30 回归修复，替代“会话只判一次”的旧口径）：
 * 弹窗符合展示条件（serve 返回 ad，且当日未抑制、会话内未展示）→
 * 本页只挂弹窗；否则（无广告 / 频控命中 / 当日已关闭 / 会话内已展示 /
 * 查询失败）→ 挂浮条。
 * 决策按页面重判，不做会话级记忆——旧口径把首次决策写进
 * sessionStorage 后永不重判：弹窗一旦被消费（展示后频控命中）或
 * 关闭，会话内余下所有页面既无弹窗也无浮条，浮条被饿死（staging
 * 25f024e5 桌面端实拍：新打开等 15 秒、滚动后浮条与弹窗双无）。
 * 新口径仍保证同一页面只出现一种（弹窗与浮条不同时挂载）；弹窗
 * 消费后后续页面浮条可出现，这是修复本身，不再视为“两种都出现”。
 */
export function decideAdMode(
  popupAd: { id: string } | null,
  popupSuppressed: boolean,
): "popup" | "floating" {
  return popupAd && !popupSuppressed ? "popup" : "floating";
}

/** 站内语言（locales/*.json，与 lib/i18n LOCALES 同口径，不 import 服务端模块）。 */
const FLOATING_AD_LOCALES = new Set([
  "zh-CN",
  "zh-TW",
  "en",
  "ar",
  "es",
  "fr",
  "ja",
  "ko",
  "ru",
  "th",
  "vi",
]);

/** 从请求路径取语言（/zh-CN、/en/...）；根路径或非法语言返回 null。 */
export function localeFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/([a-z]{2}(?:-[A-Z]{2})?)(?:\/|$)/);
  if (!m) return null;
  return FLOATING_AD_LOCALES.has(m[1]) ? m[1] : null;
}

/** 出现时机（§6.2）：滚动超过 120px 即触发（与 5 秒定时先到为准）。 */
export function shouldTriggerByScroll(scrollY: number): boolean {
  return scrollY > FLOATING_AD_SCROLL_THRESHOLD_PX;
}

/** 键盘是否打开（§6.4）：visualViewport 高度 < innerHeight × 0.75。 */
export function isKeyboardOpen(viewportHeight: number, innerHeight: number): boolean {
  return viewportHeight < innerHeight * FLOATING_AD_KEYBOARD_RATIO;
}

/** 横屏矮视口（§6.4）：视口高度 < 500px 且宽 > 高时隐藏横条。 */
export function isShortLandscape(width: number, height: number): boolean {
  return height < FLOATING_AD_SHORT_LANDSCAPE_MAX_HEIGHT_PX && width > height;
}

/** 投放请求 URL：经 /api/ads/serve 走 serveAd（设备端 + 上限 + 频次校验）。 */
export function buildServeUrl(locale: string, device: "mobile" | "desktop"): string {
  return `/api/ads/serve?slot=${FLOATING_AD_SLOT}&locale=${encodeURIComponent(locale)}&device=${device}`;
}

/** 曝光上报体（/api/ads/impression）：带 campaignId 与创意 id，不只传 slot。 */
export function buildImpressionBody(opts: {
  campaignId: string;
  creativeId: string;
  locale: string;
  device: string;
}): Record<string, string> {
  return {
    slot: FLOATING_AD_SLOT,
    campaignId: opts.campaignId,
    adId: opts.creativeId,
    locale: opts.locale,
    device: opts.device,
  };
}

/** 点击上报体（/api/ads/click）：与曝光同形，点击走 /api/ads/click。 */
export function buildClickBody(opts: {
  campaignId: string;
  creativeId: string;
  locale: string;
  device: string;
}): Record<string, string> {
  return {
    slot: FLOATING_AD_SLOT,
    campaignId: opts.campaignId,
    adId: opts.creativeId,
    locale: opts.locale,
    device: opts.device,
  };
}

/**
 * 同一会话同一创意只计一次曝光（§6.3）：调用方在 IntersectionObserver
 * 回调里先 shouldCount 再上报，上报后 mark。
 */
export function createImpressionTracker(): {
  shouldCount: (creativeId: string) => boolean;
  mark: (creativeId: string) => void;
} {
  const seen = new Set<string>();
  return {
    shouldCount: (creativeId: string) => !seen.has(creativeId),
    mark: (creativeId: string) => {
      seen.add(creativeId);
    },
  };
}
