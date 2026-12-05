/**
 * JB8.ai — Affiliate 推广链接与点击追踪
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 9 节）
 * 规则：
 * - 用 UTM 参数与 click_id 区分来源渠道；只统计真实点击。
 * - 真实注册 / 充值 / 佣金仅在合作方回传或提供报表时记录。
 * - 绝不把点击量伪装成转化，绝不生成虚假转化或虚假佣金。
 */

/** 需求书规定的来源渠道（另加 organic 自然搜索）。 */
export const SOURCES = ['telegram', 'tiktok', 'x', 'youtube', 'organic'] as const;

export type AffiliateSource = (typeof SOURCES)[number];

export function isAffiliateSource(value: string): value is AffiliateSource {
  return (SOURCES as readonly string[]).includes(value);
}

export interface AffiliateParams {
  source?: AffiliateSource | string;
  medium?: string;
  campaign?: string;
  clickId?: string;
}

export interface AffiliateUrlParts {
  source: string;
  medium: string;
  campaign: string;
  clickId?: string;
}

/**
 * 在基础链接上追加 UTM 参数与 click_id。
 * 已有同名参数会被覆盖；无效 URL 原样返回，不抛错。
 */
export function buildAffiliateUrl(
  baseUrl: string,
  params: AffiliateParams = {},
): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return baseUrl;
  }
  const source = params.source ?? 'organic';
  const medium = params.medium ?? 'affiliate';
  const campaign = params.campaign ?? 'jb8';
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaign);
  if (params.clickId) {
    url.searchParams.set('click_id', params.clickId);
  }
  return url.toString();
}

/** 从推广链接中解析 click_id；无 click_id 时返回 null。 */
export function parseClickId(url: string): string | null {
  try {
    return new URL(url).searchParams.get('click_id');
  } catch {
    return null;
  }
}

/** 从推广链接中解析 UTM 与 click_id 参数。 */
export function parseAffiliateParams(url: string): AffiliateUrlParts | null {
  try {
    const searchParams = new URL(url).searchParams;
    return {
      source: searchParams.get('utm_source') ?? 'organic',
      medium: searchParams.get('utm_medium') ?? 'affiliate',
      campaign: searchParams.get('utm_campaign') ?? 'jb8',
      clickId: searchParams.get('click_id') ?? undefined,
    };
  } catch {
    return null;
  }
}

