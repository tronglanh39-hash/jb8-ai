/**
 * JB8.ai — 平台奖励信息 / FAQ / 公告（后台深化，2026-11-26）。
 *
 * 数据层：platform_rewards / platform_faqs / platform_announcements
 * （见 database/migration-006-platform-rewards.sql）。
 *
 * 回退规则（硬性）：公开读取时，请求语言无已发布行 → 只回退英文，
 * 并在响应里标注 translation_status='fallback_en' / fallback_locale='en' /
 * machine_translated=true；英文也没有 → 返回 null（不编造、不回退中文）。
 * 免责小字 disclaimer 存在 DB 里、后台可编辑；新建奖励行时如未填，
 * API 按语言填入 DEFAULT_DISCLAIMERS 的默认文案，绝不写死在前端。
 *
 * 可追溯性（migration-011，C 组 2026-11-27）：每行奖励记录 source_url /
 * verified_at / verified_by；status 五态见 REWARD_STATUSES。公开读取返回
 * 全部四种非草稿状态（published / pending_verification / ended /
 * no_activity），草稿仍不公开；待核实/已结束/无公开活动三类前台不放强促销按钮。
 */
import { LOCALES, type Locale } from "./i18n";
import type { D1Like } from "./d1";
import { isMissingColumnError } from "./d1";

/** 奖励免责小字默认文案（十语言；后台建行时未填即用此值写入 DB，之后可编辑）。
 * 设计稿 v2（用户 2026-11-26 03:56）：只留一行短文案“具体优惠信息以官方网站为准。”，
 * 旧版长文案“具体优惠以官方网站为准，请以平台官方页面显示为准。”已废弃。
 * ru 行（2026-11-30 俄语轮补）：AI 初稿待母语审校，与 locales/ru.json 同口径。 */
export const DEFAULT_DISCLAIMERS: Record<Locale, string> = {
  "zh-CN": "具体优惠信息以官方网站为准。",
  "zh-TW": "具體優惠資訊以官方網站為準。",
  en: "Specific offers are subject to the official website.",
  ja: "具体的な特典情報は公式サイトに準じます。",
  ko: "구체적인 혜택 정보는 공식 웹사이트를 기준으로 합니다.",
  th: "ข้อมูลข้อเสนอเฉพาะเป็นไปตามเว็บไซต์ทางการ",
  es: "La información concreta de las ofertas está sujeta al sitio web oficial.",
  fr: "Les informations précises sur les offres sont celles du site officiel.",
  ar: "معلومات العروض المحددة تخضع للموقع الرسمي.",
  ru: "Конкретная информация о предложениях приведена на официальном сайте.",
};

export function defaultDisclaimer(locale: string): string {
  return (LOCALES as readonly string[]).includes(locale)
    ? DEFAULT_DISCLAIMERS[locale as Locale]
    : DEFAULT_DISCLAIMERS.en;
}

export type TranslationStatus = "native" | "fallback_en" | "fallback_zh";

/** 奖励状态（migration-011 放宽后的 CHECK 值域）。 */
export type RewardStatus =
  | "draft"
  | "published"
  | "pending_verification"
  | "ended"
  | "no_activity";

export const REWARD_STATUSES: readonly RewardStatus[] = [
  "draft",
  "published",
  "pending_verification",
  "ended",
  "no_activity",
];

/** 前台公开显示的状态（草稿除外）。 */
export const PUBLIC_REWARD_STATUSES: readonly RewardStatus[] = [
  "published",
  "pending_verification",
  "ended",
  "no_activity",
];

export function isRewardStatus(value: string): value is RewardStatus {
  return (REWARD_STATUSES as readonly string[]).includes(value);
}

