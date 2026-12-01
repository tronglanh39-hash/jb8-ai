/**
 * JB8.ai — SEO 适配器注册表 + 共享 helper（migration-061，Step 3）。
 *
 * 依据：~/workspace/data-files/seo-impl-20261201/SEO_IMPL_SPEC_20261201.md §5。
 *
 * 引擎 → 适配器：
 * - google / bing / yahoo / duckduckgo → Bright Data（免费额度内主力 SERP 源）
 * - naver → NAVER API HUB 直连（ko 第一优先级）
 * - yahoo_jp / yandex / 未知引擎 → 无适配器（一期未接入 / 二期），返回
 *   not_connected，永不抛错、永不伪造快照行。
 *
 * GSC / Bing Webmaster 不参与引擎映射：两者只做自有站校准（平均位置），
 * 不产生竞品排名；由快照/校准调用方直接 import 对应适配器。
 *
 * 护栏（复用 lib/seo/providers.ts 已有逻辑，不另造一套）：
 * - 无凭证（服务端环境变量未配置）→ not_connected，不发真实请求。
 * - 服务商 status='failed'（连续失败 3 次自动停用）→ 不再调用，须人工复核后手动恢复。
 * - 月调用达免费额度 100%（getQuotaState().stop）→ 停非核心快照，不发请求；
 *   80% 告警由管理端读 getQuotaState() 展示，适配器不拦截（只返回真实结果）。
 * - 超额度不得自动转付费、不得自动切换 provider。
 * - 失败记账走 providers.recordCall(ok:false, calls:0)——只累计连续失败次数
 *   触发自动停用；成功路径的用量/成本记账仍由 lib/seo/snapshots.ts 负责，
 *   适配器不重复记账（避免一日汇总 double count）。
 *
 * 循环依赖说明：本文件 import 各适配器，各适配器 import 本文件的共享
 * helper（notConnectedResult / fetchWithBackoff / extractDomain 等）。
 * 循环只在模块顶层绑定层面存在，helper 仅在适配器函数被调用时才执行，
 * 此时本模块已初始化完成；ESM 活绑定下安全。
 */
import { getProvider, getQuotaState, recordCall } from "../providers";
import type {
  SeoAdapter,
  SeoProviderId,
  SeoProviderRow,
  SerpResult,
} from "../types";
import { brightdataAdapter } from "./brightdata";
import { naverAdapter } from "./naver";
import type { D1Like } from "@/lib/d1";

/* ---------------- 共享 helper（各适配器复用） ---------------- */

/** 无凭证 / 未接入的标准返回：无快照行、无 provider_ref。 */
export function notConnectedResult(error: string): SerpResult {
  return { status: "not_connected", items: [], result_count: 0, provider_ref: "", error };
}

/** 真实调用失败的标准返回（HTTP 错误 / 返回结构异常 / 凭证交换失败等）。 */
export function failedResult(error: string): SerpResult {
  return { status: "failed", items: [], result_count: 0, provider_ref: "", error };
}

/** 读服务端环境变量凭证（去空白；未配置返回 ""，调用方据此判 not_connected）。 */
export function getEnvCredential(name: string): string {
  return (process.env[name] ?? "").trim();
}

/** 从结果 URL 提取域名；解析失败返回 ""（不抛错）。 */
export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** 去 HTML 标签（如 Naver 返回的 <b> 高亮）并解常见转义。 */
export function stripHtml(s: string): string {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

export interface FetchWithBackoffOpts {
  /** 总尝试次数（含首次），默认 3。 */
  maxAttempts?: number;
  /** 指数退避基数（毫秒），第 n 次等待 baseDelayMs * 2^n，默认 1000。 */
  baseDelayMs?: number;
  /** 退避等待函数（单测注入假计时，避免真实等待）。 */
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 只对 429 做指数退避的 fetch（Bright Data / Bing Webmaster 速率上限）。
 * - 命中 429：按 Retry-After（秒，上限 30s）或 baseDelayMs * 2^attempt 等待后重试；
 * - 其它状态码 / 网络异常：立即返回/抛错，不重试（不浪费免费额度）。
 * 耗尽重试仍为 429 时返回最后一次 Response，由调用方判 failed。
 */
export async function fetchWithBackoff(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  opts: FetchWithBackoffOpts = {},
): Promise<Response> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const baseDelayMs = opts.baseDelayMs ?? 1000;
  const sleep = opts.sleep ?? defaultSleep;
  let last: Response | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await fetchFn(url, init);
    if (res.status !== 429) return res;
    last = res;
    if (attempt === maxAttempts - 1) break;
    const retryAfter = res.headers.get("retry-after");
    const secs = retryAfter ? Number.parseInt(retryAfter, 10) : Number.NaN;
    const delay = Number.isFinite(secs)
      ? Math.min(Math.max(secs, 0) * 1000, 30000)
      : baseDelayMs * 2 ** attempt;
    await sleep(delay);
  }
  // 不可达分支兜底（maxAttempts >= 1 且循环内必有一次 fetch）。
  return last as Response;
}

