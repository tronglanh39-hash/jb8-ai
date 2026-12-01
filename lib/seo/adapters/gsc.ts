/**
 * JB8.ai — Google Search Console 适配器（仅自有站校准）。
 *
 * 依据：实施细化方案 §5。服务账号 JWT 换 access token 后调
 * searchAnalytics.query（dimensions=query+page，取最近 28 天、截止 3 天前，
 * 因 GSC 数据延迟 2–3 天）；返回自有站各 query/page 的平均位置。
 * 仅校准：不产生竞品排名，result_type 记 'gsc_calibration'。
 *
 * 凭证（只放服务端环境变量，永不写进代码）：
 * - GSC_SERVICE_ACCOUNT_JSON：服务账号 JSON 全文（含 client_email / private_key）。
 * - GSC_SITE_URL（可选，默认 https://jb8.ai/）：Search Console 中的站点。
 * 未配置 → 直接返回 not_connected，不发真实请求。
 *
 * JWT 用 WebCrypto（RS256）签名，无额外依赖；access token 只存内存，
 * 永不写入 provider_ref / 快照 / 日志。
 */
import type { SeoAdapter, SerpResultItem } from "../types";
import {
  extractDomain,
  failedResult,
  getEnvCredential,
  notConnectedResult,
  preflightBlockReason,
  recordAdapterFailure,
} from "./index";

const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const GSC_TOKEN_URL = "https://oauth2.googleapis.com/token";

function base64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function serviceAccountAccessToken(
  clientEmail: string,
  privateKeyPem: string,
  fetchFn: typeof fetch,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64Url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: clientEmail,
        scope: GSC_SCOPE,
        aud: GSC_TOKEN_URL,
        exp: now + 3600,
        iat: now,
      }),
    ),
  );
  const unsigned = `${header}.${claims}`;
  const key = await globalThis.crypto.subtle.importKey(
    "pkcs8",
    pemToDer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await globalThis.crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${base64Url(new Uint8Array(sig))}`;
  const res = await fetchFn(GSC_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }).toString(),
  });
  if (!res.ok) throw new Error(`GSC 换 token 返回 HTTP ${res.status}`);
  const body = (await res.json()) as { access_token?: unknown };
  if (typeof body.access_token !== "string" || !body.access_token) {
    throw new Error("GSC 换 token 未返回 access_token");
  }
  return body.access_token;
}

function isoDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

export const gscAdapter: SeoAdapter = async (db, task, provider, fetchFn = fetch) => {
  const blocked = await preflightBlockReason(db, provider ?? null);
  if (blocked) return notConnectedResult(blocked);

  const saJson = getEnvCredential("GSC_SERVICE_ACCOUNT_JSON");
  if (!saJson) {
    return notConnectedResult("未配置 GSC 服务账号凭证（GSC_SERVICE_ACCOUNT_JSON），未发请求");
  }
  let clientEmail = "";
  let privateKey = "";
  try {
    const parsed = JSON.parse(saJson) as { client_email?: unknown; private_key?: unknown };
    clientEmail = String(parsed.client_email ?? "");
    privateKey = String(parsed.private_key ?? "");
  } catch {
    return failedResult("GSC 服务账号 JSON 解析失败");
  }
  if (!clientEmail || !privateKey) {
    return notConnectedResult("GSC 服务账号 JSON 缺少 client_email / private_key，未发请求");
  }
  const siteUrl = getEnvCredential("GSC_SITE_URL") || "https://jb8.ai/";

  let token: string;
  try {
    token = await serviceAccountAccessToken(clientEmail, privateKey, fetchFn);
  } catch (e) {
    const error = `GSC 服务账号鉴权失败：${e instanceof Error ? e.message : "未知错误"}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }

  // GSC 延迟 2–3 天：取截止 3 天前的最近 28 天。
  const endDate = isoDateDaysAgo(3);
  const startDate = isoDateDaysAgo(30);
  let res: Response;
  try {
    res = await fetchFn(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions: ["query", "page"],
          rowLimit: Math.max(1, Math.min(100, task.depth || 10)),
        }),
      },
    );
  } catch (e) {
    const error = `GSC 请求异常：${e instanceof Error ? e.message : "网络错误"}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  if (!res.ok) {
    const error = `GSC 返回 HTTP ${res.status}`;
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    const error = "GSC 返回非 JSON";
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  const rows = (body as { rows?: unknown })?.rows;
  if (!Array.isArray(rows)) {
    const error = "GSC 返回结构异常（无 rows 数组）";
    await recordAdapterFailure(db, provider, error);
    return failedResult(error);
  }
  const items: SerpResultItem[] = [];
  for (const r of rows) {
    const row = (r ?? {}) as { keys?: unknown; position?: unknown };
    const keys = Array.isArray(row.keys) ? row.keys : [];
    const page = String(keys[1] ?? "");
    const query = String(keys[0] ?? "");
    const pos = typeof row.position === "number" ? Math.max(1, Math.round(row.position)) : 0;
    if (!page || pos < 1) continue;
    items.push({
      position: pos,
      domain: extractDomain(page),
      url: page,
      title: query,
      description: "",
      result_type: "gsc_calibration",
      serp_features: "[]",
      is_jb8: extractDomain(page) === "jb8.ai" || extractDomain(page).endsWith(".jb8.ai"),
    });
  }
  if (items.length === 0) {
    return {
      status: "partial",
      items: [],
      result_count: 0,
      provider_ref: "",
      error: "GSC 返回 0 条校准行（可能无数据或延迟未到）",
    };
  }
  return { status: "ok", items, result_count: items.length, provider_ref: "", error: "" };
};
