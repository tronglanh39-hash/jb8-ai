/**
 * 区块链浏览器 — 多链并行探测（服务端专用）。
 *
 * 用途：输入格式对应多条链时（如 0x40 地址对应 7 条 EVM 链），并行问每条
 * 链“这个地址/哈希在你这里有没有数据”，每条链 3 秒超时，超时不影响其余链。
 *
 * 探测是“轻量存在性检查”，不是完整查询：EVM 只问余额 + nonce，UTXO 问
 * 地址端点，TRON/Solana 等各走一条最便宜的存在性调用；完整详情仍由结果页
 * 的 queryChain20 负责。链配置（端点、数据源、限速）优先读 D1 browser_chains
 * （lib/chains/config.ts，迁移 067 补的 data_source / rate_limit_per_min；
 * 未应用时回落代码默认，与链配置 lane 互不干扰，本模块只读不写）。
 *
 * 限流与缓存（需求 8）：同一输入 45 秒内存缓存；每链每分钟探测次数不超过
 * 其 rateLimitPerMin；每 IP 每分钟最多 30 次探测请求。
 */
import { getChainConfig, type EndpointSet } from "./config";
import { getChainAdapter20 } from "./index";
import { blake2_128, decodeSystemAccount, ss58DecodeToPubkey, twox128 } from "./substrate";
import type { AddressInfo20, ChainId20, QueryType20 } from "./types";

/** 单链探测超时（需求 3：每条链超时 3 秒）。 */
export const PROBE_TIMEOUT_MS = 3000;
/** 同一输入的探测结果缓存（需求 8：30–60 秒，取中间 45 秒）。 */
export const PROBE_CACHE_TTL_MS = 45_000;
/** 每 IP 每分钟探测请求上限（需求 8：接口限流）。 */
export const PROBE_IP_LIMIT_PER_MIN = 30;

export type ProbeStatus =
  | "found"
  | "not_found"
  | "timeout"
  | "error"
  | "skipped"
  | "disabled";

export interface ProbeChainResult {
  chain: ChainId20;
  status: ProbeStatus;
  latencyMs: number;
  /** 人类可读备注（超时/限流/停用原因，不含敏感信息）。 */
  detail?: string;
}

export interface ProbeOutcome {
  q: string;
  type: QueryType20;
  chains: ChainId20[];
  results: ProbeChainResult[];
  found: ChainId20[];
  timedOut: ChainId20[];
  skipped: ChainId20[];
  cached: boolean;
}

/* ------------------------------------------------------------------ */
/* 限流（内存滑动窗口，按自然分钟切分）                                  */
/* ------------------------------------------------------------------ */

interface MinuteBucket {
  windowStart: number;
  count: number;
}

const chainBuckets = new Map<ChainId20, MinuteBucket>();
const ipBuckets = new Map<string, MinuteBucket>();

function takeFromBucket(
  buckets: Map<string, MinuteBucket>,
  key: string,
  limit: number,
): boolean {
  const now = Date.now();
  const windowStart = Math.floor(now / 60_000) * 60_000;
  const b = buckets.get(key);
  if (!b || b.windowStart !== windowStart) {
    buckets.set(key, { windowStart, count: 1 });
    return true;
  }
  if (b.count >= limit) return false;
  b.count += 1;
  return true;
}

/** 每链探测预算：本分钟已用次数是否超过该链 rateLimitPerMin。 */
export function chainProbeAllowed(chain: ChainId20, limitPerMin: number): boolean {
  return takeFromBucket(chainBuckets as Map<string, MinuteBucket>, chain, Math.max(1, limitPerMin));
}

/** 每 IP 探测请求上限。 */
export function ipProbeAllowed(ip: string): boolean {
  return takeFromBucket(ipBuckets, ip || "unknown", PROBE_IP_LIMIT_PER_MIN);
}

/** 仅供测试：清空限流桶。 */
export function resetProbeRateLimits(): void {
  chainBuckets.clear();
  ipBuckets.clear();
}