/**
 * 失败记账（复用 providers.recordCall）：连续失败 3 次自动 status='failed'。
 * 只在真实调用失败后调用；记账本身失败不得掩盖适配器结果，故内部吞错。
 */
export async function recordAdapterFailure(
  db: D1Like,
  provider: SeoProviderRow,
  error: string,
): Promise<void> {
  try {
    await recordCall(db, {
      providerId: provider.id,
      calls: 0,
      costUsd: 0,
      providerRef: "",
      ok: false,
      error,
    });
  } catch {
    // 记账失败不影响本次快照结果（用量表缺失等基建问题由部署检查发现）。
  }
}

/**
 * 调用前护栏（供各真实适配器复用）：
 * - provider 为 null → 未接入；
 * - status='failed' → 已自动停用（连续失败 3 次），须人工复核后手动恢复；
 * - 免费额度 100% 用尽 → 停非核心快照，不发请求。
 * 返回 null 表示放行；返回字符串表示拦截原因（适配器据此返回 not_connected）。
 * 额度查询本身失败时拦截（fail-closed：额度未知时不花额度）。
 */
export async function preflightBlockReason(
  db: D1Like,
  provider: SeoProviderRow | null,
): Promise<string | null> {
  if (!provider) return "未接入：无服务商配置行";
  if (provider.status === "failed") {
    return "服务商已自动停用（连续失败 3 次），须人工复核后手动恢复";
  }
  try {
    const quota = await getQuotaState(db, provider.id);
    if (quota && quota.stop) {
      return `免费额度已用完（本月 ${quota.used}/${quota.quota} 次），已停非核心快照；超额度不自动转付费`;
    }
  } catch {
    return "额度状态查询失败，未发请求";
  }
  return null;
}

/* ---------------- 引擎 → 服务商映射 ---------------- */

/** 各引擎的主服务商（读 seo_providers 表取行；切换只改配置行，不改代码）。 */
export const ENGINE_PRIMARY_PROVIDER: Record<string, SeoProviderId> = {
  google: "brightdata",
  bing: "brightdata",
  yahoo: "brightdata",
  duckduckgo: "brightdata",
  naver: "naver_api_hub",
};

/** 备用服务商：仅 naver 有（API HUB 开户受阻时改走 Bright Data 免费额度内的 Naver 引擎）。 */
export const ENGINE_FALLBACK_PROVIDER: Record<string, SeoProviderId> = {
  naver: "brightdata",
};

/**
 * 读 seo_providers 表取某引擎的主/备用服务商行（适配器层不直连固定服务商）。
 * 行不存在返回 null（不编造）；调用方按 null 判 not_connected。
 */
export async function resolveProviderForEngine(
  db: D1Like,
  engine: string,
): Promise<{ primary: SeoProviderRow | null; fallback: SeoProviderRow | null }> {
  const primaryId = ENGINE_PRIMARY_PROVIDER[engine];
  const fallbackId = ENGINE_FALLBACK_PROVIDER[engine];
  const primary = primaryId ? await getProvider(db, primaryId) : null;
  const fallback = fallbackId ? await getProvider(db, fallbackId) : null;
  return { primary, fallback };
}

/* ---------------- 注册表 ---------------- */

/** 未接入引擎的桩适配器：直接返回 not_connected，永不抛错、不发请求。 */
export const notConnectedAdapter: SeoAdapter = async () => {
  return notConnectedResult("未接入：一期未接入该引擎（yahoo_jp / yandex / 未知引擎）");
};

const ENGINE_ADAPTERS: Record<string, SeoAdapter> = {
  google: brightdataAdapter,
  bing: brightdataAdapter,
  yahoo: brightdataAdapter,
  duckduckgo: brightdataAdapter,
  naver: naverAdapter,
};

/**
 * 引擎 → 适配器。未知引擎 / 一期未接入引擎返回 not_connected 桩，
 * 永不返回 null、永不抛错（调用方无适配器时同样得到 not_connected）。
 */
export function resolveAdapter(engine: string): SeoAdapter {
  return ENGINE_ADAPTERS[engine] ?? notConnectedAdapter;
}
