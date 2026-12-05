/**
 * JB8.ai 多链浏览器 — 21 链端点配置（D1 browser_chains 优先）与查询日志。
 *
 * 优先级：D1 `browser_chains`（有绑定时：rpc_urls / timeout_ms / cache_ttl_s /
 * status / data_source / rate_limit_per_min）> 内置公开默认值。迁移 067
 * 给 browser_chains 补了 data_source 与 rate_limit_per_min 两列，后台可改；
 * 值为 NULL/空时回落到本文件的代码配置（CHAIN_METAS.source /
 * RATE_LIMIT_PER_MIN），行为不变。067 未应用的旧库上新代码时，读路径
 * 分级回退到旧列查询（新字段走代码默认），不影响 rpc_urls 等既有配置。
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
import { CHAIN_IDS20, CHAIN_METAS, type ChainId20, type QueryType20 } from "./types";
import { ChainError } from "../blockchain/types";

export interface EndpointSet {
  /** 按尝试顺序的端点列表（REST base 或 JSON-RPC URL）。 */
  urls: string[];
  timeoutMs: number;
  cacheTtlS: number;
  status: string;
  configSource: "d1" | "default";
  /** 数据源人类可读名：D1 data_source 优先，NULL/空时用 CHAIN_METAS.source。 */
  dataSource: string;
  /** 限速（次/分钟）：D1 rate_limit_per_min 优先，NULL 时用 RATE_LIMIT_PER_MIN。 */
  rateLimitPerMin: number;
}

/** 数据源名称上限（后台可填，人类可读短名，如 "Blockstream"）。 */
export const CHAIN_DATA_SOURCE_MAX_LEN = 120;
/** 限速上下限（次/分钟）。 */
export const CHAIN_RATE_LIMIT_MIN = 1;
export const CHAIN_RATE_LIMIT_MAX = 1000;

/**
 * 读路径归一化 D1 存的数据源：空/非串 → 代码默认；超长截断（读不断）。
 * 写路径校验不在此：后台 API 收到超长值直接报 400（见 parseDataSourceValue）。
 */
export function resolveDataSource(stored: unknown, fallback: string): string {
  if (typeof stored !== "string") return fallback;
  const t = stored.trim();
  if (t.length === 0) return fallback;
  return t.length > CHAIN_DATA_SOURCE_MAX_LEN ? t.slice(0, CHAIN_DATA_SOURCE_MAX_LEN) : t;
}

/** 读路径归一化 D1 存的限速：非法/非正 → 代码默认；合法则钳制到 [1, 1000]。 */
export function resolveRateLimit(stored: unknown, fallback: number): number {
  if (typeof stored !== "number" || !Number.isFinite(stored)) return fallback;
  const n = Math.trunc(stored);
  if (n <= 0) return fallback;
  return Math.min(CHAIN_RATE_LIMIT_MAX, Math.max(CHAIN_RATE_LIMIT_MIN, n));
}

/**
 * 写路径校验数据源输入（非 null 值）：合法返回 trim 后的串（空串由调用方
 * 按“恢复代码默认”处理），非字符串返回 undefined（调用方报 400）。
 */
export function parseDataSourceValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim();
}

/**
 * 写路径校验限速输入（非 null 值）：合法返回钳制到 [1, 1000] 的整数，
 * 不合法返回 undefined（调用方报 400）。null 由调用方按“恢复代码默认”处理。
 */
export function parseRateLimitValue(value: unknown): number | undefined {
  let n: number;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "") n = Number(value);
  else return undefined;
  if (!Number.isFinite(n)) return undefined;
  return Math.min(CHAIN_RATE_LIMIT_MAX, Math.max(CHAIN_RATE_LIMIT_MIN, Math.trunc(n)));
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
  // 2026-12-02：NearBlocks v1 分页探针模式退役（page=2 返回 422），默认端点切 v3
  //（/v3/accounts/{account}/txns 固定返回最新 25 笔，分页参数均被忽略）。
  near: ["https://rpc.mainnet.near.org", "https://api.nearblocks.io/v3"],
  polkadot: ["https://rpc.polkadot.io", "https://polkadot-rpc.publicnode.com"],
  litecoin: ["https://litecoinspace.org/api"],
  dogecoin: ["https://api.blockcypher.com/v1/doge/main"],
  // 2026-12-02：xrplcluster.com（XRPL 官方集群 JSON-RPC，免 Key，curl 实测
  // 200）作第二 RPC 源；s2.ripple.com 仍首选。xrpscan.com 是 REST 非 RPC，
  // 不参与 xrplCall 候选（见 xrp.ts 过滤）。
  xrp: ["https://s2.ripple.com:51234", "https://xrplcluster.com", "https://api.xrpscan.com/api/v1"],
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
    dataSource: CHAIN_METAS[chain].source,
    rateLimitPerMin: RATE_LIMIT_PER_MIN[chain],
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