/* ------------------------------------------------------------------ */
/* 缓存（同一输入 45 秒）                                                */
/* ------------------------------------------------------------------ */

const probeCache = new Map<string, { expiresAt: number; outcome: ProbeOutcome }>();

export function probeCacheKey(q: string, type: QueryType20): string {
  return `${type}:${q}`;
}

export function getCachedProbe(q: string, type: QueryType20): ProbeOutcome | null {
  const hit = probeCache.get(probeCacheKey(q, type));
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    probeCache.delete(probeCacheKey(q, type));
    return null;
  }
  return { ...hit.outcome, cached: true };
}

function setCachedProbe(outcome: ProbeOutcome): void {
  probeCache.set(probeCacheKey(outcome.q, outcome.type), {
    expiresAt: Date.now() + PROBE_CACHE_TTL_MS,
    outcome,
  });
}

/** 仅供测试：清空探测缓存。 */
export function resetProbeCache(): void {
  probeCache.clear();
}

/* ------------------------------------------------------------------ */
/* 带超时的 fetch 小工具                                                 */
/* ------------------------------------------------------------------ */

interface FetchJsonResult {
  status: number;
  json: unknown;
}

async function fetchJsonTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<FetchJsonResult> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function rpcPostTimeout(
  url: string,
  method: string,
  params: unknown[],
  timeoutMs: number,
): Promise<unknown> {
  const { status, json } = await fetchJsonTimeout(
    url,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "jb8-probe", method, params }),
    },
    timeoutMs,
  );
  if (status !== 200) throw new Error(`RPC HTTP ${status}`);
  const body = json as { result?: unknown; error?: { message?: string; code?: number } } | null;
  if (!body || typeof body !== "object") throw new Error("RPC 返回非 JSON 对象");
  if (body.error) throw new Error(`RPC 错误：${body.error.message ?? body.error.code ?? method}`);
  return body.result ?? null;
}

function hexToBigInt(value: unknown): bigint | null {
  if (typeof value !== "string") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

/** 3 秒竞速：超时返回 timeout 结果，不抛错（超时不影响其他链）。 */
async function withProbeTimeout(
  chain: ChainId20,
  work: () => Promise<ProbeStatus>,
): Promise<ProbeChainResult> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const status = await Promise.race([
      work(),
      new Promise<ProbeStatus>((resolve) => {
        timer = setTimeout(() => resolve("timeout"), PROBE_TIMEOUT_MS);
      }),
    ]);
    return { chain, status, latencyMs: Date.now() - started };
  } catch (e) {
    // 超时分两路：竞速定时器先到 → 上面已 resolve("timeout")；fetch 自身
    // 的 AbortSignal.timeout(3000) 先到 → fetch 抛 TimeoutError，同样记
    // timeout（不是 error），超时链只影响自己，不影响其他链。
    const err = e instanceof Error ? e : new Error(String(e));
    const isTimeout =
      err.name === "TimeoutError" || /aborted|timeout|timed out/i.test(err.message);
    return {
      chain,
      status: isTimeout ? "timeout" : "error",
      latencyMs: Date.now() - started,
      detail: isTimeout ? undefined : err.message.slice(0, 120),
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* 地址“有数据”判定（适配器完整查询结果用）                              */
/* ------------------------------------------------------------------ */

/**
 * 地址在某链“有数据”⟺ 余额非零，或有交易，或有代币余额。余额与交易
 * 均为零的地址在该链无活动，不算命中（否则 EVM 的任意地址都会在 7 条
 * 链上“命中”，探测失去意义）。
 */
export function addressHasActivity(info: AddressInfo20): boolean {
  if (info.balanceRaw !== "0" && info.balanceRaw !== "" && info.balanceRaw !== null) return true;
  if ((info.txCount ?? 0) > 0) return true;
  if (info.txs.length > 0) return true;
  if (info.tokens.length > 0) return true;
  return false;
}

/* ------------------------------------------------------------------ */
/* 单链地址轻量探测                                                       */
/* ------------------------------------------------------------------ */

const EVM_CHAINS: ChainId20[] = ["eth", "bsc", "arbitrum", "optimism", "polygon", "base", "avalanche"];

async function probeEvmAddress(base: string, q: string): Promise<ProbeStatus> {
  const [balance, nonce] = await Promise.all([
    rpcPostTimeout(base, "eth_getBalance", [q, "latest"], PROBE_TIMEOUT_MS),
    rpcPostTimeout(base, "eth_getTransactionCount", [q, "latest"], PROBE_TIMEOUT_MS),
  ]);
  const b = hexToBigInt(balance);
  const n = hexToBigInt(nonce);
  if (b === null || n === null) return "error";
  return b > BigInt(0) || n > BigInt(0) ? "found" : "not_found";
}

async function probeEsploraAddress(base: string, q: string): Promise<ProbeStatus> {
  // Blockstream / mempool.space / Litecoinspace：从未用过的地址返回 404。
  const { status } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/address/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "error";
}

async function probeDogecoinAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status, json } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/addrs/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 404) return "not_found";
  if (status !== 200) return "error";
  const body = json as { n_tx?: number; final_balance?: number } | null;
  if (!body || typeof body !== "object") return "error";
  return (body.n_tx ?? 0) > 0 || (body.final_balance ?? 0) > 0 ? "found" : "not_found";
}

