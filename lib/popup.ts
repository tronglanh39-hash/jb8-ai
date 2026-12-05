/**
 * JB8.ai — 弹窗广告共享逻辑（V3.8 第 3 节，E 组）。
 *
 * 最终规则（推翻 V3.7 第 8.1 节“两个弹窗各配一条”）：
 * - 2026-11-30 起 4 篇文章共享一个弹窗位，按 UTC 年积日 mod 4 轮换
 *   （popup-asian / popup-casinos / popup-exchanges / popup-adult，
 *   见 POPUP_ROTATION_IDS）；旧 id='popup' 单行保留作回滚与过渡兜底。
 *   不配置则两个位置都不弹。
 *   2026-11-26 起按语言分行（migration-007：主键改为 (id, locale)，每种
 *   语言一条记录；无当前语言行时回退 en 行，绝不把中文文案弹给非中文用户）。
 * - 两个位置：主页中央弹窗（center）与右下角弹窗（bottom-right），一次只显示一个，
 *   同一条广告二选一，切换位置无需重新上传素材。
 * - 默认延迟 5 秒、每天最多 1 次；关闭 /“今天不再显示”后当天不再展示
 *   （客户端 Cookie/localStorage + 服务端 popup_events 频控双重保障）。
 * - 统计口径：曝光 = 弹窗实际展示才算；点击、关闭均按 (popup, viewer, day)
 *   去重；CTR = 去重点击 / 去重曝光。
 * - viewer_hash = sha256Hex(ip + ua)，只存哈希，不存原始 IP。
 * - 过渡兼容：migration-007 未应用的旧库没有 locale 列时，取数/写回自动
 *   回退到旧的单行查询（见 getPopupAd / upsertPopupAd 的 catch 分支）；
 *   迁移应用后各处走 locale 列。旧库回退分支可在全量部署后删除。
 */
import { isAdsEnabled } from "./ads";
import { sha256Hex } from "./auth";
import { nowIso, type D1Like } from "./d1";
import { isLocale, LOCALES, type Locale } from "./i18n";

export const POPUP_ID = "popup";

/**
 * 弹窗轮换（2026-11-30，Top-5 B-弹窗）：4 篇文章共享一个弹窗位，按 UTC
 * 年积日 mod 4 选篇：0=亚洲（popup-asian）、1=赌场（popup-casinos）、
 * 2=交易所（popup-exchanges）、3=成人（popup-adult）。36 行种子见
 * data-files/remaining-work-20261130/top5/popup-rotation-20261130.json。
 * 旧 id='popup' 的 9 行保留作回滚：当日轮换 id 无任何语言行时回退到
 * 旧行（过渡兜底；36 行种子齐全后永不触发）。
 */
export const POPUP_ROTATION_IDS = ["popup-asian", "popup-casinos", "popup-exchanges", "popup-adult"] as const;

/** UTC 年积日（1..366）mod 4 对应的轮换 id；now 可注入，便于测试逐日验证。 */
export function popupIdForDate(now = new Date()): string {
  const y = now.getUTCFullYear();
  const dayOfYear = Math.floor(
    (Date.UTC(y, now.getUTCMonth(), now.getUTCDate()) - Date.UTC(y, 0, 0)) / 86400000,
  );
  return POPUP_ROTATION_IDS[dayOfYear % 4];
}

export type PopupPosition = "center" | "bottom-right";
export type PopupFrequency = "day" | "week" | "session";
export type PopupPages = "home" | "all";
export type PopupDevices = "pc" | "h5" | "all";
export type PopupTrigger = "delay" | "scroll" | "immediate";
export type PopupEventType = "impression" | "click" | "close";

export interface PopupAdRow {
  id: string;
  locale: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  utm: string;
  position: PopupPosition;
  delay_seconds: number;
  frequency: PopupFrequency;
  pages: PopupPages;
  devices: PopupDevices;
  trigger: PopupTrigger;
  starts_at: string | null;
  ends_at: string | null;
  enabled: number;
  created_at: string;
  updated_at: string;
}