/** 来源 URL 须为 HTTPS。 */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** 核验日期须为 YYYY-MM-DD 格式的真实日期。 */
export function isValidVerifiedDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * 奖励可追溯性校验（后台写接口共用）：已填的 source_url 须为 HTTPS，
 * 已填的 verified_at 须为有效日期；published / ended / no_activity
 * 三种已核实主张必须核验日期与核验人齐全；
 * source_url 自 2026-12-01 起不再必填：该字段前台永不显示（前台奖励卡
 * 只显示核验日期，见 app/[locale]/platform/[slug]/page.tsx），只作后台
 * 内部可追溯，强制必填会逼后台用未核实的地址填充（编造），与
 * pending_verification 的豁免口径同理；已填时仍须为 HTTPS。
 * pending_verification（待核实）只须填写核验人（信息提供人）——
 * 待核实按定义尚未完成外部核验，要求其提供来源 URL 属于范畴错误。
 * 例：ESLive 奖励 9 行（migration-015，2026-11-27）：内容由用户提供
 * （verified_by='用户提供'，verified_at='2026-11-27'），官网未核实、
 * source_url 留空；待用户或 B 组提供真实官网 URL 后再补来源并转
 * published（上线前由总协调人 live browser 复核后补填；切勿用同名站
 * eslive.tv 填充——该站为电竞赛程站，与用户所述体育直播+试用不符，
 * 不能认定）。
 * 草稿（draft）三项均可缺。未通过返回中文错误信息，通过返回 null。
 */
export function validateRewardTraceability(input: {
  status: string;
  source_url: string;
  verified_at: string;
  verified_by: string;
}): string | null {
  const { status, source_url, verified_at, verified_by } = input;
  if (source_url && !isHttpsUrl(source_url)) return "来源 URL 须为 HTTPS 链接";
  if (verified_at && !isValidVerifiedDate(verified_at)) return "核验日期须为 YYYY-MM-DD 格式的有效日期";
  if (status === "draft") return null;
  if (status === "pending_verification") {
    // 待核实：只要求信息提供人（核验人）齐全；来源与核验日期可空
    // （见上方注释：ESLive 用户提供内容、官网未核实）。
    if (!verified_by) return "待核实状态须填写信息提供人（核验人）";
    return null;
  }
  if (!verified_at) return "非草稿状态须填写核验日期";
  if (!verified_by) return "非草稿状态须填写核验人";
  return null;
}

/** 按页面语言格式化核验日期（UTC 解析，避免时区导致日期偏移一天）。 */
export function formatVerifiedDate(verifiedAt: string | null | undefined, locale: string): string | null {
  if (!verifiedAt || !isValidVerifiedDate(verifiedAt)) return null;
  const d = new Date(`${verifiedAt}T00:00:00Z`);
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" }).format(d);
  } catch {
    return verifiedAt;
  }
}

/* 2026-11-30 已删除 rewardSourceHostname（原 P1 A-7）：前台不再显示来源域名——
 * 用户纠正，显示第三方域名等于给别家打广告。source_url 只作后台内部可追溯字段
 * （以后换联盟链接），前台不渲染；函数无他处调用，随 A-7 测试一并删除。 */

/** 奖励金额语义（P1 L-1，migration-045）：amount/currency/qualifier 三列。
 * up_to 最高金额 / limited_time 限时活动 / percent_up_to 最高百分比 /
 * points 积分奖励 / token_reward 代币奖励。
 * 注意（migration-048，2026-11-30）：rebate_up_to / referral 两档已删除——
 * 用户规则要求交易所与赌场奖励一律不展示返佣/佣金/分成（含 badge），
 * 线上 D1 实查亦无此两档的行；isRewardQualifier 对旧值返回 false，
 * formatRewardAmount 对其返回 null（调用方回退 badge，不再渲染返佣模板）。 */
export type RewardQualifier =
  | "up_to"
  | "limited_time"
  | "percent_up_to"
  | "points"
  | "token_reward";

export const REWARD_QUALIFIERS: readonly RewardQualifier[] = [
  "up_to",
  "limited_time",
  "percent_up_to",
  "points",
  "token_reward",
];

export function isRewardQualifier(value: string): value is RewardQualifier {
  return (REWARD_QUALIFIERS as readonly string[]).includes(value);
}

export interface PlatformReward {
  id: string;
  platform_id: string;
  locale: string;
  title: string;
  body: string;
  terms: string;
  cta_label: string;
  badge: string;
  disclaimer: string;
  status: string;
  /** 来源 URL（HTTPS）、核验日期（YYYY-MM-DD）、核验人（migration-011 新增）。 */
  source_url: string;
  verified_at: string | null;
  verified_by: string;
  /** 到期日（YYYY-MM-DD，migration-029 F3）：为 null = 不过期；到期后前台不展示（后台仍可见、可编辑）。 */
  expires_at: string | null;
  /** 结构化金额（migration-045，P1 L-1）：amount 为数值（无金额为 null），
   * currency 为货币/代币代码（USD / USDT / BTC / UNI…），qualifier 见上。
   * 前台优先渲染结构化金额（按 locale 用 Intl 格式化），缺失时回退 badge 原文。 */
  amount: number | null;
  currency: string;
  qualifier: string;
  created_at: string;
  updated_at: string;
  /** 公开读取才有：native = 请求语言原文；fallback_en = 回退英文并标注机器翻译。 */
  translation_status?: TranslationStatus;
  fallback_locale?: string | null;
  machine_translated?: boolean;
}