async function probeTronAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status, json } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/v1/accounts/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 404) return "not_found";
  if (status !== 200) return "error";
  const body = json as { data?: unknown[] } | null;
  return body && Array.isArray(body.data) && body.data.length > 0 ? "found" : "not_found";
}

async function probeSolanaAddress(base: string, q: string): Promise<ProbeStatus> {
  const value = await rpcPostTimeout(base, "getAccountInfo", [q, { encoding: "base64" }], PROBE_TIMEOUT_MS);
  const body = value as { value?: unknown } | null;
  return body && body.value !== null && body.value !== undefined ? "found" : "not_found";
}

async function probeTonAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status, json } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/getAddressInformation?address=${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status !== 200) return "error";
  const body = json as { ok?: boolean; result?: { state?: string; balance?: string } } | null;
  if (!body?.ok || !body.result) return "not_found";
  // 未初始化账户 state=uninitialized、余额 0：链上无活动。
  return body.result.state === "uninitialized" ? "not_found" : "found";
}

async function probeCosmosAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/cosmos/auth/v1beta1/accounts/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "error";
}

async function probeSuiAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status, json } = await fetchJsonTimeout(
    base,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "query($a: SuiAddress!) { address(address: $a) { address } }",
        variables: { a: q },
      }),
    },
    PROBE_TIMEOUT_MS,
  );
  if (status !== 200) return "error";
  const body = json as { data?: { address?: { address?: string } | null }; errors?: unknown[] } | null;
  if (body?.errors?.length) return "not_found";
  return body?.data?.address ? "found" : "not_found";
}

async function probeAptosAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/v1/accounts/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "error";
}

async function probeNearAddress(base: string, q: string): Promise<ProbeStatus> {
  try {
    await rpcPostTimeout(
      base,
      "query",
      [{ request_type: "view_account", account_id: q, finality: "final" }],
      PROBE_TIMEOUT_MS,
    );
    return "found";
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    // 账户不存在是 RPC 错误（does not exist），按未找到处理。
    if (/does not exist|not found|unknown account/i.test(msg)) return "not_found";
    return "error";
  }
}