/** 前台 serve 接口返回的公开形态（不含任何后台字段）。 */
export interface PopupServeAd {
  id: string;
  locale: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  position: PopupPosition;
  delay_seconds: number;
  trigger: PopupTrigger;
  /** 频次类型（供客户端按类型执行抑制：session 时由 sessionStorage 管）。 */
  frequency: PopupFrequency;
}

export interface PopupStats {
  popup_id: string;
  impressions: number;
  clicks: number;
  closes: number;
  ctr: number;
  close_rate: number;
}

export function dayStr(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export async function viewerHash(ip: string, ua: string): Promise<string> {
  return sha256Hex(`${ip}||${ua}`);
}

/**
 * 浏览器侧 viewer token 的哈希（2026-12-01 悬浮条/弹窗挂载修复）：
 * 与 viewerHash(ip, ua) 分属不同命名空间（前缀 `viewer||`），两者永不
 * 碰撞。客户端在 localStorage + Cookie 里持久化一个随机 UUID（见
 * lib/floating-ad.ts getOrCreateViewerToken），同一浏览器每次请求带
 * 同一个 token；不同浏览器即使共用出口 IP（云端浏览器、NAT、CGNAT、
 * 办公室网络）也不会被算成同一个 viewer。
 * 频控规则本身不变（仍每天 1 次 / 每周 1 次，按 viewer 计）；只修
 * viewer 的识别方式，不改频次上限、不改弹窗全站规则。
 */
export async function viewerTokenHash(token: string): Promise<string> {
  return sha256Hex(`viewer||${token}`);
}

/**
 * 本次请求的 viewer 哈希：优先用客户端传来的 viewer token（共享出口 IP
 * 下各浏览器互不干扰）；未传 token 时回退到 IP+UA（老客户端 / 直接调
 * 接口的兼容行为）。token 只存哈希，不存原始值。
 */
export async function viewerHashForRequest(
  ip: string,
  ua: string,
  viewerToken?: string | null,
): Promise<string> {
  const token = (viewerToken ?? "").trim();
  if (token) return viewerTokenHash(token);
  return viewerHash(ip, ua);
}

/**
 * 按语言取弹窗记录（migration-007 后每种语言一行，主键 (id, locale)）。
 * 回退链：请求语言行 → en 行 → 无行（不弹）。zh-CN 行永远只服务
 * zh-CN / zh-TW 用户，绝不作为其他语言的回退。
 * 不传 locale 时默认取 zh-CN 行（后台管理页沿用旧行为：单条编辑界面
 * 默认读写中文行；后台加语言选择器后应显式传 locale）。
 * 旧库（无 locale 列）查询抛错时回退旧的单行查询，保证迁移前的
 * 代码部署不 500。
 */
export async function getPopupAd(
  db: D1Like,
  locale: string = "zh-CN",
  popupId: string = POPUP_ID,
): Promise<PopupAdRow | null> {
  const want = isLocale(locale) ? locale : "zh-CN";
  try {
    const row = await db
      .prepare("SELECT * FROM popup_ad WHERE id = ? AND locale = ?")
      .bind(popupId, want)
      .first<PopupAdRow>();
    if (row) return row;
    if (want !== "en") {
      const en = await db
        .prepare("SELECT * FROM popup_ad WHERE id = ? AND locale = 'en'")
        .bind(popupId)
        .first<PopupAdRow>();
      if (en) return en;
    }
    return null;
  } catch {
    // 旧库无 locale 列：回退单行查询。
    return db
      .prepare("SELECT * FROM popup_ad WHERE id = ?")
      .bind(popupId)
      .first<PopupAdRow>();
  }
}

/**
 * 轮换取行：按 UTC 年积日 mod 4 选当日 id，再按语言取行（ru 无行时走 en 回退）。
 * 当日 id 无任何语言行时回退到旧 id='popup' 行（过渡兜底，见 POPUP_ROTATION_IDS 注释）。
 */
export async function getPopupAdForDay(
  db: D1Like,
  locale: string = "zh-CN",
  now = new Date(),
): Promise<PopupAdRow | null> {
  const popupId = popupIdForDate(now);
  const row = await getPopupAd(db, locale, popupId);
  if (row) return row;
  if (popupId !== POPUP_ID) return getPopupAd(db, locale, POPUP_ID);
  return null;
}

/** 从请求路径里取语言（/zh-CN、/en/...）；根路径或非法语言返回 null。 */
export function localeFromPathname(pathname: string): Locale | null {
  const m = pathname.match(/^\/([a-z]{2}(?:-[A-Z]{2})?)(?:\/|$)/);
  if (!m) return null;
  return isLocale(m[1]) ? (m[1] as Locale) : null;
}

export function isWithinSchedule(ad: PopupAdRow, now = new Date()): boolean {
  if (!ad.enabled) return false;
  if (ad.starts_at && new Date(ad.starts_at).getTime() > now.getTime()) return false;
  if (ad.ends_at && new Date(ad.ends_at).getTime() < now.getTime()) return false;
  return true;
}

/** pages='home' 时只在语言首页（/[locale] 或 /[locale]/）展示；'all' 全站。 */
export function matchesPage(ad: PopupAdRow, pathname: string): boolean {
  if (ad.pages === "all") return true;
  const p = pathname.replace(/\/+$/, "") || "/";
  return /^\/[a-z]{2}(-[A-Z]{2})?$/.test(p) || p === "/";
}

/** devices：pc = 桌面端，h5 = 移动端，all = 全部。调用方按 UA/视口传入。 */
export function matchesDevice(ad: PopupAdRow, device: string): boolean {
  if (ad.devices === "all") return true;
  if (device === "pc") return ad.devices === "pc";
  if (device === "h5") return ad.devices === "h5";
  return true;
}

/** 服务端频控：frequency=day 查当天、=week 查近 7 天是否已有去重曝光。
 * frequency=session 时服务端无法识别会话，直接返回 false（不做天级拦截；
 * 会话内次数由客户端 sessionStorage 管，见 components/PopupAd.tsx）。 */
export async function hasShownRecently(
  db: D1Like,
  popupId: string,
  hash: string,
  frequency: PopupFrequency,
  today = dayStr(),
): Promise<boolean> {
  if (frequency === "session") return false;
  // week 窗口从 today 派生（不用 Date.now()），与注入的 today 口径一致；
  // 生产调用 today 即当天，与旧行为同一天。
  const since =
    frequency === "week"
      ? new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 6 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10)
      : today;
  const row = await db
    .prepare(
      "SELECT 1 AS x FROM popup_events WHERE popup_id = ? AND type = 'impression' AND viewer_hash = ? AND day >= ? LIMIT 1",
    )
    .bind(popupId, hash, since)
    .first<{ x: number }>();
  return Boolean(row);
}