export interface PlatformFaq {
  id: string;
  platform_id: string;
  locale: string;
  question: string;
  answer: string;
  sort_order: number;
  status: string;
  translation_status?: TranslationStatus;
  fallback_locale?: string | null;
  machine_translated?: boolean;
}

export interface PlatformAnnouncement {
  id: string;
  platform_id: string;
  locale: string;
  title: string;
  body: string;
  sort_order: number;
  status: string;
  published_at: string | null;
  translation_status?: TranslationStatus;
  fallback_locale?: string | null;
  machine_translated?: boolean;
}

async function resolvePlatformId(db: D1Like, slugOrId: string): Promise<{ id: string; slug: string } | null> {
  const row = await db
    .prepare("SELECT id, slug FROM platforms WHERE (slug = ? OR id = ?) AND deleted_at IS NULL")
    .bind(slugOrId, slugOrId)
    .first<{ id: string; slug: string }>();
  return row ?? null;
}

function withFallback<T extends { locale: string }>(
  row: T | null,
  requestedLocale: string,
): (T & { translation_status: TranslationStatus; fallback_locale: string | null; machine_translated: boolean }) | null {
  if (!row) return null;
  const isNative = row.locale === requestedLocale;
  return {
    ...row,
    translation_status: isNative ? "native" : row.locale === "zh-CN" ? "fallback_zh" : "fallback_en",
    fallback_locale: isNative ? null : row.locale,
    // 回退中文/英文时前台须标注对应语言来源，绝不悄悄展示。
    machine_translated: !isNative,
  };
}

const REWARD_COLUMNS =
  "id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, expires_at, amount, currency, qualifier, created_at, updated_at";
/** migration-045 未应用时去掉 amount/currency/qualifier 三列重试（保留 expires_at）。 */
const REWARD_COLUMNS_NO_STRUCT = REWARD_COLUMNS.replace(", amount, currency, qualifier", "");
const REWARD_COLUMNS_LEGACY = REWARD_COLUMNS_NO_STRUCT.replace(", expires_at", "");
const PUBLIC_STATUS_FILTER = "status IN ('published','pending_verification','ended','no_activity')";

/** 结构化金额模板（词典 platform.reward* 组；调用方从字典取词传入）。
 * 注意（migration-048）：rebate/referral 两档模板已删除（见 RewardQualifier
 * 注释）；词典 rewardRebateUpTo / rewardReferral key 同步删除。 */
export interface RewardAmountTemplates {
  upTo: string;
  limitedTime: string;
  percentUpTo: string;
  points: string;
  token: string;
}

/** 从词典（getDictionary 结果）组装结构化金额模板；缺 key 时英文兜底。 */
export function rewardAmountTemplatesFromDict(dict: unknown): RewardAmountTemplates {
  const p = (dict as Record<string, Record<string, string>> | null)?.platform ?? {};
  const s = (key: string, fallback: string): string =>
    typeof p[key] === "string" && p[key] ? p[key] : fallback;
  return {
    upTo: s("rewardUpTo", "Up to {amount}"),
    limitedTime: s("rewardLimitedTime", "Limited-time event"),
    percentUpTo: s("rewardPercentUpTo", "Up to {amount}%"),
    points: s("rewardPoints", "Points rewards"),
    token: s("rewardToken", "{currency} rewards"),
  };
}

/** 法币用 Intl 货币格式（USD → $2,000 / 2 000 $US…随 locale 走；整数金额
 * 不带小数位，与徽章原文 "最高 $2,000" 的写法一致；非整数保留 2 位小数）；
 * 非 ISO 货币代码（USDT / BTC / UNI 等代币）Intl 不抛错时会按代码直出
 * （"BTC 1.00"），故先用 Intl.supportedValuesOf("currency") 校验，
 * 不支持的代码改用千分位数字 + 代码（5,100 USDT），绝不因此 500。 */