async function probePolkadotAddress(base: string, q: string): Promise<ProbeStatus> {
  let pubkey: Buffer;
  try {
    pubkey = ss58DecodeToPubkey(q);
  } catch {
    return "not_found";
  }
  const key =
    "0x" +
    Buffer.concat([twox128("System"), twox128("Account"), blake2_128(pubkey), pubkey]).toString("hex");
  const storage = await rpcPostTimeout(base, "state_getStorage", [key], PROBE_TIMEOUT_MS);
  if (storage === null || storage === undefined) return "not_found";
  try {
    const account = decodeSystemAccount(storage as string);
    return account.free > BigInt(0) || account.nonce > 0 ? "found" : "not_found";
  } catch {
    return "error";
  }
}

async function probeXrpAddress(config: EndpointSet, q: string): Promise<ProbeStatus> {
  // 首选 JSON-RPC（s2.ripple.com:51234）；失败时走 XRPSCAN REST。
  const [rpcBase, restBase] = config.urls;
  try {
    await rpcPostTimeout(
      rpcBase,
      "account_info",
      [{ account: q, strict: true, ledger_index: "validated" }],
      PROBE_TIMEOUT_MS,
    );
    return "found";
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/actNotFound/i.test(msg)) return "not_found";
  }
  if (!restBase) return "error";
  const { status } = await fetchJsonTimeout(
    `${restBase.replace(/\/$/, "")}/account/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "error";
}

async function probeCardanoAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status, json } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/address_info?_address=${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status !== 200) return "error";
  return Array.isArray(json) && json.length > 0 ? "found" : "not_found";
}

async function probeStellarAddress(base: string, q: string): Promise<ProbeStatus> {
  const { status } = await fetchJsonTimeout(
    `${base.replace(/\/$/, "")}/accounts/${encodeURIComponent(q)}`,
    {},
    PROBE_TIMEOUT_MS,
  );
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "error";
}

/**
 * 单链地址轻量探测。config 由调用方传入（已含 D1 优先的端点与限速）。
 * 只用首选端点（maxAttempts=1 语义）：探测失败不做故障转移，超时即
 * 记 timeout，不阻塞其他链。
 */
export async function probeAddressOnChain(
  chain: ChainId20,
  q: string,
  config: EndpointSet,
): Promise<ProbeChainResult> {
  return withProbeTimeout(chain, async () => {
    const base = config.urls[0];
    if (!base) return "error";
    if (EVM_CHAINS.includes(chain)) return probeEvmAddress(base, q);
    switch (chain) {
      case "btc":
      case "litecoin":
        return probeEsploraAddress(base, q);
      case "dogecoin":
        return probeDogecoinAddress(base, q);
      case "tron":
        return probeTronAddress(base, q);
      case "solana":
        return probeSolanaAddress(base, q);
      case "ton":
        return probeTonAddress(base, q);
      case "cosmos":
        return probeCosmosAddress(base, q);
      case "sui":
        return probeSuiAddress(base, q);
      case "aptos":
        return probeAptosAddress(base, q);
      case "near":
        return probeNearAddress(base, q);
      case "polkadot":
        return probePolkadotAddress(base, q);
      case "xrp":
        return probeXrpAddress(config, q);
      case "cardano":
        return probeCardanoAddress(base, q);
      case "stellar":
        return probeStellarAddress(base, q);
      default:
        return "error";
    }
  });
}

/* ------------------------------------------------------------------ */
/* 交易 / 代币探测（复用适配器，3 秒竞速）                               */
/* ------------------------------------------------------------------ */

export async function probeTxOnChain(chain: ChainId20, q: string): Promise<ProbeChainResult> {
  return withProbeTimeout(chain, async () => {
    const adapter = getChainAdapter20(chain);
    try {
      await adapter.getTx(q);
      return "found";
    } catch (e) {
      const code = (e as { code?: string })?.code;
      const status = (e as { status?: number })?.status;
      if (code === "NOT_FOUND" || status === 404) return "not_found";
      throw e;
    }
  });
}

export async function probeTokenOnChain(chain: ChainId20, q: string): Promise<ProbeChainResult> {
  return withProbeTimeout(chain, async () => {
    const adapter = getChainAdapter20(chain);
    try {
      await adapter.getToken(q);
      return "found";
    } catch (e) {
      const code = (e as { code?: string })?.code;
      const status = (e as { status?: number })?.status;
      if (code === "NOT_FOUND" || status === 404) return "not_found";
      throw e;
    }
  });
}

/* ------------------------------------------------------------------ */
/* 并行探测入口                                                          */
/* ------------------------------------------------------------------ */

/**
 * 单链探测（含停用/限流前置检查）。probeChains 与 probeChainsStreaming
 * 共用：停用链与超限链直接返回，不发上游请求。
 */
export async function probeOneChain(
  chain: ChainId20,
  q: string,
  type: QueryType20,
): Promise<ProbeChainResult> {
  try {
    const config = await getChainConfig(chain);
    if (config.status === "disabled") {
      return { chain, status: "disabled", latencyMs: 0, detail: "该链暂不可用" };
    }
    if (!chainProbeAllowed(chain, config.rateLimitPerMin)) {
      return { chain, status: "skipped", latencyMs: 0, detail: "该链本分钟探测已达上限" };
    }
    if (type === "address") return probeAddressOnChain(chain, q, config);
    if (type === "tx") return probeTxOnChain(chain, q);
    if (type === "token") return probeTokenOnChain(chain, q);
    return { chain, status: "error", latencyMs: 0, detail: "不支持的探测类型" };
  } catch (e) {
    return {
      chain,
      status: "error",
      latencyMs: 0,
      detail: e instanceof Error ? e.message.slice(0, 120) : "探测失败",
    };
  }
}

function summarizeOutcome(
  q: string,
  type: QueryType20,
  chains: ChainId20[],
  results: ProbeChainResult[],
  cached: boolean,
): ProbeOutcome {
  return {
    q,
    type,
    chains,
    results,
    found: results.filter((r) => r.status === "found").map((r) => r.chain),
    timedOut: results.filter((r) => r.status === "timeout").map((r) => r.chain),
    skipped: results.filter((r) => r.status === "skipped" || r.status === "disabled").map((r) => r.chain),
    cached,
  };
}

/**
 * 并行探测多条链。先查 45 秒缓存；缓存未命中时各链并行探测（每链 3 秒
 * 超时、各自独立），结果写入缓存。停用链与超限链直接记 skipped/disabled，
 * 不发上游请求。
 */
export async function probeChains(
  q: string,
  type: QueryType20,
  chains: ChainId20[],
): Promise<ProbeOutcome> {
  const cached = getCachedProbe(q, type);
  if (cached) return cached;
  const results: ProbeChainResult[] = await Promise.all(
    chains.map((chain) => probeOneChain(chain, q, type)),
  );
  const outcome = summarizeOutcome(q, type, chains, results, false);
  setCachedProbe(outcome);
  return outcome;
}

/**
 * 流式并行探测：与 probeChains 同一套逻辑，但每条链出结果时立即回调
 * onResult（供 SSE“先返回的先展示”）；全部 settled 后写缓存并回调 onDone。
 * 缓存命中时直接按缓存顺序回调，不发上游请求。
 */
export async function probeChainsStreaming(
  q: string,
  type: QueryType20,
  chains: ChainId20[],
  onResult: (r: ProbeChainResult) => void,
): Promise<ProbeOutcome> {
  const cached = getCachedProbe(q, type);
  if (cached) {
    for (const r of cached.results) onResult(r);
    return cached;
  }
  const results: ProbeChainResult[] = [];
  await Promise.all(
    chains.map(async (chain) => {
      const r = await probeOneChain(chain, q, type);
      results.push(r);
      onResult(r);
    }),
  );
  // 按 chains 传入顺序整理结果（回调顺序为先返回先到）。
  results.sort((a, b) => chains.indexOf(a.chain) - chains.indexOf(b.chain));
  const outcome = summarizeOutcome(q, type, chains, results, false);
  setCachedProbe(outcome);
  return outcome;
}
