/**
 * 六维“最新动态”导入校验（迁移 066），与 lib/evaluation-import.ts 同模式：
 * 先逐项校验、整批拒绝不写半批；校验器只做纯校验/归一化，不碰 DB。
 * 供料格式见 UPDATES_PLAN.md §3.1（accounts.json）与 §3.2（批次 JSON）。
 */
import type { ModuleId } from "./evaluation";
import { UPDATE_CHANNELS, type UpdateChannel, type UpdateKind } from "./evaluation-updates";

/** 43 家注册品牌 slug → 模块（platform-list.txt：CEX 15 + DEX 13 + Casino 15）。 */
export const SLUG_TO_MODULE: Record<string, ModuleId> = {
  // CEX 15
  binance: "cex", okx: "cex", bybit: "cex", coinbase: "cex", kraken: "cex",
  upbit: "cex", bitget: "cex", kucoin: "cex", "gate-io": "cex", cwallet: "cex",
  mexc: "cex", htx: "cex", bingx: "cex", coinex: "cex", phemex: "cex",
  // DEX 13
  "1inch": "dex", pancakeswap: "dex", gmx: "dex", uniswap: "dex",
  hyperliquid: "dex", tokenpocket: "dex", imtoken: "dex", metamask: "dex",
  aster: "dex", dydx: "dex", jupiter: "dex", lighter: "dex", paradex: "dex",
  // Casino 15（模块 betting）
  shuffle: "betting", "bc-game": "betting", stake: "betting", betfury: "betting",
  rainbet: "betting", duelbits: "betting", gamdom: "betting", thrill: "betting",
  betpanda: "betting", cloudbet: "betting", dexsport: "betting", roobet: "betting",
  rollbit: "betting", sportsbet: "betting", fortunejack: "betting",
};

export const UPDATE_KINDS: readonly UpdateKind[] = ["official", "hot"];

export interface ValidUpdateItem {
  platformSlug: string;
  module: ModuleId;
  channel: UpdateChannel;
  accountHandle: string | null;
  kind: UpdateKind;
  title: string;
  summary: string | null;
  url: string;
  mediaUrl: string | null;
  publishedAt: string; // 归一化 ISO
  verified: boolean;
}