export function formatRewardMoney(amount: number, currency: string, locale: string): string {
  const code = (currency ?? "").trim().toUpperCase();
  if (!code) {
    try {
      return new Intl.NumberFormat(locale).format(amount);
    } catch {
      return String(amount);
    }
  }
  let supported = false;
  try {
    supported = Intl.supportedValuesOf("currency").includes(code);
  } catch {
    supported = false;
  }
  if (!supported) {
    try {
      return `${new Intl.NumberFormat(locale).format(amount)} ${code}`;
    } catch {
      return `${amount} ${code}`;
    }
  }
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      ...(Number.isInteger(amount)
        ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
        : {}),
    }).format(amount);
  } catch {
    try {
      return `${new Intl.NumberFormat(locale).format(amount)} ${code}`;
    } catch {
      return `${amount} ${code}`;
    }
  }
}

function formatRewardNumber(amount: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale).format(amount);
  } catch {
    return String(amount);
  }
}

/** 是否有可渲染的结构化金额（qualifier 为准；up_to 类须有 amount）。 */
export function hasStructuredReward(input: {
  amount?: number | null;
  currency?: string | null;
  qualifier?: string | null;
}): boolean {
  const q = input.qualifier ?? "";
  if (!isRewardQualifier(q)) return false;
  if (q === "limited_time" || q === "points") return true;
  if (q === "token_reward") return Boolean((input.currency ?? "").trim());
  return typeof input.amount === "number" && Number.isFinite(input.amount);
}

/**
 * 结构化奖励金额渲染（P1 L-1）：qualifier + amount/currency → 本地化文案，
 * 数字千分位与货币符号随 locale 走。无结构化值时返回 null（调用方回退 badge）。
 */
export function formatRewardAmount(
  input: { amount?: number | null; currency?: string | null; qualifier?: string | null },
  locale: string,
  t: RewardAmountTemplates,
): string | null {
  if (!hasStructuredReward(input)) return null;
  const q = input.qualifier as RewardQualifier;
  const n = typeof input.amount === "number" ? input.amount : 0;
  switch (q) {
    case "limited_time":
      return t.limitedTime;
    case "points":
      return t.points;
    case "token_reward":
      return t.token.replaceAll("{currency}", (input.currency ?? "").trim().toUpperCase());
    case "percent_up_to":
      return t.percentUpTo.replaceAll("{amount}", formatRewardNumber(n, locale));
    case "up_to":
    default:
      return t.upTo.replaceAll("{amount}", formatRewardMoney(n, input.currency ?? "", locale));
  }
}

/**
 * F3（C5 兼容）+ P1（migration-045 兼容）：旧库缺列时逐级回退——
 * 先去结构化三列（保留 expires_at），再去 expires_at；结构化值与
 * 到期日缺失时视为 NULL，不 500。
 */
function normalizeRewardRow(row: PlatformReward): PlatformReward {
  return {
    ...row,
    expires_at: (row as { expires_at?: string | null }).expires_at ?? null,
    amount: (row as { amount?: number | null }).amount ?? null,
    currency: (row as { currency?: string | null }).currency ?? "",
    qualifier: (row as { qualifier?: string | null }).qualifier ?? "",
  };
}

