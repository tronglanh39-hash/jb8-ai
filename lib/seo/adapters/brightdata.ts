/**
 * JB8.ai — Bright Data SERP 适配器（Google / Bing / Yahoo / DuckDuckGo）。
 *
 * 依据：实施细化方案 §5。免费额度 5,000 次/月（月用量约 3,120 次）；
 * 免费额度内主力 SERP 源；超额度即停，不自动转付费。
 *
 * 凭证（只放服务端环境变量，永不写进代码）：
 * - BRIGHTDATA_API_KEY：Bright Data API Token（Authorization: Bearer）。
 * - BRIGHTDATA_SERP_ZONE：SERP 专区名（Zone，账号侧配置，必填）。
 * 任一缺失 → 直接返回 not_connected，不发真实请求。
 *
 * 调用：POST https://api.brightdata.com/serp/req（zone + 目标搜索 URL，
 * format=json），同步返回 organic[]。429 指数退避（见 ./index fetchWithBackoff）。
 * G6-2 复核提醒：开户时在控制台逐项确认免费额度覆盖的引擎，某引擎不在
 * 免费额度内 → 该引擎组合标“未接入”，不挪用付费额度。
 *
 * 不产生服务商侧任务 ID（同步接口），provider_ref 恒为空。
 */
import type { SeoAdapter, SerpResultItem } from "../types";
import {
  extractDomain,
  failedResult,
  fetchWithBackoff,
  getEnvCredential,
  notConnectedResult,
  preflightBlockReason,
  recordAdapterFailure,
} from "./index";

export const BRIGHTDATA_API_URL = "https://api.brightdata.com/serp/req";

/** Bright Data 免费额度内覆盖的引擎（注册表只把这 4 个引擎指到本适配器）。 */
export const BRIGHTDATA_ENGINES = ["google", "bing", "yahoo", "duckduckgo"] as const;

function buildSearchUrl(engine: string, task: { keyword: string; location_code: string; language_code: string; depth: number }): string | null {
  const q = encodeURIComponent(task.keyword);
  const lang = encodeURIComponent(task.language_code || "en");
  const loc = encodeURIComponent(task.location_code || "global");
  const n = Math.max(1, Math.min(100, task.depth || 10));
  switch (engine) {
    case "google":
      return `https://www.google.com/search?q=${q}&hl=${lang}&gl=${loc}&num=${n}`;
    case "bing":
      return `https://www.bing.com/search?q=${q}&setlang=${lang}&cc=${loc}&count=${n}`;
    case "yahoo":
      return `https://search.yahoo.com/search?p=${q}&ei=UTF-8&n=${n}`;
    case "duckduckgo":
      return `https://html.duckduckgo.com/html/?q=${q}&kl=${loc}-${lang}`;
    default:
      return null;
  }
}

function toStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === "string" ? x : (x as { query?: string; title?: string } | null)?.query ?? (x as { title?: string } | null)?.title ?? ""))
    .map((s) => String(s).trim())
    .filter(Boolean);
}

export const brightdataAdapter: SeoAdapter = async (db, task, provider, fetchFn = fetch) => {
  const blocked = await preflightBlockReason(db, provider ?? null);
  if (blocked) return notConnectedResult(blocked);

  const apiKey = getEnvCredential("BRIGHTDATA_API_KEY");
  const zone = getEnvCredential("BRIGHTDATA_SERP_ZONE");
  if (!apiKey || !zone) {
    return notConnectedResult("未配置 Bright Data 凭证（BRIGHTDATA_API_KEY / BRIGHTDATA_SERP_ZONE），未发请求");
  }

  const searchUrl = buildSearchUrl(task.engine, task);
  if (!searchUrl) {
    return failedResult(`Bright Data 适配器不支持引擎 ${task.engine}`);
  }

  let res: Response;
  try {
    res = await fetchWithBackoff(fetchFn, BRIGHTDATA_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ zone, url: searchUrl, format: "json" }),
    });
  } catch (e) {
    const error = `Bright Data 请求异常：${e instanceof Error ? e.message : "网络错误"}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  if (!res.ok) {
    const error = `Bright Data 返回 HTTP ${res.status}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    const error = "Bright Data 返回非 JSON";
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  const organic = (body as { organic?: unknown })?.organic;
  if (!Array.isArray(organic)) {
    const error = "Bright Data 返回结构异常（无 organic 数组）";
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }

  const items: SerpResultItem[] = organic
    .slice(0, Math.max(1, task.depth || 10))
    .map((r, i) => {
      const row = (r ?? {}) as { title?: unknown; link?: unknown; url?: unknown; description?: unknown; rank?: unknown };
      const url = String(row.link ?? row.url ?? "");
      const rank = typeof row.rank === "number" && row.rank >= 1 ? row.rank : i + 1;
      return {
        position: rank,
        domain: extractDomain(url),
        url,
        title: String(row.title ?? ""),
        description: String(row.description ?? ""),
        result_type: "organic",
        serp_features: "[]",
        is_jb8: extractDomain(url) === "jb8.ai" || extractDomain(url).endsWith(".jb8.ai"),
      };
    })
    .filter((it) => it.url !== "");

  if (items.length === 0) {
    return {
      status: "partial",
      items: [],
      result_count: 0,
      provider_ref: "",
      error: "Bright Data 返回 0 条自然结果",
    };
  }
  return {
    status: "ok",
    items,
    result_count: items.length,
    provider_ref: "",
    error: "",
    related_searches: toStringArray((body as { related_searches?: unknown }).related_searches),
    people_also_ask: toStringArray((body as { people_also_ask?: unknown }).people_also_ask),
  };
};
