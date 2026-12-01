/**
 * JB8.ai 多链浏览器 — 21 链端点配置（D1 browser_chains 优先）与查询日志。
 *
 * 优先级：D1 `browser_chains`（有绑定时：rpc_urls / timeout_ms / cache_ttl_s /
 * status）> 内置公开默认值。D1 表没有“速率限制”与“数据源名称”列，
 * 故速率限制与数据源名称以本文件的代码配置为准（见 RATE_LIMIT_PER_MIN
 * 与 CHAIN_METAS.source），后台 API 同样从这里读取展示；如需改动须改代码
 * 并重新部署，不得在 D1 里用非标准字段冒充。
 *
 * 注意（2026-11-25 实测）：
 * - rpc.ankr.com/* 公开端点现已要求 API key（未认证返回 Unauthorized），
 *   故默认列表里不再使用任何 ankr 公开端点。
 * - eth.llamarpc.com 已死（2026-11-25 线上实测：本机与 Workers 出口均返回
 *   HTTP 525），已从 ETH 列表移除，改用实测可用的 eth.drpc.org 与 1rpc.io/eth；
 *   ethereum.publicnode.com 保留在首位（23:19 线上实测可用）。
 * - publicnode.com 在本机出口偶发 Cloudflare 质询页，保留在列表中作备用，
 *   顺序上排在可直连节点之后；Workers 出口表现可能不同，以线上实测为准。
 * - BTC 多源回退（2026-11-26）：Blockstream 在 Workers 出口被限流/超时，适配器
 *   层按 Blockstream → Blockchair → blockchain.info 顺序回退（见 lib/chains/utxo.ts，
 *   余额口径差异故不用并行竞速）；D1 端点列表仍只含 Blockstream，回退源以代码
 *   常量为准（均免 key、无需注册）。LTC/DOGE 各只有单一数据源（接口形态不同，
 *   无法混用多 base 回退）：LTC 用 Litecoinspace，DOGE 用 BlockCypher。
 * - Avalanche 首选（2026-11-30 第二轮修复）：1rpc.io/avax/c 免费档额度已耗尽
 *   （Workers 出口实测 eth_blockNumber 返回 code -32001 "You've reached the
 *   usage limit for your current plan"，高度 7 次全暂无），首选改用
 *   avalanche.drpc.org；已种进 D1 browser_chains 的旧行（含 1rpc 首位）
 *   由下方 DEAD_HOST_REPLACEMENTS 在读时改写（不改库，与 tronscan 旧主机
 *   同一机制）；若日后配了 1rpc 付费计划，把该条改写删掉即可恢复。
 * - BTC B 轮根治（2026-11-28，见 docs/BTC_SOURCES_B_ROUND.md）：Esplora 兼容
 *   base 扩为三源——Blockstream → mempool.space → btcscan.org（均为独立运营方，
 *   同一路 Esplora 路径，本机实测三源创世地址余额一致 57.72 BTC 口径；mempool.emzy.de
 *   实测约 20 次调用后即 429，已排除）。三源之后仍按 Blockchair → blockchain.info
 *   回退。注意：D1 browser_chains 的 btc 行（如已存在）优先于此处默认值，
 *   上线后须在后台把该行 rpc_urls 同步改成三源，否则线上仍只走 Blockstream；
 *   新库种子见 lib/d1.ts（已同步三源）。
 */
import { getDb, newId } from "../d1";
import { CHAIN_METAS, type ChainId20, type QueryType20 } from "./types";
import { ChainError } from "../blockchain/types";

export interface EndpointSet {
  /** 按尝试顺序的端点列表（REST base 或 JSON-RPC URL）。 */
  urls: string[];
  timeoutMs: number;
  cacheTtlS: number;
  status: string;
  configSource: "d1" | "default";
}

export const DEFAULT_ENDPOINTS: Record<ChainId20, string[]> = {
  btc: ["https://blockstream.info/api", "https://mempool.space/api", "https://btcscan.org/api"],
  eth: ["https://ethereum.publicnode.com", "https://eth.drpc.org", "https://1rpc.io/eth"],
  // Tronscan 备用主机是 apilist.tronscanapi.com（api.tronscan.org 从本机出口
  // 连接失败；Tronscan 免费档限 3 RPS，本机 IP 已被限流 429，见 CHAIN_STATUS）。
  tron: ["https://api.trongrid.io", "https://apilist.tronscanapi.com"],
  bsc: ["https://bsc-dataseed.binance.org", "https://bsc.publicnode.com"],
  solana: [
    "https://solana.publicnode.com",
    "https://api.mainnet-beta.solana.com",
  ],
  ton: ["https://toncenter.com/api/v2", "https://tonapi.io/v2"],
  arbitrum: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one.publicnode.com"],
  optimism: ["https://optimism.publicnode.com", "https://mainnet.optimism.io"],
  polygon: ["https://polygon.publicnode.com", "https://polygon-rpc.com"],
  base: ["https://base.publicnode.com", "https://mainnet.base.org"],
  // 2026-11-30 第二轮修复：1rpc.io/avax/c 免费额度已耗尽（见文件头注释），
  // 首选改用 drpc；1rpc 留作末位故障转移（用户主动查询时才走到）。
  avalanche: ["https://avalanche.drpc.org", "https://api.avax.network/ext/bc/C/rpc", "https://1rpc.io/avax/c"],
  cosmos: ["https://cosmos-rest.publicnode.com", "https://rest.cosmos.directory/cosmoshub"],
  sui: ["https://graphql.mainnet.sui.io/graphql"],
  aptos: ["https://api.mainnet.aptoslabs.com/v1"],
  near: ["https://rpc.mainnet.near.org", "https://api.nearblocks.io/v1"],
  polkadot: ["https://rpc.polkadot.io", "https://polkadot-rpc.publicnode.com"],
  litecoin: ["https://litecoinspace.org/api"],
  dogecoin: ["https://api.blockcypher.com/v1/doge/main"],
  xrp: ["https://s2.ripple.com:51234", "https://api.xrpscan.com/api/v1"],
  cardano: ["https://api.koios.rest/api/v1"],
  stellar: ["https://horizon.stellar.org"],
};

