/**
 * JB8.ai — NAVER API HUB 直连适配器（ko 第一优先级）。
 *
 * 依据：实施细化方案 §5。官方直连 GET /v1/search/webkr.json（display=10，
 * start=1/11/21… 分页拉取至 depth）；排名由 start + 页内序号推导；
 * 无设备维度（task.device 仍记 desktop，报表标注不支持，不得伪造设备分排名）。
 *
 * 凭证（只放服务端环境变量，永不写进代码）：
 * - NAVER_CLIENT_ID / NAVER_CLIENT_SECRET（X-Naver-Client-Id / X-Naver-Client-Secret）。
 * 任一缺失 → 直接返回 not_connected，不发真实请求。
 *
 * G6-1 复核提醒：开户是否需要韩国本地身份/手机号、转付费价格与免费期
 * 结束时间须在首次真实调用前复核；开户受阻 → ko 排名改走 Bright Data
 * 免费额度内的 Naver 引擎，不阻塞。
 *
 * 不产生服务商侧任务 ID（同步接口），provider_ref 恒为空。
 */
import type { SeoAdapter, SerpResultItem } from "../types";
import {
  extractDomain,
  failedResult,
  getEnvCredential,
  notConnectedResult,
  preflightBlockReason,
  recordAdapterFailure,
  stripHtml,
} from "./index";

export const NAVER_API_BASE_URL = "https://openapi.naver.com";

export const naverAdapter: SeoAdapter = async (db, task, provider, fetchFn = fetch) => {
  const blocked = await preflightBlockReason(db, provider ?? null);
  if (blocked) return notConnectedResult(blocked);

  const clientId = getEnvCredential("NAVER_CLIENT_ID");
  const clientSecret = getEnvCredential("NAVER_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    return notConnectedResult("未配置 NAVER API HUB 凭证（NAVER_CLIENT_ID / NAVER_CLIENT_SECRET），未发请求");
  }

  const base = (provider?.api_base_url ?? "").trim() || NAVER_API_BASE_URL;
  const depth = Math.max(1, Math.min(100, task.depth || 10));
  const items: SerpResultItem[] = [];
  // Naver 无设备维度：device 字段仅记录，不参与请求（不得伪造设备分排名）。
  let start = 1;
  while (items.length < depth) {
    const url =
      `${base.replace(/\/$/, "")}/v1/search/webkr.json` +
      `?query=${encodeURIComponent(task.keyword)}&display=10&start=${start}`;
    let res: Response;
    try {
      res = await fetchFn(url, {
        method: "GET",
        headers: {
          "X-Naver-Client-Id": clientId,
          "X-Naver-Client-Secret": clientSecret,
        },
      });
    } catch (e) {
      const error = `NAVER API HUB 请求异常：${e instanceof Error ? e.message : "网络错误"}`;
      await recordAdapterFailure(db, provider, error);
      return failedResult(error);
    }
    if (!res.ok) {
      const error = `NAVER API HUB 返回 HTTP ${res.status}`;
      await recordAdapterFailure(db, provider, error);
      return failedResult(error);
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      const error = "NAVER API HUB 返回非 JSON";
      await recordAdapterFailure(db, provider, error);
      return failedResult(error);
    }
    const pageItems = (body as { items?: unknown })?.items;
    if (!Array.isArray(pageItems) || pageItems.length === 0) break;
    pageItems.forEach((r, i) => {
      if (items.length >= depth) return;
      const row = (r ?? {}) as { title?: unknown; link?: unknown; description?: unknown };
      const url2 = String(row.link ?? "");
      if (!url2) return;
      // 排名由 start + 页内序号推导（start 为 1 起始的本页首条序号）。
      items.push({
        position: start + i,
        domain: extractDomain(url2),
        url: url2,
        title: stripHtml(String(row.title ?? "")),
        description: stripHtml(String(row.description ?? "")),
        result_type: "organic",
        serp_features: "[]",
        is_jb8: extractDomain(url2) === "jb8.ai" || extractDomain(url2).endsWith(".jb8.ai"),
      });
    });
    if (pageItems.length < 10) break;
    start += 10;
  }

  if (items.length === 0) {
    return {
      status: "partial",
      items: [],
      result_count: 0,
      provider_ref: "",
      error: "NAVER API HUB 返回 0 条结果",
    };
  }
  return { status: "ok", items, result_count: items.length, provider_ref: "", error: "" };
};