/** 生成一次点击的唯一 click_id（仅用于标识点击，不代表转化）。 */
export function generateClickId(): string {
  return `jb8_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

// ---------------------------------------------------------------------------
// D1 真实追踪（2026-11-25 整改，子代理 C）
// 数据表：affiliate_events（见 database/d1-schema.sql）。
// click_id 生成规则：`jb8_<Date.now().toString(36)>_<8 位随机 base36>`，
// 见 generateClickId()；D1 层 click_id UNIQUE，冲突时重新生成一次。
// 重要：affiliate_events.click_id 是 UNIQUE（一行对应一次点击），回传
// （register / conversion）是把该点击行的 event_type 往后推进
// （click → register → conversion），而不是另起一行；同一 click_id
// 重复回传同一事件视为去重，不重复计。点击绝不被当作注册/收入：
// 注册与转化只在合作方回传（POST /api/affiliate/postback）时记录。
// ---------------------------------------------------------------------------

import { newId, type D1Like } from "./d1";

export interface AffiliateClickRecord {
  id: string;
  clickId: string;
  platformSlug: string;
  source: string;
  medium: string;
  campaign: string;
  subId: string;
  createdAt: string;
}

export interface AffiliateClickInput {
  platformSlug: string;
  source?: string;
  medium?: string;
  campaign?: string;
  subId?: string;
}

/**
 * 写一次点击到 D1 affiliate_events（event_type='click', status='pending'）。
 * 无 D1 时返回 clickId 但 recorded 为 'memory'（调用方自行决定是否重定向；
 * 本函数不抛错，写库失败时调用方仍可按原有方式跳转，不阻塞用户）。
 */
export async function recordAffiliateClick(
  db: D1Like | null,
  input: AffiliateClickInput,
): Promise<{ clickId: string; recorded: "d1" | "memory" }> {
  const clickId = generateClickId();
  if (!db) return { clickId, recorded: "memory" };
  const source = input.source ?? "organic";
  const medium = input.medium ?? "affiliate";
  const campaign = input.campaign ?? "jb8";
  const subId = input.subId ?? "";
  const res = await db
    .prepare(
      "INSERT OR IGNORE INTO affiliate_events (id, click_id, platform_slug, event_type, sub_id, utm_source, utm_medium, utm_campaign, status) VALUES (?, ?, ?, 'click', ?, ?, ?, ?, 'pending')",
    )
    .bind(newId("aff"), clickId, input.platformSlug, subId, source, medium, campaign)
    .run();
  if ((res.meta?.changes ?? 1) === 0) {
    // click_id 冲突（概率极低）：重新生成一次再写。
    const retryId = generateClickId();
    await db
      .prepare(
        "INSERT OR IGNORE INTO affiliate_events (id, click_id, platform_slug, event_type, sub_id, utm_source, utm_medium, utm_campaign, status) VALUES (?, ?, ?, 'click', ?, ?, ?, ?, 'pending')",
      )
      .bind(newId("aff"), retryId, input.platformSlug, subId, source, medium, campaign)
      .run();
    return { clickId: retryId, recorded: "d1" };
  }
  return { clickId, recorded: "d1" };
}

export async function findAffiliateEventByClickId(
  db: D1Like,
  clickId: string,
): Promise<{
  click_id: string;
  platform_slug: string;
  event_type: string;
  status: string;
  amount: string;
  currency: string;
} | null> {
  const row = await db
    .prepare("SELECT click_id, platform_slug, event_type, status, amount, currency FROM affiliate_events WHERE click_id = ?")
    .bind(clickId)
    .first<{
      click_id: string;
      platform_slug: string;
      event_type: string;
      status: string;
      amount: string;
      currency: string;
    }>();
  return row ?? null;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 回传签名算法（合作方约定，见 docs/AFFILIATE.md）：
 *   HMAC-SHA256(secret, `${click_id}|${event_type}|${amount}|${currency}`)
 * 十六进制小写。仅当服务端配置了 AFFILIATE_POSTBACK_SECRET 时校验；
 * 未提供密钥时不校验（调用方须把状态记为 pending 并标注签名未校验）。
 */
export async function verifyPostbackSignature(
  secret: string,
  payload: { clickId: string; eventType: string; amount?: string; currency?: string },
  signature: string,
): Promise<boolean> {
  const message = `${payload.clickId}|${payload.eventType}|${payload.amount ?? ""}|${payload.currency ?? ""}`;
  const expected = await hmacSha256Hex(secret, message);
  if (expected.length !== signature.trim().toLowerCase().length) return false;
  let diff = 0;
  const a = expected;
  const b = signature.trim().toLowerCase();
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface AffiliatePostbackInput {
  clickId: string;
  eventType: "register" | "conversion";
  amount?: string;
  currency?: string;
  note?: string;
}

export interface AffiliatePostbackResult {
  ok: boolean;
  clickId: string;
  eventType: string;
  platformSlug: string;
  /** pending = 签名未校验；confirmed = 签名校验通过。 */
  status: "pending" | "confirmed";
  signatureVerified: boolean;
  signatureNote: string;
  deduped: boolean;
  /** 失败时的稳定错误码（供路由返回 { code, message }，F 组 2026-11-26）。 */
  code?: string;
  error?: string;
}

/**
 * 处理一次合作方回传：按 click_id 找到原点击行并推进状态。
 * - 未配置回传密钥 → 拒绝写入（不记录；路由层已先行拦截，本函数
 *   再作纵深防御，直接调用方同样不得绕过）。
 * - click_id 不存在 → { ok:false, error:'click_id 未找到' }（不凭空建转化）；
 * - 同一事件重复回传 → deduped:true，不重复计；
 * - 已是 conversion 时不再降级为 register；
 * - 签名通过记 status='confirmed'；密钥已配但签名无效时调用方
 *   （路由层）已在调用前返回 401，不会走到这里。
 */
export async function handleAffiliatePostback(
  db: D1Like,
  input: AffiliatePostbackInput,
  opts: { secretConfigured: boolean; signatureValid: boolean },
): Promise<AffiliatePostbackResult> {
  if (!opts.secretConfigured) {
    return {
      ok: false,
      clickId: input.clickId,
      eventType: input.eventType,
      platformSlug: "",
      status: "pending",
      signatureVerified: false,
      signatureNote: "回传密钥未配置",
      deduped: false,
      code: "POSTBACK_NOT_CONFIGURED",
      error: "回传密钥未配置，暂不接受回传。",
    };
  }
  const existing = await findAffiliateEventByClickId(db, input.clickId);
  if (!existing) {
    return {
      ok: false,
      clickId: input.clickId,
      eventType: input.eventType,
      platformSlug: "",
      status: "pending",
      signatureVerified: false,
      signatureNote: "签名未校验",
      deduped: false,
      code: "CLICK_NOT_FOUND",
      error: "click_id 未找到：没有对应的点击记录，无法记录注册/转化。",
    };
  }
  const signatureVerified = opts.secretConfigured && opts.signatureValid;
  const signatureNote = opts.secretConfigured
    ? "签名已校验"
    : "签名未校验";
  const status: "pending" | "confirmed" = signatureVerified ? "confirmed" : "pending";
  if (existing.event_type === input.eventType) {
    return {
      ok: true,
      clickId: input.clickId,
      eventType: input.eventType,
      platformSlug: existing.platform_slug,
      status: existing.status === "confirmed" ? "confirmed" : status,
      signatureVerified,
      signatureNote,
      deduped: true,
    };
  }
  if (existing.event_type === "conversion" && input.eventType === "register") {
    return {
      ok: true,
      clickId: input.clickId,
      eventType: "conversion",
      platformSlug: existing.platform_slug,
      status: existing.status === "confirmed" ? "confirmed" : status,
      signatureVerified,
      signatureNote,
      deduped: true,
    };
  }
  await db
    .prepare(
      "UPDATE affiliate_events SET event_type = ?, amount = ?, currency = ?, status = ?, note = ? WHERE click_id = ?",
    )
    .bind(
      input.eventType,
      input.amount ?? existing.amount ?? "",
      input.currency ?? existing.currency ?? "",
      status,
      input.note ?? "",
      input.clickId,
    )
    .run();
  return {
    ok: true,
    clickId: input.clickId,
    eventType: input.eventType,
    platformSlug: existing.platform_slug,
    status,
    signatureVerified,
    signatureNote,
    deduped: false,
  };
}

export interface AffiliateReportRow {
  platformSlug: string;
  day: string;
  source: string;
  clicks: number;
  registers: number;
  conversions: number;
  confirmed: number;
  pending: number;
  rejected: number;
  conversionAmount: number | null;
  currency: string;
}

export interface AffiliateReport {
  rows: AffiliateReportRow[];
  totals: {
    clicks: number;
    registers: number;
    conversions: number;
    confirmed: number;
    pending: number;
    rejected: number;
  };
}

/**
 * Affiliate 报表聚合（D1）：按平台 / 来源 / 日期汇总点击、注册、转化与
 * 各状态数量。点击 = 该组全部行数；注册 = event_type 为 register 或
 * conversion 的行数；转化 = event_type 为 conversion 的行数；转化金额
 * 仅对 conversion 行的 amount 数值求和（非数值金额不计入，返回 null）。
 */
export async function getAffiliateReport(
  db: D1Like,
  filters: { from?: string; to?: string; platform?: string; source?: string },
): Promise<AffiliateReport> {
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
  if (filters.platform) {
    conds.push("platform_slug = ?");
    args.push(filters.platform);
  }
  if (filters.source) {
    conds.push("utm_source = ?");
    args.push(filters.source);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT platform_slug, substr(created_at, 1, 10) AS day, utm_source AS source,
              COUNT(*) AS clicks,
              SUM(CASE WHEN event_type IN ('register', 'conversion') THEN 1 ELSE 0 END) AS registers,
              SUM(CASE WHEN event_type = 'conversion' THEN 1 ELSE 0 END) AS conversions,
              SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
              SUM(CASE WHEN event_type = 'conversion' AND amount <> '' AND CAST(amount AS REAL) > 0 THEN CAST(amount AS REAL) ELSE 0 END) AS conversion_amount,
              MAX(currency) AS currency
         FROM affiliate_events ${where}
        GROUP BY platform_slug, day, utm_source
        ORDER BY day DESC, platform_slug ASC`,
    )
    .bind(...args)
    .all<{
      platform_slug: string;
      day: string;
      source: string;
      clicks: number;
      registers: number;
      conversions: number;
      confirmed: number;
      pending: number;
      rejected: number;
      conversion_amount: number;
      currency: string;
    }>();
  const rows: AffiliateReportRow[] = results.map((r) => ({
    platformSlug: r.platform_slug,
    day: r.day,
    source: r.source,
    clicks: r.clicks,
    registers: r.registers,
    conversions: r.conversions,
    confirmed: r.confirmed,
    pending: r.pending,
    rejected: r.rejected,
    conversionAmount: r.conversions > 0 ? r.conversion_amount : null,
    currency: r.currency ?? "",
  }));
  const totals = rows.reduce(
    (acc, r) => ({
      clicks: acc.clicks + r.clicks,
      registers: acc.registers + r.registers,
      conversions: acc.conversions + r.conversions,
      confirmed: acc.confirmed + r.confirmed,
      pending: acc.pending + r.pending,
      rejected: acc.rejected + r.rejected,
    }),
    { clicks: 0, registers: 0, conversions: 0, confirmed: 0, pending: 0, rejected: 0 },
  );
  return { rows, totals };
}

export function affiliateReportToCsv(report: AffiliateReport): string {
  const esc = (v: string | number | null): string => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    "platform_slug,day,utm_source,clicks,registers,conversions,confirmed,pending,rejected,conversion_amount,currency",
    ...report.rows.map((r) =>
      [
        esc(r.platformSlug),
        esc(r.day),
        esc(r.source),
        r.clicks,
        r.registers,
        r.conversions,
        r.confirmed,
        r.pending,
        r.rejected,
        r.conversionAmount === null ? "" : r.conversionAmount,
        esc(r.currency),
      ].join(","),
    ),
    [
      "TOTAL",
      "",
      "",
      report.totals.clicks,
      report.totals.registers,
      report.totals.conversions,
      report.totals.confirmed,
      report.totals.pending,
      report.totals.rejected,
      "",
      "",
    ].join(","),
  ];
  return `${lines.join("\n")}\n`;
}
