/**
 * JB8.ai 多链浏览器 — 链配置（D1 browser_chains 优先）与查询日志。
 *
 * 优先级（见 docs/CHAIN_API.md）：
 *   1. D1 `browser_chains`（有绑定时）：rpc_urls / timeout_ms / cache_ttl_s / status。
 *   2. 无 D1 绑定时：服务端环境变量（ETH_RPC_URL / BSC_RPC_URL /
 *      SOLANA_RPC_URL / TRONGRID 固定端点）或内置公开默认值。
 * 配置读取失败（无绑定、表不存在等）时静默回落到默认值，绝不阻塞查询。
 *
 * 查询日志：每次 queryChain 调用都 best-effort 写一行
 * browser_query_logs（只存 query 的 SHA-256，不存原始查询内容）；
 * 写日志失败绝不破坏查询本身。
 */
import { getDb, newId } from "../d1";
import { ChainError, type ChainId, type QueryType } from "./types";

export const DEFAULT_RPC_URLS: Record<ChainId, string[]> = {
  // BTC（B 轮 2026-11-28）：三源均为 Esplora 兼容 base，可直接进 fallback
  // 列表。旧 5 链适配器（lib/blockchain/btc.ts）已废弃，线上走
  // lib/chains/utxo.ts（同样三源 + Blockchair + blockchain.info），此处
  // 仅与新链路保持一致。实测见 docs/BTC_SOURCES_B_ROUND.md。
  btc: ["https://blockstream.info/api", "https://mempool.space/api", "https://btcscan.org/api"],
  eth: ["https://ethereum.publicnode.com", "https://rpc.ankr.com/eth"],
  tron: ["https://api.trongrid.io", "https://api.tronscan.org"],
  bsc: ["https://bsc-dataseed.binance.org", "https://bsc.publicnode.com"],
  solana: [
    "https://solana.publicnode.com",
    "https://rpc.ankr.com/solana",
    "https://api.mainnet-beta.solana.com",
  ],
};

/** 各链单值环境变量覆盖（无 D1 时生效，排在默认列表首位）。 */
const ENV_RPC_URL: Record<ChainId, string | undefined> = {
  btc: undefined,
  eth: process.env.ETH_RPC_URL,
  tron: undefined,
  bsc: process.env.BSC_RPC_URL,
  solana: process.env.SOLANA_RPC_URL,
};

export interface ChainRpcConfig {
  chain: ChainId;
  urls: string[];
  timeoutMs: number;
  cacheTtlS: number;
  status: string;
  /** 配置来源：d1 | env | default（展示与排障用，不含任何密钥）。 */
  configSource: "d1" | "env" | "default";
}

const CONFIG_CACHE_TTL_MS = 60_000;
const configCache = new Map<string, { expiresAt: number; config: ChainRpcConfig }>();

function defaultConfig(chain: ChainId): ChainRpcConfig {
  const envUrl = ENV_RPC_URL[chain];
  const urls = envUrl
    ? [envUrl, ...DEFAULT_RPC_URLS[chain].filter((u) => u !== envUrl)]
    : [...DEFAULT_RPC_URLS[chain]];
  return {
    chain,
    urls,
    timeoutMs: 8000,
    cacheTtlS: 30,
    status: "active",
    configSource: envUrl ? "env" : "default",
  };
}

function parseRpcUrls(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((u): u is string => typeof u === "string" && u.startsWith("http"));
  } catch {
    return [];
  }
}

/**
 * 读某链的 RPC 配置：D1 优先，无 D1 / 无行 / 为空时回落到环境变量或默认值。
 * 结果在内存缓存 60 秒（后台改配置后最多 60 秒生效）。
 */
export async function getChainRpcConfig(chain: ChainId): Promise<ChainRpcConfig> {
  const hit = configCache.get(chain);
  if (hit && hit.expiresAt > Date.now()) return hit.config;
  let config = defaultConfig(chain);
  try {
    const db = getDb();
    if (db) {
      const row = await db
        .prepare(
          "SELECT rpc_urls, status, timeout_ms, cache_ttl_s FROM browser_chains WHERE chain = ?",
        )
        .bind(chain)
        .first<{
          rpc_urls: string;
          status: string;
          timeout_ms: number;
          cache_ttl_s: number;
        }>();
      if (row) {
        const urls = parseRpcUrls(row.rpc_urls);
        if (urls.length > 0) {
          config = {
            chain,
            urls,
            timeoutMs:
              typeof row.timeout_ms === "number" && row.timeout_ms > 0 ? row.timeout_ms : 8000,
            cacheTtlS:
              typeof row.cache_ttl_s === "number" && row.cache_ttl_s > 0 ? row.cache_ttl_s : 30,
            status: row.status || "active",
            configSource: "d1",
          };
        } else {
          config = { ...defaultConfig(chain), status: row.status || "active" };
        }
      }
    }
  } catch {
    // D1 不可用时静默回落默认值（getDb 本身已在无绑定时返回 null）。
    config = defaultConfig(chain);
  }
  configCache.set(chain, { expiresAt: Date.now() + CONFIG_CACHE_TTL_MS, config });
  return config;
}

/**
 * 取某链可用的 RPC 端点列表（按尝试顺序）。链在 D1 被标记 disabled 时抛错，
 * 由调用方按 503 返回，不再尝试任何上游。
 */
export async function resolveRpcUrls(chain: ChainId): Promise<{
  urls: string[];
  timeoutMs: number;
}> {
  const config = await getChainRpcConfig(chain);
  if (config.status === "disabled") {
    throw new ChainError(`该链已在后台停用：${chain}`, {
      code: "CHAIN_DISABLED",
      status: 503,
      chain,
    });
  }
  return { urls: config.urls, timeoutMs: config.timeoutMs };
}

/** 查询内容的 SHA-256（日志只存哈希，不存原始地址/哈希原文）。 */
export async function hashQuery(value: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(value),
    );
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    let h = 0;
    for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0;
    return `fnv_${(h >>> 0).toString(16)}`;
  }
}

/**
 * 写 browser_query_logs（best-effort）：无 D1 绑定或写入失败时静默跳过，
 * 绝不抛错、绝不阻塞查询。status 为 'ok' | 'error'。
 */
export async function logBrowserQuery(
  chain: ChainId,
  type: QueryType,
  value: string,
  status: "ok" | "error",
  latencyMs: number,
  source: string,
): Promise<void> {
  try {
    const db = getDb();
    if (!db) return;
    const queryHash = await hashQuery(`${chain}:${type}:${value}`);
    await db
      .prepare(
        "INSERT INTO browser_query_logs (id, chain, query_type, query_hash, status, latency_ms, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(newId("qlog"), chain, type, queryHash, status, Math.round(latencyMs), source)
      .run();
  } catch {
    // 写日志失败不得破坏查询。
  }
}