/** 决定本次请求是否可展示；返回 null 表示不弹并给出原因（供排障，不展示给用户）。
 * 语言：显式 opts.locale 优先，否则从 pathname 取（/zh-CN、/en/...），
 * 再取不到时默认 en（根路径不带语言信息时不猜中文，宁可不弹中文广告）。 */
export async function resolveServe(
  db: D1Like,
  opts: { pathname: string; device: string; ip: string; ua: string; locale?: string; now?: Date; viewerToken?: string },
): Promise<{ ad: PopupServeAd | null; reason: string }> {
  // 广告总开关关闭时不弹（2026-12-03 用户令，全站广告全关）。
  if (!isAdsEnabled()) return { ad: null, reason: "ads_disabled" };
  const now = opts.now ?? new Date();
  const locale = opts.locale ?? localeFromPathname(opts.pathname) ?? "en";
  const ad = await getPopupAdForDay(db, locale, now);
  if (!ad) return { ad: null, reason: "no_ad" };
  if (!isWithinSchedule(ad, now)) return { ad: null, reason: "disabled_or_out_of_schedule" };
  if (!matchesPage(ad, opts.pathname)) return { ad: null, reason: "page_mismatch" };
  if (!matchesDevice(ad, opts.device)) return { ad: null, reason: "device_mismatch" };
  const hash = await viewerHashForRequest(opts.ip, opts.ua, opts.viewerToken);
  // 频控日期与轮换/排期共用同一个 now（注入的 now 须全程生效，见
  // ad-viewer-token 测试；生产不传 now 时即当天，与旧行为一致）。
  if (await hasShownRecently(db, ad.id, hash, ad.frequency, dayStr(now))) {
    return { ad: null, reason: "frequency_limited" };
  }
  return {
    ad: {
      id: ad.id,
      locale: ad.locale ?? locale,
      title: ad.title,
      body: ad.body,
      image_url: ad.image_url,
      target_url: buildTargetUrl(ad),
      position: ad.position,
      delay_seconds: ad.delay_seconds,
      trigger: ad.trigger,
      frequency: ad.frequency,
    },
    reason: "ok",
  };
}