async function fetchRewardRow(db: D1Like, sql: string, ...args: unknown[]): Promise<PlatformReward | null> {
  const variants = [
    sql,
    sql.replace(REWARD_COLUMNS, REWARD_COLUMNS_NO_STRUCT),
    sql.replace(REWARD_COLUMNS, REWARD_COLUMNS_LEGACY),
  ];
  let lastError: unknown = null;
  for (const variant of variants) {
    try {
      const row = await db.prepare(variant).bind(...args).first<PlatformReward>();
      return row ? normalizeRewardRow(row) : null;
    } catch (e) {
      if (!isMissingColumnError(e)) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("奖励读取失败");
}

async function fetchRewardRows(db: D1Like, sql: string, ...args: unknown[]): Promise<PlatformReward[]> {
  const variants = [
    sql,
    sql.replace(REWARD_COLUMNS, REWARD_COLUMNS_NO_STRUCT),
    sql.replace(REWARD_COLUMNS, REWARD_COLUMNS_LEGACY),
  ];
  let lastError: unknown = null;
  for (const variant of variants) {
    try {
      const { results } = await db.prepare(variant).bind(...args).all<PlatformReward>();
      return results.map(normalizeRewardRow);
    } catch (e) {
      if (!isMissingColumnError(e)) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("奖励读取失败");
}

/** 到期判断（F3，C5）：expires_at 为 YYYY-MM-DD；当日仍展示，从次日起（UTC 日期）过期。空值/非法值 = 不过期。 */
export function isRewardExpired(expiresAt: string | null | undefined, today = new Date().toISOString().slice(0, 10)): boolean {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return false;
  return expiresAt < today;
}

/** F3：到期日校验见 lib/detail-sections.ts isValidExpiryDate（YYYY-MM-DD，空 = 不过期）。 */
export { isValidExpiryDate } from "./detail-sections";

/**
 * 公开读取奖励卡：请求语言非草稿行优先；没有则只回退英文非草稿行；
 * 英文也没有则返回 null（绝不回退中文、绝不编造）。
 * 待核实/已结束/无公开活动三类同样公开返回，由前台诚实渲染、不放强促销按钮。
 */
export async function getPlatformReward(
  db: D1Like,
  slugOrId: string,
  locale: string,
): Promise<PlatformReward | null> {
  const platform = await resolvePlatformId(db, slugOrId);
  if (!platform) return null;
  const wanted = (LOCALES as readonly string[]).includes(locale) ? locale : "en";
  const row = await fetchRewardRow(
    db,
    `SELECT ${REWARD_COLUMNS} FROM platform_rewards WHERE platform_id = ? AND locale = ? AND ${PUBLIC_STATUS_FILTER}`,
    platform.id,
    wanted,
  );
  // F3（C5）：已到期行对前台不可见，视为无行、继续回退中文，再回退英文。
  if (row && !isRewardExpired(row.expires_at)) return withFallback(row, wanted);
  if (wanted === "en") return null;
  if (wanted !== "zh-CN") {
    const zh = await fetchRewardRow(
      db,
      `SELECT ${REWARD_COLUMNS} FROM platform_rewards WHERE platform_id = ? AND locale = 'zh-CN' AND ${PUBLIC_STATUS_FILTER}`,
      platform.id,
    );
    if (zh && !isRewardExpired(zh.expires_at)) return withFallback(zh, wanted);
  }
  const en = await fetchRewardRow(
    db,
    `SELECT ${REWARD_COLUMNS} FROM platform_rewards WHERE platform_id = ? AND locale = 'en' AND ${PUBLIC_STATUS_FILTER}`,
    platform.id,
  );
  if (en && isRewardExpired(en.expires_at)) return null;
  return withFallback(en, wanted);
}

/** 后台读取：某平台全部语言的奖励行（含草稿），按 locale 排序。 */
export async function listPlatformRewardsAdmin(db: D1Like, platformId: string): Promise<PlatformReward[]> {
  return fetchRewardRows(
    db,
    `SELECT ${REWARD_COLUMNS} FROM platform_rewards WHERE platform_id = ? ORDER BY locale`,
    platformId,
  );
}

/** 卡片奖励摘要：某平台在请求语言下的已发布奖励标题/徽章（无行返回无条目）。
 * amount/currency/qualifier 为结构化金额（migration-045）：齐全时卡片优先
 * 渲染结构化金额，否则回退 badge 原文。 */
export interface RewardSummary {
  title: string;
  badge: string;
  amount: number | null;
  currency: string;
  qualifier: string;
}

interface RewardSummaryRow {
  slug: string;
  locale: string;
  title: string;
  badge: string;
  amount: number | null;
  currency: string | null;
  qualifier: string | null;
}

/**
 * 批量取一批平台的已发布奖励摘要（分类页/总览页卡片用，一次查询）：
 * 请求语言行优先，无行时先回退中文行，再回退英文行；三种语言都无行时该平台无摘要，
 * 调用方不占位、不编造。只读 status='published' 行（migration-011 后
 * published 即“已核实”；本查询只用 006 已有列，与 011 前后 schema 兼容）。
 */
export async function getPublishedRewardSummaries(
  db: D1Like,
  slugs: string[],
  locale: string,
): Promise<Map<string, RewardSummary>> {
  const out = new Map<string, RewardSummary>();
  if (slugs.length === 0) return out;
  const wanted = (LOCALES as readonly string[]).includes(locale) ? locale : "en";
  try {
    const placeholders = slugs.map(() => "?").join(",");
    // F3（C5）+ P1（migration-045）：旧库缺 expires_at / 结构化列时逐级
    // 去掉到期过滤与结构化列重试（不 500、不返回空）。
    const runQuery = (withExpiry: boolean, withStruct: boolean) =>
      db
        .prepare(
          `SELECT p.slug AS slug, r.locale AS locale, r.title AS title, r.badge AS badge${withStruct ? ", r.amount AS amount, r.currency AS currency, r.qualifier AS qualifier" : ""}
           FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id
          WHERE p.slug IN (${placeholders}) AND r.status = 'published'
            AND r.locale IN (?, 'zh-CN', 'en') AND p.active = 1 AND p.deleted_at IS NULL${withExpiry ? "\n            AND (r.expires_at IS NULL OR r.expires_at >= date('now'))" : ""}`,
        )
        .bind(...slugs, wanted)
        .all<RewardSummaryRow>();
    let results: RewardSummaryRow[];
    try {
      ({ results } = await runQuery(true, true));
    } catch (e) {
      if (!isMissingColumnError(e)) throw e;
      try {
        ({ results } = await runQuery(true, false));
      } catch (e2) {
        if (!isMissingColumnError(e2)) throw e2;
        ({ results } = await runQuery(false, false));
      }
    }
    // 同平台可能有三行（请求语言 + 中文 + 英文回退）：取舍优先级 请求语言 > zh-CN > en。
    const rank = (loc: string) => (loc === wanted ? 0 : loc === "zh-CN" ? 1 : 2);
    const chosenLocale = new Map<string, string>();
    for (const row of results) {
      if (!row || !row.slug) continue;
      const prev = out.get(row.slug);
      if (!prev || rank(row.locale) < rank(chosenLocale.get(row.slug) ?? "")) {
        chosenLocale.set(row.slug, row.locale);
        out.set(row.slug, {
          title: row.title ?? "",
          badge: row.badge ?? "",
          amount: row.amount ?? null,
          currency: row.currency ?? "",
          qualifier: row.qualifier ?? "",
        });
      }
    }
    // 标题为空的行不算有效摘要（不展示空行）。
    for (const [slug, s] of [...out]) {
      if (!s.title.trim()) out.delete(slug);
    }
  } catch {
    // 读失败返回空 Map，卡片不显示摘要行，不阻塞列表。
  }
  return out;
}

/** 首页“奖励精选”条目：平台 + 已发布奖励（标题/文案/条款/徽章/更新时间）。 */
export interface FeaturedReward {
  slug: string;
  platformName: string;
  logoPath: string;
  category: string;
  title: string;
  body: string;
  terms: string;
  badge: string;
  disclaimer: string;
  updatedAt: string;
}

interface FeaturedRewardRow {
  slug: string;
  platform_name: string;
  logo_path: string;
  category: string;
  locale: string;
  title: string;
  body: string;
  terms: string;
  badge: string;
  disclaimer: string;
  updated_at: string;
}

/**
 * 首页奖励精选：全部平台的已发布奖励（status='published'，即已核实且仍
 * 有效；无起止时间字段时 published 即有效态），每平台最多一条，
 * 请求语言优先、缺失先回退中文再回退英文，按更新时间倒序、取前 limit 条。
 * 无有效奖励时返回 []，调用方整区隐藏、不占位。
 *
 * 分类范围（A 组，2026-11-27，用户决定）：默认只含 cex / dex / casino
 * 三类（Fun Web 的奖励不在首页精选区出现，各站详情页自己的奖励不受
 * 影响）。opts.categories 显式传入时以传入为准（空数组 = 不取任何
 * 分类，返回 []）；未传时用默认三类。
 */
export async function getFeaturedRewards(
  db: D1Like | null,
  locale: string,
  limit = 6,
  opts?: { categories?: readonly string[] },
): Promise<FeaturedReward[]> {
  if (!db) return [];
  const categories = opts?.categories ?? ["cex", "dex", "casino"];
  if (categories.length === 0) return [];
  const wanted = (LOCALES as readonly string[]).includes(locale) ? locale : "en";
  try {
    const placeholders = categories.map(() => "?").join(",");
    // F3（C5）：旧库无 expires_at 列时去掉到期过滤重试（不 500、不返回空）。
    const runQuery = (withExpiry: boolean) =>
      db
        .prepare(
          `SELECT p.slug AS slug, p.name AS platform_name, p.logo_path AS logo_path,
                p.category AS category, r.locale AS locale, r.title AS title,
                r.body AS body, r.terms AS terms, r.badge AS badge,
                r.disclaimer AS disclaimer, r.updated_at AS updated_at
           FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id
          WHERE r.status = 'published' AND r.locale IN (?, 'zh-CN', 'en')
            AND p.category IN (${placeholders})
            AND p.active = 1 AND p.deleted_at IS NULL${withExpiry ? "\n            AND (r.expires_at IS NULL OR r.expires_at >= date('now'))" : ""}
          ORDER BY r.updated_at DESC`,
        )
        .bind(wanted, ...categories)
        .all<FeaturedRewardRow>();
    let results: FeaturedRewardRow[];
    try {
      ({ results } = await runQuery(true));
    } catch (e) {
      if (!isMissingColumnError(e)) throw e;
      ({ results } = await runQuery(false));
    }
    const bySlug = new Map<string, { item: FeaturedReward; locale: string }>();
    const rank = (loc: string) => (loc === wanted ? 0 : loc === "zh-CN" ? 1 : 2);
    for (const row of results) {
      if (!row || !row.slug || !row.title.trim()) continue;
      const prev = bySlug.get(row.slug);
      // 先按 updated_at 倒序遍历：同平台第一行即最新；取舍优先级 请求语言 > 中文 > 英文。
      if (!prev || rank(row.locale) < rank(prev.locale)) {
        bySlug.set(row.slug, {
          locale: row.locale,
          item: {
            slug: row.slug,
            platformName: row.platform_name,
            logoPath: row.logo_path || `/platforms/${row.slug}.svg`,
            category: row.category,
            title: row.title,
            body: row.body ?? "",
            terms: row.terms ?? "",
            badge: row.badge ?? "",
            disclaimer: row.disclaimer ?? "",
            updatedAt: row.updated_at ?? "",
          },
        });
      }
    }
    return [...bySlug.values()].map((v) => v.item).slice(0, Math.max(1, limit));
  } catch {
    return [];
  }
}

async function getPublishedList<T extends { locale: string }>(
  db: D1Like,
  table: "platform_faqs" | "platform_announcements",
  columns: string,
  slugOrId: string,
  locale: string,
): Promise<Array<T & { translation_status: TranslationStatus; fallback_locale: string | null; machine_translated: boolean }>> {
  const platform = await resolvePlatformId(db, slugOrId);
  if (!platform) return [];
  const wanted = (LOCALES as readonly string[]).includes(locale) ? locale : "en";
  const run = async (loc: string) =>
    (
      await db
        .prepare(
          `SELECT ${columns} FROM ${table} WHERE platform_id = ? AND locale = ? AND status = 'published' ORDER BY sort_order, created_at`,
        )
        .bind(platform.id, loc)
        .all<T>()
    ).results;
  let rows = await run(wanted);
  if (rows.length > 0) return rows.map((r) => withFallback(r, wanted) as NonNullable<ReturnType<typeof withFallback<T>>>);
  if (wanted === "en") return [];
  rows = await run("en");
  return rows.map((r) => withFallback(r, wanted) as NonNullable<ReturnType<typeof withFallback<T>>>);
}

/** 公开读取 FAQ：请求语言无已发布条目时整组回退英文（带标注）。 */
export async function getPlatformFaqs(db: D1Like, slugOrId: string, locale: string): Promise<PlatformFaq[]> {
  return getPublishedList<PlatformFaq>(
    db,
    "platform_faqs",
    "id, platform_id, locale, question, answer, sort_order, status",
    slugOrId,
    locale,
  );
}

/** 公开读取公告：与 FAQ 同样的英文回退 + 标注规则。 */
export async function getPlatformAnnouncements(db: D1Like, slugOrId: string, locale: string): Promise<PlatformAnnouncement[]> {
  return getPublishedList<PlatformAnnouncement>(
    db,
    "platform_announcements",
    "id, platform_id, locale, title, body, sort_order, status, published_at",
    slugOrId,
    locale,
  );
}