/** 每链默认速率限制（次/分钟，服务端内存节流与后台展示用）。 */
export const RATE_LIMIT_PER_MIN: Record<ChainId20, number> = {
  btc: 60, eth: 60, tron: 60, bsc: 60, solana: 60, ton: 30,
  arbitrum: 60, optimism: 60, polygon: 60, base: 60, avalanche: 60,
  cosmos: 60, sui: 60, aptos: 60, near: 30, polkadot: 30,
  litecoin: 60, dogecoin: 30, xrp: 60, cardano: 30, stellar: 60,
};

/** 各链主数据源的人类可读说明（后台展示用，与 CHAIN_METAS.source 一致）。 */
export function chainSource(chain: ChainId20): string {
  return CHAIN_METAS[chain].source;
}

const CONFIG_CACHE_TTL_MS = 60_000;
const configCache = new Map<string, { expiresAt: number; config: EndpointSet }>();

/** 已知失效的主机 → 替代主机（D1 旧行可能仍存失效主机，见下）。 */
const DEAD_HOST_REPLACEMENTS: Array<[RegExp, string]> = [
  // api.tronscan.org 自 2026-11-25 起连接失败（见 docs/CHAIN_STATUS_V3.8.md
  // §3），Tronscan 真实 API 主机是 apilist.tronscanapi.com；D1 种子曾写入
  // 旧主机且 INSERT OR IGNORE 不更新旧行，故读配置时统一改写，旧行不改库。
  [/^https:\/\/api\.tronscan\.org(?=\/|$)/, "https://apilist.tronscanapi.com"],
  // 1rpc.io/avax/c 免费档额度已耗尽（2026-11-30 Workers 出口实测
  // code -32001），D1 browser_chains 的 avalanche 行首位仍是它；读时改写
  // 为 drpc，旧行不改库。日后配了 1rpc 付费计划时删掉本条即可恢复。
  [/^https:\/\/1rpc\.io\/avax\/c(?=\/|$)/, "https://avalanche.drpc.org"],
];

export function sanitizeUrls(chain: ChainId20, urls: string[]): string[] {
  const fixed = urls.map((u) => {
    let out = u;
    for (const [pattern, replacement] of DEAD_HOST_REPLACEMENTS) out = out.replace(pattern, replacement);
    return out;
  });
  const deduped = [...new Set(fixed)];
  if (deduped.length !== urls.length || deduped.some((u, i) => u !== urls[i])) {
    console.warn(`[jb8 chains] ${chain} 的 D1 端点含已知失效主机，已改写为替代主机（不改库）。`);
  }
  return deduped;
}

function defaultConfig(chain: ChainId20): EndpointSet {
  return {
    urls: [...DEFAULT_ENDPOINTS[chain]],
    timeoutMs: 8000,
    cacheTtlS: 30,
    status: "active",
    configSource: "default",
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

/** 读某链的端点配置：D1 优先，无 D1 / 无行 / 为空时回落到内置默认值。 */
export async function getChainConfig(chain: ChainId20): Promise<EndpointSet> {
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
            urls: sanitizeUrls(chain, urls),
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
    config = defaultConfig(chain);
  }
  configCache.set(chain, { expiresAt: Date.now() + CONFIG_CACHE_TTL_MS, config });
  return config;
}

/**
 * 取某链可用的端点列表（按尝试顺序）。链在 D1 被标记 disabled 时抛错，
 * 由调用方按 503 返回，不再尝试任何上游。
 */
export async function resolveEndpoints(chain: ChainId20): Promise<{
  urls: string[];
  timeoutMs: number;
}> {
  const config = await getChainConfig(chain);
  if (config.status === "disabled") {
    throw new ChainError(`该链暂不可用。`, {
      code: "CHAIN_DISABLED",
      status: 503,
      source: chainSource(chain),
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

/** 写 browser_query_logs（best-effort）：失败绝不阻塞查询。 */
export async function logQuery20(
  chain: ChainId20,
  type: QueryType20,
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