export interface ValidAccount {
  platformSlug: string;
  module: ModuleId;
  channel: UpdateChannel;
  handle: string;
  url: string;
  displayName: string | null;
  isOfficial: boolean;
  autoPublish: boolean;
  status: "active" | "paused";
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}
function isSlug(v: unknown): v is string {
  return typeof v === "string" && /^[a-z0-9][a-z0-9-]*$/.test(v);
}
/** 供后台单条新建/编辑路由复用的字段级校验（与批量校验同一规则）。 */
export function isHttpUrlString(v: unknown): v is string {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
export function isUpdateChannel(v: unknown): v is UpdateChannel {
  return typeof v === "string" && (UPDATE_CHANNELS as readonly string[]).includes(v);
}
export function isUpdateKind(v: unknown): v is UpdateKind {
  return v === "official" || v === "hot";
}
/**
 * 标题归一化（内容去重用）：NFKC → 小写 → 去标点/空白，只留字母与数字。
 * 尾部日期后缀保留（是事件身份的一部分，如 “- 2026-12-01” 与 “- 2026-12-09”
 * 是两个不同事件，见 Binance id 65 反例）。
 * 全角/半角、大小写、标点差异不影响判定（如 TG 摘要与公告页标题常差标点）。
 */
export function normalizeUpdateTitle(title: string): string {
  return title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * 内容去重时间窗：|Δt| ≤ 2 小时，或同日历日且一方为 UTC 午夜 00:00:00
 * （公告腿 publishedAt 常只有日期精度，如 HK 升级 239/201 相差 5 小时仍同组）。
 * 入参为 ISO 字符串；非法返回 false。
 */
export function isContentDuplicateWindow(existingAt: string, newAt: string): boolean {
  const a = new Date(existingAt).getTime();
  const b = new Date(newAt).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (Math.abs(a - b) <= 2 * 60 * 60 * 1000) return true;
  const da = new Date(a);
  const db = new Date(b);
  const sameDay =
    da.getUTCFullYear() === db.getUTCFullYear() &&
    da.getUTCMonth() === db.getUTCMonth() &&
    da.getUTCDate() === db.getUTCDate();
  if (!sameDay) return false;
  const isMidnight = (d: Date) =>
    d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  return isMidnight(da) || isMidnight(db);
}

/** 可解析的 ISO 日期 → 归一化 ISO 字符串；非法返回 null。 */
export function parsePublishedAt(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
/** 品牌 + 模块一致性错误信息；合法返回 null。 */
export function slugModuleError(slug: unknown, module: unknown): string | null {
  if (!isSlug(slug)) return "platformSlug 须为小写 slug";
  const expected = SLUG_TO_MODULE[slug];
  if (!expected) return `platformSlug '${slug}' 不在 43 家注册品牌内`;
  if (!isModuleId(module)) return "module 须为 betting / cex / dex";
  if (module !== expected) return `platformSlug '${slug}' 的模块为 ${expected}，与传入的 ${module} 不一致`;
  return null;
}
function isHttpUrl(v: unknown): v is string {
  return isHttpUrlString(v);
}
function isModuleId(v: unknown): v is ModuleId {
  return v === "betting" || v === "cex" || v === "dex";
}
function isChannel(v: unknown): v is UpdateChannel {
  return isUpdateChannel(v);
}

/** 品牌 + 模块一致性：slug 须在 43 家内，且 module 与注册模块一致。 */
function checkSlugModule(
  slug: unknown,
  module: unknown,
  label: string,
  errors: string[],
): { slug: string; module: ModuleId } | null {
  const err = slugModuleError(slug, module);
  if (err) {
    errors.push(`${label}：${err}`);
    return null;
  }
  return { slug: slug as string, module: module as ModuleId };
}

export interface UpdatesBatchValidation {
  ok: boolean;
  errors: string[];
  /** 归一化后的条目（已去重：同批次内 (platformSlug, url) 重复只留首条）。 */
  items: ValidUpdateItem[];
  /** 同批次内因 (platformSlug, url) 重复而丢弃的条数（导入时计入 skippedDuplicate）。 */
  duplicateInDoc: number;
}

/** 校验动态批次文档（§3.2 格式）。 */
export function validateUpdatesBatch(doc: unknown): UpdatesBatchValidation {
  const errors: string[] = [];
  if (!isRecord(doc)) return { ok: false, errors: ["文档须为 JSON 对象"], items: [], duplicateInDoc: 0 };
  if (!isNonEmptyString(doc.batch)) errors.push("batch 为必填非空字符串（如 20261201-14）");
  if (!Array.isArray(doc.items) || doc.items.length === 0) {
    errors.push("items 为必填非空数组");
    return { ok: false, errors, items: [], duplicateInDoc: 0 };
  }
  const items: ValidUpdateItem[] = [];
  const seen = new Set<string>();
  let duplicateInDoc = 0;
  doc.items.forEach((raw, i) => {
    const label = `items[${i + 1}]`;
    if (!isRecord(raw)) {
      errors.push(`${label}：须为对象`);
      return;
    }
    const sm = checkSlugModule(raw.platformSlug, raw.module, label, errors);
    if (!sm) return;
    if (!isChannel(raw.channel)) {
      errors.push(`${label}：channel 须在 ${UPDATE_CHANNELS.join(" / ")} 内`);
      return;
    }
    let kind: UpdateKind = "official";
    if (raw.kind !== undefined) {
      if (raw.kind === "official" || raw.kind === "hot") kind = raw.kind;
      else {
        errors.push(`${label}：kind 须为 official / hot`);
        return;
      }
    }
    if (!isNonEmptyString(raw.title)) {
      errors.push(`${label}：title 为必填非空字符串`);
      return;
    }
    if (!isHttpUrl(raw.url)) {
      errors.push(`${label}：url 须为 http(s) URL`);
      return;
    }
    if (raw.mediaUrl !== undefined && raw.mediaUrl !== null && !isHttpUrl(raw.mediaUrl)) {
      errors.push(`${label}：mediaUrl 须为 http(s) URL`);
      return;
    }
    const publishedAt = raw.publishedAt;
    const parsed = typeof publishedAt === "string" ? new Date(publishedAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      errors.push(`${label}：publishedAt 须为可解析的 ISO 日期`);
      return;
    }
    if (raw.verified !== undefined && typeof raw.verified !== "boolean") {
      errors.push(`${label}：verified 须为布尔值`);
      return;
    }
    if (
      raw.accountHandle !== undefined &&
      raw.accountHandle !== null &&
      !isNonEmptyString(raw.accountHandle)
    ) {
      errors.push(`${label}：accountHandle 须为非空字符串`);
      return;
    }
    const dedupKey = `${sm.slug}\n${String(raw.url).trim()}`;
    if (seen.has(dedupKey)) {
      duplicateInDoc += 1;
      return;
    }
    seen.add(dedupKey);
    items.push({
      platformSlug: sm.slug,
      module: sm.module,
      channel: raw.channel,
      accountHandle:
        raw.accountHandle === undefined || raw.accountHandle === null
          ? null
          : String(raw.accountHandle).trim(),
      kind,
      title: String(raw.title).trim(),
      summary:
        raw.summary === undefined || raw.summary === null
          ? null
          : String(raw.summary).trim() || null,
      url: String(raw.url).trim(),
      mediaUrl:
        raw.mediaUrl === undefined || raw.mediaUrl === null
          ? null
          : String(raw.mediaUrl).trim(),
      publishedAt: parsed.toISOString(),
      verified: raw.verified === true,
    });
  });
  return { ok: errors.length === 0, errors, items, duplicateInDoc };
}

export interface AccountsDocValidation {
  ok: boolean;
  errors: string[];
  /** 非致命提醒（不拒绝整批；如 Bitget 主号待核的降级）。 */
  warnings: string[];
  /** 归一化后的账号（已去重：同文档内 (slug, channel, handle) 重复只留末条）。 */
  accounts: ValidAccount[];
  duplicateInDoc: number;
}

/**
 * 校验官方账号登记文档（§3.1 accounts.json 格式）。
 * 导入注意事项（官方账号登记册 2026-12-01 核实）：
 *  - Coinbase 明确无 Telegram/Discord → 该行拒绝整批；
 *  - MetaMask 无 Telegram 客服 → 该行拒绝整批；
 *  - Binance discord.gg/binance 为重定向服务器勿用 → 该行拒绝整批；
 *  - Bitget X 主号 @bitget vs @bitgetglobal 待核 → 警告 + isOfficial 降为 false（不拒绝）。
 */
export function validateAccountsDoc(doc: unknown): AccountsDocValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(doc)) {
    return { ok: false, errors: ["文档须为 JSON 对象"], warnings, accounts: [], duplicateInDoc: 0 };
  }
  if (!Array.isArray(doc.accounts) || doc.accounts.length === 0) {
    errors.push("accounts 为必填非空数组");
    return { ok: false, errors, warnings, accounts: [], duplicateInDoc: 0 };
  }
  const byKey = new Map<string, ValidAccount>();
  let duplicateInDoc = 0;
  doc.accounts.forEach((raw, i) => {
    const label = `accounts[${i + 1}]`;
    if (!isRecord(raw)) {
      errors.push(`${label}：须为对象`);
      return;
    }
    const sm = checkSlugModule(raw.platformSlug, raw.module, label, errors);
    if (!sm) return;
    if (!isChannel(raw.channel)) {
      errors.push(`${label}：channel 须在 ${UPDATE_CHANNELS.join(" / ")} 内`);
      return;
    }
    if (!isNonEmptyString(raw.handle)) {
      errors.push(`${label}：handle 为必填非空字符串`);
      return;
    }
    if (!isHttpUrl(raw.url)) {
      errors.push(`${label}：url 须为 http(s) URL`);
      return;
    }
    if (
      raw.displayName !== undefined &&
      raw.displayName !== null &&
      typeof raw.displayName !== "string"
    ) {
      errors.push(`${label}：displayName 须为字符串`);
      return;
    }
    if (raw.isOfficial !== undefined && typeof raw.isOfficial !== "boolean") {
      errors.push(`${label}：isOfficial 须为布尔值`);
      return;
    }
    if (raw.autoPublish !== undefined && typeof raw.autoPublish !== "boolean") {
      errors.push(`${label}：autoPublish 须为布尔值`);
      return;
    }
    if (
      raw.status !== undefined &&
      raw.status !== "active" &&
      raw.status !== "paused"
    ) {
      errors.push(`${label}：status 须为 active / paused`);
      return;
    }
    const handle = String(raw.handle).trim();
    const channel = raw.channel as UpdateChannel;
    // —— 导入注意事项（登记册已核实，硬拒绝）——
    if (sm.slug === "coinbase" && (channel === "telegram" || channel === "discord")) {
      errors.push(
        `${label}：Coinbase 明确无 Telegram/Discord 官方账号（登记册已核实），该行拒绝`,
      );
      return;
    }
    if (sm.slug === "metamask" && channel === "telegram") {
      errors.push(`${label}：MetaMask 无 Telegram 客服账号，该行拒绝`);
      return;
    }
    if (
      sm.slug === "binance" &&
      channel === "discord" &&
      String(raw.url).includes("discord.gg/binance")
    ) {
      errors.push(
        `${label}：Binance discord.gg/binance 为重定向服务器，勿用；请用 discord.com/servers/binance-882554401154289665`,
      );
      return;
    }
    let isOfficial = raw.isOfficial === undefined ? true : raw.isOfficial;
    // —— Bitget X 主号待核：仅当 isOfficial 仍为 true 时警告 + 降级（不拒绝）——
    // 供料已把 @bitgetglobal 标为未核实（isOfficial=false）时不再重复提醒。
    if (
      sm.slug === "bitget" &&
      channel === "x" &&
      handle.replace(/^@/, "").toLowerCase() === "bitgetglobal" &&
      isOfficial === true
    ) {
      warnings.push(
        `${label}：Bitget X 主号 @bitget 与 @bitgetglobal 口径冲突待核，isOfficial 已降为 false`,
      );
      isOfficial = false;
    }
    const account: ValidAccount = {
      platformSlug: sm.slug,
      module: sm.module,
      channel,
      handle,
      url: String(raw.url).trim(),
      displayName:
        raw.displayName === undefined || raw.displayName === null
          ? null
          : String(raw.displayName).trim() || null,
      isOfficial,
      autoPublish: raw.autoPublish === undefined ? true : raw.autoPublish,
      status: raw.status === "paused" ? "paused" : "active",
    };
    const key = `${sm.slug}\n${channel}\n${handle}`;
    if (byKey.has(key)) duplicateInDoc += 1;
    byKey.set(key, account); // 同文档重复：末条为准（更正语义）
  });
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    accounts: [...byKey.values()],
    duplicateInDoc,
  };
}