/**
 * AD-A 互斥门（底部悬浮广告，2026-11-30；定稿 §6.3）：
 * 每会话先判弹窗资格——弹窗符合展示条件（resolveServe 返回 ad 非 null，
 * 含服务端频控每天 1 次与 5 秒延迟）→ 本会话浮条不出现；弹窗不符合
 * （无广告 / 当日已展示 / 已关闭 / 页面或设备不匹配）→ 浮条可按 §6.2 出现。
 * 两者同一会话只出现一种；浮条被 × 关闭后，弹窗仍按自身规则次日可展示。
 *
 * 客户端状态机（components/DeferredExtras.tsx）经 /api/ads/popup/serve
 * 走同一 resolveServe，不另起一套判定，故服务端与客户端判定不可能漂移；
 * 本函数是该判定的命名入口，供服务端调用方与测试直接使用。
 */
export async function resolveFloatingBarGate(
  db: D1Like,
  opts: { pathname: string; device: string; ip: string; ua: string; locale?: string; viewerToken?: string },
): Promise<{ popupWillShow: boolean; popupReason: string }> {
  const { ad, reason } = await resolveServe(db, opts);
  return { popupWillShow: ad !== null, popupReason: reason };
}

/** 落地链接拼接 UTM（utm 字段存 `k=v&k=v` 形式；已有同名参数不覆盖）。 */
export function buildTargetUrl(ad: Pick<PopupAdRow, "target_url" | "utm">): string {
  const base = (ad.target_url || "").trim();
  const utm = (ad.utm || "").trim();
  if (!base || !utm) return base;
  try {
    const u = new URL(base);
    for (const pair of utm.split("&")) {
      const [k, v] = pair.split("=");
      if (k && v !== undefined && !u.searchParams.has(k)) u.searchParams.set(k, v);
    }
    return u.toString();
  } catch {
    return base;
  }
}

/**
 * 记录弹窗事件。同一 (popup, type, viewer, day) 只记一次（去重、防机器人刷量）；
 * 无 UA 的请求由调用方先行拒绝。返回是否实际写入。
 */