interface ChainRow {
  rpc_urls: string;
  status: string;
  timeout_ms: number;
  cache_ttl_s: number;
  data_source?: string | null;
  rate_limit_per_min?: number | null;
}

/**
 * 读某链的 D1 行：先按 067 后的列查；067 未应用的旧库上查新列会抛错，
 * 此时回退到旧列查询（数据源与限速走代码默认），不影响既有配置。
 * 表不存在等其它错误同样抛给调用方，由其回落到内置默认值。
 */
async function readChainRow(
  db: NonNullable<ReturnType<typeof getDb>>,
  chain: ChainId20,
): Promise<ChainRow | null> {
  try {
    return await db
      .prepare(
        "SELECT rpc_urls, status, timeout_ms, cache_ttl_s, data_source, rate_limit_per_min FROM browser_chains WHERE chain = ?",
      )
      .bind(chain)
      .first<ChainRow>();
  } catch {
    return await db
      .prepare(
        "SELECT rpc_urls, status, timeout_ms, cache_ttl_s FROM browser_chains WHERE chain = ?",
      )
      .bind(chain)
      .first<ChainRow>();
  }
}

/** D1 行 → EndpointSet（数据源与限速与 rpc_urls 无关：即使端点列表为空也按 D1 值走）。 */
function configFromRow(chain: ChainId20, row: ChainRow): EndpointSet {
  const dataSource = resolveDataSource(row.data_source, CHAIN_METAS[chain].source);
  const rateLimitPerMin = resolveRateLimit(row.rate_limit_per_min, RATE_LIMIT_PER_MIN[chain]);
  const urls = parseRpcUrls(row.rpc_urls);
  if (urls.length > 0) {
    return {
      urls: sanitizeUrls(chain, urls),
      timeoutMs:
        typeof row.timeout_ms === "number" && row.timeout_ms > 0 ? row.timeout_ms : 8000,
      cacheTtlS:
        typeof row.cache_ttl_s === "number" && row.cache_ttl_s > 0 ? row.cache_ttl_s : 30,
      status: row.status || "active",
      configSource: "d1",
      dataSource,
      rateLimitPerMin,
    };
  }
  return { ...defaultConfig(chain), status: row.status || "active", dataSource, rateLimitPerMin };
}

/** 读某链的端点配置：D1 优先，无 D1 / 无行 / 为空时回落到内置默认值。 */
export async function getChainConfig(chain: ChainId20): Promise<EndpointSet> {
  const hit = configCache.get(chain);
  if (hit && hit.expiresAt > Date.now()) return hit.config;
  let config = defaultConfig(chain);
  try {
    const db = getDb();
    if (db) {
      const row = await readChainRow(db, chain);
      if (row) config = configFromRow(chain, row);
    }
  } catch {
    config = defaultConfig(chain);
  }
  configCache.set(chain, { expiresAt: Date.now() + CONFIG_CACHE_TTL_MS, config });
  return config;
}

/**
 * 一次查全 21 链的 D1 配置（2026-12-02 后端审计 P1）：listChains20 原先
 * 每链各调一次 getChainConfig，冷 isolate 下 21 次 D1 读；改成一次全表
 * 查询，逐链回填 60 秒内存缓存，后续单链读直接命中内存。067 未应用的
 * 旧库回退旧列查询（与 readChainRow 同口径）；无 D1 / 无表时返回全默认。
 */
export async function getAllChainConfigs(): Promise<Record<ChainId20, EndpointSet>> {
  const out = {} as Record<ChainId20, EndpointSet>;
  for (const chain of CHAIN_IDS20) out[chain] = defaultConfig(chain);
  try {
    const db = getDb();
    if (!db) return out;
    let rows: (ChainRow & { chain: string })[];
    try {
      const res = await db
        .prepare(
          "SELECT chain, rpc_urls, status, timeout_ms, cache_ttl_s, data_source, rate_limit_per_min FROM browser_chains",
        )
        .all<ChainRow & { chain: string }>();
      rows = res.results;
    } catch {
      const res = await db
        .prepare("SELECT chain, rpc_urls, status, timeout_ms, cache_ttl_s FROM browser_chains")
        .all<ChainRow & { chain: string }>();
      rows = res.results;
    }
    for (const row of rows) {
      const chain = row.chain as ChainId20;
      if (!CHAIN_IDS20.includes(chain)) continue;
      const config = configFromRow(chain, row);
      out[chain] = config;
      configCache.set(chain, { expiresAt: Date.now() + CONFIG_CACHE_TTL_MS, config });
    }
  } catch {
    // 读不到全表时返回全默认（与单链读路径一致）。
  }
  return out;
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
      source: config.dataSource,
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
