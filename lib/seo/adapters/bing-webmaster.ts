/**
 * JB8.ai — Bing Webmaster Tools 适配器（仅自有站校准）。
 *
 * 依据：实施细化方案 §5。调 GetQueryStats（关键词级点击/展示/平均位置）
 * 与 GetPageStats（页面级同口径），速率上限实测 429 退避（见 ./index
 * fetchWithBackoff）。仅校准：不产生竞品排名，result_type 分别记
 * 'bing_query' / 'bing_page'。
 *
 * 凭证（只放服务端环境变量，永不写进代码）：
 * - BING_WEBMASTER_API_KEY：Bing Webmaster API key（?apikey=）。
 * - BING_WEBMASTER_SITE_URL（可选，默认 https://jb8.ai/）：Webmaster 中的站点。
 * 未配置 → 直接返回 not_connected，不发真实请求。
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

export const BING_WEBMASTER_API_BASE_URL = "https://ssl.bing.com/webmaster/api.svc/json";

interface BingStatRow {
  Query?: unknown;
  Page?: unknown;
  Clicks?: unknown;
  Impressions?: unknown;
  AvgClickPosition?: unknown;
  AvgImpressionPosition?: unknown;
}

async function bingGet(
  fetchFn: typeof fetch,
  base: string,
  method: string,
  apiKey: string,
  siteUrl: string,
): Promise<unknown> {
  const url =
    `${base.replace(/\/$/, "")}/${method}` +
    `?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;
  const res = await fetchWithBackoff(fetchFn, url, { method: "GET" });
  if (!res.ok) throw new Error(`Bing Webmaster ${method} 返回 HTTP ${res.status}`);
  return res.json();
}

export const bingWebmasterAdapter: SeoAdapter = async (db, task, provider, fetchFn = fetch) => {
  const blocked = await preflightBlockReason(db, provider ?? null);
  if (blocked) return notConnectedResult(blocked);

  const apiKey = getEnvCredential("BING_WEBMASTER_API_KEY");
  if (!apiKey) {
    return notConnectedResult("未配置 Bing Webmaster 凭证（BING_WEBMASTER_API_KEY），未发请求");
  }
  const siteUrl = getEnvCredential("BING_WEBMASTER_SITE_URL") || "https://jb8.ai/";
  const base = (provider?.api_base_url ?? "").trim() || BING_WEBMASTER_API_BASE_URL;
  const depth = Math.max(1, Math.min(100, task.depth || 10));

  let queryRows: unknown;
  let pageRows: unknown;
  try {
    queryRows = await bingGet(fetchFn, base, "GetQueryStats", apiKey, siteUrl);
    pageRows = await bingGet(fetchFn, base, "GetPageStats", apiKey, siteUrl);
  } catch (e) {
    const error = `Bing Webmaster 请求异常：${e instanceof Error ? e.message : "网络错误"}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }

  const items: SerpResultItem[] = [];
  const pushRows = (rows: unknown, resultType: "bing_query" | "bing_page") => {
    const list = (rows as { d?: unknown })?.d;
    if (!Array.isArray(list)) return;
    for (const r of list) {
      if (items.length >= depth) return;
      const row = (r ?? {}) as BingStatRow;
      const posRaw =
        typeof row.AvgClickPosition === "number"
          ? row.AvgClickPosition
          : typeof row.AvgImpressionPosition === "number"
            ? row.AvgImpressionPosition
            : 0;
      const pos = Math.max(1, Math.round(posRaw));
      if (!posRaw || pos < 1) continue;
      const label = String(row.Query ?? row.Page ?? "");
      if (!label) continue;
      items.push({
        position: pos,
        domain: extractDomain(siteUrl),
        url: resultType === "bing_page" ? label : siteUrl,
        title: label,
        description: "",
        result_type: resultType,
        serp_features: "[]",
        is_jb8: extractDomain(siteUrl) === "jb8.ai" || extractDomain(siteUrl).endsWith(".jb8.ai"),
      });
    }
  };
  pushRows(queryRows, "bing_query");
  pushRows(pageRows, "bing_page");

  if (items.length === 0) {
    return {
      status: "partial",
      items: [],
      result_count: 0,
      provider_ref: "",
      error: "Bing Webmaster 返回 0 条校准行（可能无数据）",
    };
  }
  return { status: "ok", items, result_count: items.length, provider_ref: "", error: "" };
};