export async function recordPopupEvent(
  db: D1Like,
  opts: { popupId: string; type: PopupEventType; viewerHash: string; day?: string },
): Promise<boolean> {
  const day = opts.day ?? dayStr();
  const dup = await db
    .prepare(
      "SELECT 1 AS x FROM popup_events WHERE popup_id = ? AND type = ? AND viewer_hash = ? AND day = ? LIMIT 1",
    )
    .bind(opts.popupId, opts.type, opts.viewerHash, day)
    .first<{ x: number }>();
  if (dup) return false;
  await db
    .prepare(
      "INSERT INTO popup_events (id, popup_id, type, viewer_hash, day, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(
      `pe_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      opts.popupId,
      opts.type,
      opts.viewerHash,
      day,
      nowIso(),
    )
    .run();
  return true;
}

/** 去重统计：曝光/点击/关闭均按 (viewer_hash, day) 去重；CTR 与关闭率保留 2 位小数。 */
export async function getPopupStats(db: D1Like, popupId: string): Promise<PopupStats> {
  const countDistinct = async (type: PopupEventType): Promise<number> => {
    const row = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM (SELECT DISTINCT viewer_hash, day FROM popup_events WHERE popup_id = ? AND type = ?)",
      )
      .bind(popupId, type)
      .first<{ n: number }>();
    return row?.n ?? 0;
  };
  const impressions = await countDistinct("impression");
  const clicks = await countDistinct("click");
  const closes = await countDistinct("close");
  const round2 = (n: number) => Math.round(n * 100) / 100;
  return {
    popup_id: popupId,
    impressions,
    clicks,
    closes,
    ctr: impressions ? round2((clicks / impressions) * 100) : 0,
    close_rate: impressions ? round2((closes / impressions) * 100) : 0,
  };
}

/**
 * 汇总统计（缺陷 A 修复配套）：弹窗事件按当日轮换 id 分散记录（见 event 路由），
 * 后台报表须按全部轮换 id + 旧 id='popup' 汇总，否则只查 'popup' 会误报 0。
 * 返回 popup_id='all' 的汇总行；ctr / close_rate 按合计重算（保留 2 位小数）。
 */
export async function getPopupStatsTotal(
  db: D1Like,
  popupIds: readonly string[] = [...POPUP_ROTATION_IDS, POPUP_ID],
): Promise<PopupStats> {
  let impressions = 0;
  let clicks = 0;
  let closes = 0;
  for (const id of popupIds) {
    const s = await getPopupStats(db, id);
    impressions += s.impressions;
    clicks += s.clicks;
    closes += s.closes;
  }
  const round2 = (n: number) => Math.round(n * 100) / 100;
  return {
    popup_id: "all",
    impressions,
    clicks,
    closes,
    ctr: impressions ? round2((clicks / impressions) * 100) : 0,
    close_rate: impressions ? round2((closes / impressions) * 100) : 0,
  };
}

export interface PopupInput {
  locale: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  utm: string;
  position: PopupPosition;
  delay_seconds: number;
  frequency: PopupFrequency;
  pages: PopupPages;
  devices: PopupDevices;
  trigger: PopupTrigger;
  starts_at: string | null;
  ends_at: string | null;
  enabled: number;
}

const POSITIONS: PopupPosition[] = ["center", "bottom-right"];
const FREQUENCIES: PopupFrequency[] = ["day", "week", "session"];
const PAGES: PopupPages[] = ["home", "all"];
const DEVICES: PopupDevices[] = ["pc", "h5", "all"];
const TRIGGERS: PopupTrigger[] = ["delay", "scroll", "immediate"];

function asStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asOptIso(v: unknown): string | null {
  const s = asStr(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * 素材地址口径（与后台 popup 页一致）：http(s) 外链，或以 / 开头的站内路径
 *（如 /articles/….svg，与平台 Logo 地址口径一致；// 开头的协议相对地址不算，
 * 防止借站内路径之名跳到外站）。target_url 仍只认 http(s)，与页面指引一致。
 */
export function isHttpUrlOrSitePath(v: string): boolean {
  if (v.startsWith("/") && !v.startsWith("//")) return true;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** 校验后台 PUT 的弹窗字段；非法值返回错误信息（调用方转 400）。 */
export function validatePopupInput(body: unknown): { value: PopupInput } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "请求体须为 JSON 对象" };
  }
  const b = body as Record<string, unknown>;
  const title = asStr(b.title);
  const targetUrl = asStr(b.target_url);
  const localeRaw = asStr(b.locale);
  const locale = localeRaw ? localeRaw : "zh-CN";
  if (!isLocale(locale)) return { error: `locale 须为 ${LOCALES.join(" / ")} 之一` };
  if (!title) return { error: "标题为必填" };
  if (title.length > 120) return { error: "标题不能超过 120 字" };
  if (asStr(b.body).length > 500) return { error: "文案不能超过 500 字" };
  if (targetUrl) {
    try {
      const u = new URL(targetUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") return { error: "落地链接须为 http(s) 地址" };
    } catch {
      return { error: "落地链接格式不正确" };
    }
  }
  const imageUrl = asStr(b.image_url);
  if (imageUrl) {
    if (!isHttpUrlOrSitePath(imageUrl)) return { error: "素材须为 http(s) 地址或以 / 开头的站内路径" };
  }
  const position = asStr(b.position) || "bottom-right";
  if (!(POSITIONS as string[]).includes(position)) return { error: "position 须为 center 或 bottom-right" };
  const frequency = asStr(b.frequency) || "session";
  if (!(FREQUENCIES as string[]).includes(frequency)) return { error: "frequency 须为 day、week 或 session" };
  const pages = asStr(b.pages) || "home";
  if (!(PAGES as string[]).includes(pages)) return { error: "pages 须为 home 或 all" };
  const devices = asStr(b.devices) || "all";
  if (!(DEVICES as string[]).includes(devices)) return { error: "devices 须为 pc、h5 或 all" };
  const trigger = asStr(b.trigger) || "delay";
  if (!(TRIGGERS as string[]).includes(trigger)) return { error: "trigger 须为 delay、scroll 或 immediate" };
  const delayRaw = typeof b.delay_seconds === "number" ? b.delay_seconds : Number(b.delay_seconds);
  const delaySeconds = Number.isFinite(delayRaw) ? Math.trunc(delayRaw) : 5;
  if (delaySeconds < 0 || delaySeconds > 120) return { error: "delay_seconds 须在 0–120 秒之间" };
  const startsAt = asOptIso(b.starts_at);
  const endsAt = asOptIso(b.ends_at);
  if (asStr(b.starts_at) && !startsAt) return { error: "starts_at 时间格式不正确" };
  if (asStr(b.ends_at) && !endsAt) return { error: "ends_at 时间格式不正确" };
  if (startsAt && endsAt && new Date(startsAt).getTime() > new Date(endsAt).getTime()) {
    return { error: "开始时间不能晚于结束时间" };
  }
  const utm = asStr(b.utm);
  if (utm && !/^[^&=]+=[^&]*(?:&[^&=]+=[^&]*)*$/.test(utm)) {
    return { error: "utm 须为 k=v&k=v 形式" };
  }
  return {
    value: {
      locale,
      title,
      body: asStr(b.body),
      image_url: imageUrl,
      target_url: targetUrl,
      utm,
      position: position as PopupPosition,
      delay_seconds: delaySeconds,
      frequency: frequency as PopupFrequency,
      pages: pages as PopupPages,
      devices: devices as PopupDevices,
      trigger: trigger as PopupTrigger,
      starts_at: startsAt,
      ends_at: endsAt,
      enabled: b.enabled === true || b.enabled === 1 || b.enabled === "1" ? 1 : 0,
    },
  };
}

/**
 * PATCH 语义合并（F2，G4，2026-11-28）：PUT/PATCH 只更新请求体里
 * 传入的字段，未传字段保留原值。旧的全量替换曾导致漏传字段被清空
 *（B 组实测踩中：恢复弹窗时漏传 image_url/utm，图片与 UTM 被清空）。
 * 无原记录时按新建走全量校验（标题必填）。
 */
export function mergePopupInput(
  existing: PopupAdRow | null,
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!existing) return body;
  const base: Record<string, unknown> = {
    locale: existing.locale,
    title: existing.title,
    body: existing.body,
    image_url: existing.image_url,
    target_url: existing.target_url,
    utm: existing.utm,
    position: existing.position,
    delay_seconds: existing.delay_seconds,
    frequency: existing.frequency,
    pages: existing.pages,
    devices: existing.devices,
    trigger: existing.trigger,
    starts_at: existing.starts_at,
    ends_at: existing.ends_at,
    enabled: existing.enabled,
  };
  return { ...base, ...body };
}

/** 请求体里实际传入的弹窗字段（不含 locale），供接口返回 updated_fields。 */
export function popupProvidedFields(body: Record<string, unknown>): string[] {
  const known = [
    "title", "body", "image_url", "target_url", "utm", "position",
    "delay_seconds", "frequency", "pages", "devices", "trigger",
    "starts_at", "ends_at", "enabled",
  ];
  return known.filter((k) => Object.prototype.hasOwnProperty.call(body, k));
}

/** 写回单条记录（UPSERT，(id, locale) 唯一，天然保证每种语言最多一条；enabled=1 最多一条）。
 * 旧库（无 locale 列）写回抛错时回退旧的单行 UPSERT，保证迁移前的代码部署可用。
 * 后台 PUT 不带 locale 时 validatePopupInput 默认 'zh-CN'，即沿用旧行为只改中文行。
 *
 * 回退收口（2026-11-30 第二阶段收尾）：只有“无 locale 列”的错误才进回退；
 * 其余错误（CHECK 违例等）必须原样抛出——回退的 ON CONFLICT(id) 与 007 后
 * 的复合主键 (id, locale) 不匹配，兜底执行只会把原错掩盖成
 * "ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint"。
 * 隔离复现：007 版表 + frequency='session' 时主写报 CHECK 违例，回退报
 * ON CONFLICT 不匹配；059 拓宽 CHECK 后主写成功。 */
function isMissingLocaleColumnError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string" &&
    /no column named locale|no such column: locale/i.test((err as { message: string }).message)
  );
}

export async function upsertPopupAd(db: D1Like, value: PopupInput): Promise<PopupAdRow> {
  const now = nowIso();
  const locale = isLocale(value.locale ?? "") ? value.locale : "zh-CN";
  try {
    await db
      .prepare(
        `INSERT INTO popup_ad
         (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id, locale) DO UPDATE SET
           title = excluded.title, body = excluded.body, image_url = excluded.image_url,
           target_url = excluded.target_url, utm = excluded.utm, position = excluded.position,
           delay_seconds = excluded.delay_seconds, frequency = excluded.frequency,
           pages = excluded.pages, devices = excluded.devices, trigger = excluded.trigger,
           starts_at = excluded.starts_at, ends_at = excluded.ends_at, enabled = excluded.enabled,
           updated_at = excluded.updated_at`,
      )
      .bind(
        POPUP_ID, locale, value.title, value.body, value.image_url, value.target_url, value.utm,
        value.position, value.delay_seconds, value.frequency, value.pages, value.devices,
        value.trigger, value.starts_at, value.ends_at, value.enabled, now, now,
      )
      .run();
  } catch (err) {
    // 旧库无 locale 列：回退旧的单行 UPSERT；其余错误原样抛出（见上）。
    if (!isMissingLocaleColumnError(err)) throw err;
    await db
      .prepare(
        `INSERT INTO popup_ad
         (id, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title, body = excluded.body, image_url = excluded.image_url,
           target_url = excluded.target_url, utm = excluded.utm, position = excluded.position,
           delay_seconds = excluded.delay_seconds, frequency = excluded.frequency,
           pages = excluded.pages, devices = excluded.devices, trigger = excluded.trigger,
           starts_at = excluded.starts_at, ends_at = excluded.ends_at, enabled = excluded.enabled,
           updated_at = excluded.updated_at`,
      )
      .bind(
        POPUP_ID, value.title, value.body, value.image_url, value.target_url, value.utm,
        value.position, value.delay_seconds, value.frequency, value.pages, value.devices,
        value.trigger, value.starts_at, value.ends_at, value.enabled, now, now,
      )
      .run();
  }
  const row = await getPopupAd(db, locale);
  if (!row) throw new Error("弹窗广告写入后读取失败");
  return row;
}

/**
 * 删除指定语言的弹窗广告（F 组 2026-11-26：此前后台只有停用，无删除）。
 * 只删 popup_ad 行；popup_events 统计历史保留（报表仍可查）。
 * 旧库（无 locale 列）回退按 id 删除，与 upsertPopupAd 的回退口径一致。
 * 返回是否删到了行。
 */
export async function deletePopupAd(db: D1Like, locale: string): Promise<boolean> {
  try {
    const r = await db
      .prepare("DELETE FROM popup_ad WHERE id = ? AND locale = ?")
      .bind(POPUP_ID, locale)
      .run();
    return (r.meta?.changes ?? 0) > 0;
  } catch {
    const r = await db.prepare("DELETE FROM popup_ad WHERE id = ?").bind(POPUP_ID).run();
    return (r.meta?.changes ?? 0) > 0;
  }
}
