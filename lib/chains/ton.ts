/**
 * TON 适配器 — 数据源：TON Center v2（免 Key）+ TonAPI v2（免 Key，Jetton 与交易详情）。
 *
 * - 余额：toncenter getAddressInformation。
 * - 交易列表：toncenter getTransactions（limit 10/页，lt+hash 游标逐页走，
 *   P2-B 真实分页：多取 1 行作 hasMore 探针；总数上游不提供，txCount 为 null）。
 * - 交易详情：TonAPI /blockchain/transactions/{hash}（toncenter 无按哈希直查接口）。
 * - Jetton 余额：TonAPI /accounts/{address}/jettons（免 Key 实测可用）。
 * - 区块：toncenter getBlockHeader（masterchain seqno）首选，失败时 TonAPI
 *   /v2/blockchain/blocks/{id} 兜底（2026-11-30 第三轮修复，见下方节流注释）；
 *   交易数 toncenter 不直接提供，为 null，TonAPI 返回 tx_quantity 为真实值。
 * - 高度：toncenter getMasterchainInfo 首选，失败时 TonAPI
 *   /v2/blockchain/masterchain-head 兜底（同轮修复）。
 *
 * 第四轮修复（2026-11-30，staging a3b4c8a8 ?chain=ton 仍 0/5 出满 6 区块、
 * TON 高度仅 2/9——先诊断后修复）：
 * 诊断（临时 Worker jb8-ton-diag-20261130 从 Workers 出口实测 21 轮，
 * 2026-11-30 20:43–20:50 CST，诊断后删除）：toncenter v2 高度 5/21
 * （429 {"ok":false,"result":"Ratelimit exceed","code":429}）；TonAPI
 * 0/21——匿名档日流量已耗尽（"rate limit: anonymous tier daily traffic
 * is spent, resets at UTC midnight"，2026-12-01 00:00 UTC / 08:00 CST
 * 重置）；toncenter v3 masterchainInfo 1/8、v3 /blocks 1/8、v2 区块头
 * 1/4；TonAPI 区块元组 0/4、blocks 列表 404。429 均在 ~95–550ms 内
 * 快速返回，不是 12s 竞速/超时问题；两源在本机 VM（不同出口 IP）均
 * 健康，证实是共享 Workers 出口 IP 的限流，不是上游宕机。第三源已
 * 排查：Blockchair 无 TON（404）、dton.io 为付费 LiteServer 无免费
 * REST、tonviewer/tonscan/ton.cx/tonhub 猜测路径 404/不可达——无可用
 * 第三匿名源，不编造端点。
 * 修法（按证据）：
 * 1) 可观测性：tonFetchJson 每次失败记 console.warn（源、kind、状态/
 *    错误、耗时），与 lib/blockchain/http.ts 的 fallback 助手同风格；
 *    只记源与状态，不记任何用户数据（路径只含 seqno）。
 * 2) 高度三源循环 [v2 getMasterchainInfo, TonAPI masterchain-head,
 *    v3 /masterchainInfo]（v2 与 v3 桶部分独立：诊断轮次中 v2 失败+v3
 *    成功、v2 成功+v3 失败均出现过）；顺序保持 v2 → TonAPI → v3，
 *    使 TonAPI 仍为第二次尝试，第三轮测试的锁定行为不变。
 * 3) 区块批量路径：v3 GET /blocks?workchain=-1&shard=-9223372036854775808
 *    &limit=10&sort=desc 一次返回最新 10 块（实测：seqno/gen_utime 字符串/
 *    tx_count/root_hash/file_hash；注意 seqno 是精确过滤器，带
 *    seqno=X&limit=6 只返回该 1 块，故批量只能取最新 N 块；limit 取 10
 *    而不是 6——v2 高度与 v3 窗口的 tip 可差 3–5 块，2026-11-30 探针
 *    第 3 轮因此 5/6，多取 4 块仍是同一次调用）。首页 ?chain=ton 传
 *    bulkBlocks 时 6 个并行 getBlock 共享一次批量调用（模块级 in-flight
 *    去重）+ 区块缓存（区块不可变，cap 32）；批量未命中（tip 前进导致
 *    请求高度已不在最新 10 块内）时单块兜底封顶 1 次 toncenter v2。
 *    批量重试封顶 4 次。非批量查询保持第三轮的 [v2, TonAPI] 交替。
 * 4) 高度缓存 30s（仅首页：opts.allowStaleHeight 才启用，用户主动查询
 *    仍实时）；queryChain20 已有 30s 入口缓存，高度缓存命中时同批 6
 *    高度走入口缓存，热渲染 0 上游调用。
 * 5) 429 退避由 1000ms 收至 500ms（同宿主节流已保证 ≥1.05s 间隔，
 *    6 次尝试仍在调用方 12s 竞速内：高度约 5.4s、批量约 6.8s）。
 * 6) 可选 API Key 透传（无 Key 时匿名，与现有一致；遵循 BLOCKCHAIR_API_KEY
 *    等既有模式）：TONCENTER_API_KEY → toncenter v2/v3 的 X-API-Key；
 *    TONAPI_API_KEY → TonAPI 的 Authorization: Bearer。Key 由用户自行
 *    配置（免费档，见 Telegram @tonapibot），这是匿名限流的根本解：
 *    匿名调用从共享出口 IP 计约 22% 成功率，再多重试也只能把单次冷
 *    渲染成功率推到约 1/3，无法做到每次 6/6。
 * 扇出预算（ton 首页冷渲染，Workers 单次调用上限 50）：健康约 29 次
 * （高度 25 + 批量区块 1 + 报价 3）；最坏约 43 次（高度 30：TON 6 次
 * + 区块 10：批量 4 次 + 6 单块兜底各 1 次 + 报价 3）。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits, toIso } from "../blockchain/http";
import { attachPrices } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TokenBalance,
  type TxInfo20,
  type TxSummary,
} from "./types";

const TONCENTER = "TON Center";
const TONAPI = "TonAPI";

/** toncenter v3 基础地址（批量取块 + 高度第三源）。 */
const TONCENTER_V3 = "https://toncenter.com/api/v3";
const MASTERCHAIN_SHARD = "-9223372036854775808";

/** 第四轮：可选 API Key（无 Key 时匿名，与现有一致）。toncenter 与
 * TonAPI 的免费 Key 均由 Telegram @tonapibot 发放，由用户自行配置；
 * 匿名调用从共享 Workers 出口 IP 计约 22% 成功率，Key 是根本解。 */
function toncenterApiKey(): string | undefined {
  return process.env.TONCENTER_API_KEY?.trim() || undefined;
}
function tonapiApiKey(): string | undefined {
  return process.env.TONAPI_API_KEY?.trim() || undefined;
}

/** 高度短缓存（仅首页 allowStaleHeight 时启用，TTL 30s，与入口缓存一致）。 */
const HEIGHT_CACHE_TTL_MS = 30000;
let heightCache: { height: number; expiresAt: number } | null = null;

/** 区块缓存（区块不可变，无 TTL，cap 32 FIFO）+ 批量调用 in-flight 去重
 * （同一渲染的 6 个并行 getBlock 共享一次 v3 /blocks 调用；取数后即清，
 * 下一渲染重新取最新 6 块，跨渲染命中由 blockCache 承担）。 */
const BLOCK_CACHE_MAX = 32;
const blockCache = new Map<number, BlockInfo20>();
let bulkInflight: Promise<Map<number, BlockInfo20>> | null = null;
/** 批量重试封顶 4 次（扇出预算：高度最坏 30 + 批量 4 + 单块兜底 6 + 报价 3 = 43 < 50）。 */
const BULK_MAX_ATTEMPTS = 4;
/** 429 退避 500ms（同宿主节流已保证 ≥1.05s 间隔；第三轮的 1000ms 会把
 * 6 次尝试推到 12s 竞速边缘）。 */
const RATE_LIMIT_BACKOFF_MS = 500;

interface TonAddressInfo {
  ok: boolean;
  result: {
    balance: string;
    last_transaction_id?: { lt?: string; hash?: string };
    block_id?: { seqno?: number };
  };
}

interface TonTxMsg {
  value?: string;
  source?: string;
  destination?: string;
}

interface TonTx {
  utime: number;
  transaction_id?: { lt?: string; hash?: string };
  in_msg?: TonTxMsg;
  out_msgs?: TonTxMsg[];
  account?: string;
}

interface TonTxsResponse {
  ok: boolean;
  result: TonTx[];
}

interface TonMasterchainInfo {
  ok: boolean;
  result: { last: { seqno: number } };
}

interface TonBlockHeader {
  ok: boolean;
  result: {
    id?: { seqno?: number; workchain?: number; shard?: string };
    gen_utime?: number;
    version?: number;
  };
}

interface TonApiTx {
  hash: string;
  lt: number;
  account: { address: string };
  success: boolean;
  utime: number;
  in_msg?: { value?: string; source?: { address?: string }; destination?: { address?: string } };
  out_msgs?: { value?: string; source?: { address?: string }; destination?: { address?: string } }[];
  total_fees?: string;
}

interface TonApiJettons {
  balances: {
    balance: string;
    jetton: { name?: string; symbol?: string; decimals?: number };
    wallet_address?: { address?: string };
  }[];
}

async function toncenterGet<T>(path: string, maxAttempts?: number): Promise<{ data: T; tried: number; base: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("ton");
  const base = urls.find((u) => u.includes("toncenter")) ?? urls[0];
  // toncenter 免费档限流 1 req/s，遇 429 退避 1 秒重试（最多 2 次）。
  // maxAttempts=1（首页批量取数）时不重试：单次调用子请求上限 50。
  const limit = Math.max(1, maxAttempts ?? 3);
  let lastError: unknown = null;
  for (let attempt = 0; attempt < limit; attempt++) {
    try {
      const data = await fetchJsonWithTimeout<T>(`${base}${path}`, {
        chain: "ton" as never,
        source: TONCENTER,
        timeoutMs,
      });
      return { data, tried: attempt + 1, base };
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes("429") && attempt < limit - 1) {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

/** TonAPI 区块响应（/v2/blockchain/blocks/{id} 与 /v2/blockchain/masterchain-head
 * 共用形态，2026-11-30 实测）：seqno / shard / workchain_id / gen_utime /
 * tx_quantity / root_hash / file_hash。注意字段名与 toncenter 不同：
 * workchain 叫 workchain_id、区块时间叫 gen_utime、无 utime 字段；
 * 区块 id 用元组格式 (-1,8000000000000000,seqno)，冒号格式会被 400 拒绝
 * （"input does not match format"，实测）。masterchain-head 返回同一形态的
 * 最新主链区块，seqno 即最新高度。 */
interface TonApiBlock {
  seqno?: number;
  shard?: string;
  workchain_id?: number;
  gen_utime?: number;
  tx_quantity?: number;
  root_hash?: string;
  file_hash?: string;
  version?: number;
}

/** toncenter v3 /blocks 响应（2026-11-30 实测）：blocks 数组含 seqno /
 * gen_utime（字符串，unix 秒）/ tx_count / workchain / shard /
 * root_hash / file_hash；count 为总数。注意 seqno 是精确过滤器：
 * seqno=X&limit=6 只返回该 1 块，批量只能取最新 6 块（不带 seqno）。 */
interface ToncenterV3Block {
  seqno?: number;
  gen_utime?: string;
  tx_count?: number;
  workchain?: number;
  shard?: string;
  root_hash?: string;
  file_hash?: string;
  version?: number;
}
interface ToncenterV3BlocksResponse {
  blocks?: ToncenterV3Block[];
  count?: number;
}

/** toncenter v3 /masterchainInfo 响应（2026-11-30 实测）：顶层 seqno 即
 * 最新主链高度（last_known_block_id.seqno 同值）。 */
interface ToncenterV3MasterchainInfo {
  seqno?: number;
  last_known_block_id?: { seqno?: number; workchain?: number; shard?: string };
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** TON 上游限流节流（2026-11-30 第三轮修复）：toncenter 与 TonAPI 免费档
 * 均为 1 req/s。首页 6 个区块查询并行突发会把共享 Workers 出口 IP 打进
 * 429（staging ?chain=ton 3 次 0 次出满 6 区块；本机 VM 突发全 200，属
 * Workers 出口特有的限流，本地无法复现，按防御性设计）。两宿主各一条
 * 队列（限流按宿主独立计），同一宿主的调用以 ≥1.05s 间隔串行；模块级
 * 状态在同一 isolate 内跨调用共享。仅区块/高度路径走本节流（getAddress
 * 的交易分页本就串行，不加等待）。 */
const TON_THROTTLE_MS = 1050;
function makeTonThrottle(): () => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  let lastStartAt = 0;
  return () => {
    const run = queue.then(async () => {
      const wait = TON_THROTTLE_MS - (Date.now() - lastStartAt);
      if (wait > 0) await sleep(wait);
      lastStartAt = Date.now();
    });
    queue = run.catch(() => {});
    return run;
  };
}
const throttleToncenter = makeTonThrottle();
const throttleTonapi = makeTonThrottle();

type TonUpstream = "toncenter" | "tonapi";

/** TON 两源端点（D1 browser_chains 优先；tonapi 缺失时用内置默认值兜底，
 * staging D1 的 ton 行已含 tonapi，见 2026-11-30 只读核实）。 */
async function tonBases(): Promise<{ toncenter: string; tonapi: string; timeoutMs: number }> {
  const { urls, timeoutMs } = await resolveEndpoints("ton");
  return {
    toncenter: urls.find((u) => u.includes("toncenter")) ?? urls[0],
    tonapi: urls.find((u) => u.includes("tonapi")) ?? "https://tonapi.io/v2",
    timeoutMs,
  };
}

/** 区块/高度路径的单次上游调用：先过本宿主节流队列再发请求。
 * 第四轮可观测性：每次失败记 console.warn（源、kind、状态/错误、耗时），
 * 与 lib/blockchain/http.ts 的 fetchJsonFallback 同风格；只记源与状态，
 * 不记任何用户数据（路径只含 seqno/workchain/shard）。 */
type TonFetchKind = "height" | "block" | "bulk";
async function tonFetchJson<T>(
  source: TonUpstream,
  base: string,
  path: string,
  timeoutMs: number,
  kind: TonFetchKind = "block",
): Promise<T> {
  const startedAt = Date.now();
  if (source === "toncenter") await throttleToncenter();
  else await throttleTonapi();
  const sourceLabel = source === "toncenter" ? TONCENTER : TONAPI;
  const key = source === "toncenter" ? toncenterApiKey() : tonapiApiKey();
  const headers: Record<string, string> = {};
  if (key) {
    if (source === "toncenter") headers["X-API-Key"] = key;
    else headers["Authorization"] = `Bearer ${key}`;
  }
  try {
    return await fetchJsonWithTimeout<T>(`${base}${path}`, {
      chain: "ton" as never,
      source: sourceLabel,
      timeoutMs,
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`[jb8 chains] TON ${sourceLabel} ${kind} 失败：${msg}（${Date.now() - startedAt}ms）`);
    throw error;
  }
}

/** toncenter v2 单块取数（getBlockHeader），供 getBlock 的单块路径与
 * 批量未命中兜底共用。 */
async function fetchToncenterBlock(
  toncenter: string,
  seqno: number,
  timeoutMs: number,
  fetchedAt: string,
): Promise<BlockInfo20> {
  const data = await tonFetchJson<TonBlockHeader>(
    "toncenter",
    toncenter,
    `/getBlockHeader?workchain=-1&shard=${MASTERCHAIN_SHARD}&seqno=${seqno}`,
    timeoutMs,
    "block",
  );
  if (!data.ok) {
    throw new ChainError(`未找到该 TON 区块：${seqno}`, {
      code: "NOT_FOUND",
      status: 404,
      source: TONCENTER,
    });
  }
  return {
    chain: "ton",
    height: data.result.id?.seqno ?? seqno,
    hash: null,
    timestamp: toIso(data.result.gen_utime),
    txCount: null,
    source: TONCENTER,
    fetchedAt,
    extra: {
      workchain: data.result.id?.workchain ?? null,
      shard: data.result.id?.shard ?? null,
      version: data.result.version ?? null,
    },
    notes: ["TON 区块哈希与交易数未由 toncenter 返回，暂不可用。"],
  };
}

/** TonAPI 单块取数（/v2/blockchain/blocks/{元组 id}），供 getBlock 单块路径共用。 */
async function fetchTonapiBlock(
  tonapi: string,
  seqno: number,
  timeoutMs: number,
  fetchedAt: string,
): Promise<BlockInfo20> {
  const data = await tonFetchJson<TonApiBlock>(
    "tonapi",
    tonapi,
    `/blockchain/blocks/${encodeURIComponent(`(-1,8000000000000000,${seqno})`)}`,
    timeoutMs,
    "block",
  );
  if (typeof data.seqno !== "number") {
    throw new ChainError(`TonAPI 未返回该 TON 区块：${seqno}`, {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: TONAPI,
    });
  }
  return {
    chain: "ton",
    height: data.seqno,
    hash: null,
    timestamp: toIso(data.gen_utime),
    txCount: typeof data.tx_quantity === "number" ? data.tx_quantity : null,
    source: TONAPI,
    fetchedAt,
    extra: {
      workchain: data.workchain_id ?? null,
      shard: data.shard ?? null,
      version: data.version ?? null,
    },
    notes: ["TON 区块哈希未由 TonAPI 返回，暂不可用。"],
  };
}

/** v3 批量取最新 10 块（一次调用，带重试）。返回 seqno → BlockInfo20；
 * 全部尝试失败时抛错，由调用方降级为单块路径。 */
async function fetchBulkBlocksV3(): Promise<Map<number, BlockInfo20>> {
  const fetchedAt = new Date().toISOString();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < BULK_MAX_ATTEMPTS; attempt++) {
    try {
      const json = await tonFetchJson<ToncenterV3BlocksResponse>(
        "toncenter",
        TONCENTER_V3,
        // limit=10（不是 6）：v2 高度与 v3 批量窗口的 tip 可差 3–5 块
        // （2026-11-30 探针第 3 轮：v2 高度 108782703，v3 窗口顶
        // 108782706–708，limit=6 时请求高度 108782700 未命中，单块兜底
        // 又吃 429 → 5/6）；多取 4 块仍是同一次调用，页面只取其中 6 个
        // 高度，其余只进区块缓存。
        `/blocks?workchain=-1&shard=${MASTERCHAIN_SHARD}&limit=10&sort=desc`,
        attempt === 0 ? 5000 : 8000,
        "bulk",
      );
      const blocks = Array.isArray(json?.blocks) ? json.blocks : null;
      if (!blocks || blocks.length === 0) {
        throw new ChainError("toncenter v3 /blocks 返回空列表", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source: TONCENTER,
        });
      }
      const map = new Map<number, BlockInfo20>();
      for (const b of blocks) {
        const seqno = Number(b?.seqno);
        if (!Number.isInteger(seqno)) continue;
        const info: BlockInfo20 = {
          chain: "ton",
          height: seqno,
          // v3 返回 root_hash（区块根哈希），可直接展示；file_hash 放 extra。
          hash: typeof b.root_hash === "string" ? b.root_hash : null,
          timestamp: toIso(Number(b.gen_utime) || undefined),
          txCount: typeof b.tx_count === "number" ? b.tx_count : null,
          source: TONCENTER,
          fetchedAt,
          extra: {
            workchain: b.workchain ?? -1,
            shard: b.shard ?? null,
            fileHash: b.file_hash ?? null,
            version: b.version ?? null,
          },
        };
        map.set(seqno, info);
        blockCache.set(seqno, info);
        if (blockCache.size > BLOCK_CACHE_MAX) {
          const first = blockCache.keys().next().value;
          if (first !== undefined) blockCache.delete(first);
        }
      }
      if (map.size === 0) {
        throw new ChainError("toncenter v3 /blocks 无有效区块", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source: TONCENTER,
        });
      }
      return map;
    } catch (error) {
      lastError = error;
      if (attempt < BULK_MAX_ATTEMPTS - 1) await sleep(RATE_LIMIT_BACKOFF_MS);
    }
  }
  throw lastError;
}

/** 批量取块的共享 in-flight 调用：同一渲染的 6 个并行 getBlock 共用
 * 一次 v3 调用；取数后即清（下一渲染重新取最新 6 块），失败返回 null。 */
async function getBulkBlocksV3Cached(): Promise<Map<number, BlockInfo20> | null> {
  if (!bulkInflight) {
    bulkInflight = fetchBulkBlocksV3().finally(() => {
      bulkInflight = null;
    });
  }
  try {
    return await bulkInflight;
  } catch {
    return null;
  }
}

async function fetchJettons(address: string): Promise<TokenBalance[]> {
  try {
    const { urls, timeoutMs } = await resolveEndpoints("ton");
    const base = urls.find((u) => u.includes("tonapi")) ?? "https://tonapi.io/v2";
    const res = await fetchJsonWithTimeout<TonApiJettons>(
      `${base}/accounts/${encodeURIComponent(address)}/jettons?limit=10`,
      { chain: "ton" as never, source: TONAPI, timeoutMs },
    );
    return (res.balances ?? [])
      .filter((b) => b.balance !== "0")
      .map((b) => {
        const decimals = typeof b.jetton?.decimals === "number" ? b.jetton.decimals : 9;
        return {
          contractAddress: b.wallet_address?.address ?? null,
          name: b.jetton?.name ?? null,
          symbol: b.jetton?.symbol ?? null,
          decimals,
          balance: formatUnits(b.balance, decimals),
          balanceRaw: b.balance,
          standard: "Jetton",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: null,
        } satisfies TokenBalance;
      });
  } catch {
    return [];
  }
}

function mapTonTx(tx: TonTx, address: string): TxSummary {
  const inMsg = tx.in_msg;
  const outMsg = tx.out_msgs?.[0];
  const isOut = Boolean(outMsg) && !inMsg?.value;
  const amountRaw = isOut ? (outMsg?.value ?? null) : (inMsg?.value ?? null);
  const from = inMsg?.source ?? null;
  const to = isOut ? (outMsg?.destination ?? null) : (inMsg?.destination ?? address);
  return {
    hash: tx.transaction_id?.hash ?? tx.transaction_id?.lt ?? "",
    blockHeight: null,
    timestamp: toIso(tx.utime),
    from,
    to,
    amount: amountRaw === null ? null : formatUnits(amountRaw, 9),
    amountRaw,
    fee: null,
    status: "confirmed",
    isTokenTransfer: false,
    tokenSymbol: null,
  };
}

export const tonAdapter: ChainAdapter20 = {
  chain: "ton",
  source: TONCENTER,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const scanPages = opts?.pages ?? 0;
    const scanMode = scanPages > 0;
    const targetPages = scanMode ? scanPages : page;
    const { data: info } = await toncenterGet<TonAddressInfo>(
      `/getAddressInformation?address=${encodeURIComponent(address)}`,
    );
    if (!info.ok) {
      throw new ChainError(`TON 地址查询失败：${address}`, {
        code: "UPSTREAM_ERROR",
        status: 502,
        source: TONCENTER,
      });
    }
    const notes: string[] = [];
    let txs: TxSummary[] = [];
    const txCount: number | null = null;
    let txHasMore = false;
    try {
      // P2-B：toncenter getTransactions 用 lt+hash 游标分页（上游返回含游标
      // 起点本身，需按 hash 去掉重复首笔）。无状态翻页：逐页走到目标页，
      // 末页多取 1 行作 hasMore 探针；总数上游不提供，txCount 为 null。
      const collected: TxSummary[] = [];
      let cursor: { lt: string; hash: string } | undefined;
      let walkedHasMore = false;
      for (let p = 1; p <= targetPages; p++) {
        const isLast = p === targetPages;
        // 游标页会重复返回游标起点本身（下行去掉 1 行），故带游标的页
        // 多取 1 行：中间页 limit=11（得 10 笔新数据），末页 limit=12
        //（得 10 笔新数据 + 1 行 hasMore 探针）；首 页无游标，末页 limit=11。
        const limit = isLast ? (cursor ? 12 : 11) : cursor ? 11 : 10;
        const qs = new URLSearchParams({
          address,
          limit: String(limit),
        });
        if (cursor) {
          qs.set("lt", cursor.lt);
          qs.set("hash", cursor.hash);
        }
        const { data: txRes } = await toncenterGet<TonTxsResponse>(`/getTransactions?${qs.toString()}`);
        if (!txRes.ok) throw new Error("toncenter getTransactions 未返回 ok");
        let rows = txRes.result ?? [];
        if (cursor) {
          // 游标起点本身会重复出现在首位，按 hash 去掉（hash 为 base64，需比对原值）。
          const first = rows[0];
          if (first?.transaction_id?.hash === cursor.hash) rows = rows.slice(1);
        }
        const mapped = rows.map((tx) => mapTonTx(tx, address));
        if (isLast) {
          const want = scanMode ? scanPages * 10 : 10;
          const pageRows = scanMode ? [...collected, ...mapped] : mapped;
          txHasMore = pageRows.length > want;
          txs = pageRows.slice(0, want);
          walkedHasMore = true;
        } else {
          collected.push(...mapped);
          if (mapped.length === 0) break;
          const last = rows[rows.length - 1];
          if (!last?.transaction_id?.lt || !last?.transaction_id?.hash) break;
          cursor = { lt: last.transaction_id.lt, hash: last.transaction_id.hash };
        }
      }
      if (!walkedHasMore) {
        // 目标页未走到（如中途无更多交易）：返回已收集到的当页数据。
        txs = scanMode ? collected.slice(0, scanPages * 10) : collected.slice((page - 1) * 10, page * 10);
        txHasMore = false;
      }
    } catch {
      notes.push("最近交易列表暂不可用，仅展示余额。");
    }
    const tokens = await fetchJettons(address);
    const base: AddressInfo20 = {
      chain: "ton",
      address,
      balance: formatUnits(info.result.balance, 9),
      balanceRaw: info.result.balance,
      symbol: "TON",
      txCount,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: `${TONCENTER} + ${TONAPI}`,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("ton", base);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints("ton");
    const base = urls.find((u) => u.includes("tonapi")) ?? "https://tonapi.io/v2";
    const tx = await fetchJsonWithTimeout<TonApiTx>(
      `${base}/blockchain/transactions/${encodeURIComponent(hash)}`,
      { chain: "ton" as never, source: TONAPI, timeoutMs },
    );
    const inMsg = tx.in_msg;
    const outMsg = tx.out_msgs?.[0];
    const amountRaw = inMsg?.value ?? outMsg?.value ?? null;
    return {
      chain: "ton",
      hash: tx.hash,
      status: tx.success ? "confirmed" : "failed",
      blockHeight: null,
      timestamp: toIso(tx.utime),
      from: inMsg?.source?.address ?? null,
      to: inMsg?.destination?.address ?? outMsg?.destination?.address ?? null,
      amount: amountRaw === null ? null : formatUnits(amountRaw, 9),
      amountRaw,
      fee: tx.total_fees === undefined ? null : formatUnits(tx.total_fees, 9),
      feeRaw: tx.total_fees ?? null,
      isTokenTransfer: false,
      tokenSymbol: null,
      source: TONAPI,
      fetchedAt,
      notes: ["TON 交易不直接关联区块高度（TonAPI 未返回），故区块高度为空。"],
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "TON Jetton 详情暂不支持按合约直查（toncenter 未提供 Jetton 元数据接口），请在地址页查看 Jetton 余额列表。",
      { code: "NOT_SUPPORTED", status: 400, source: TONCENTER },
    );
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const seqno = Number(height);
    if (!Number.isInteger(seqno) || seqno < 0) {
      throw new ChainError(`区块高度无效：${height}`, {
        code: "INVALID_INPUT",
        status: 400,
        source: TONCENTER,
      });
    }
    const { toncenter, tonapi, timeoutMs } = await tonBases();
    const firstTimeoutMs = Math.min(timeoutMs, 5000);
    // 第四轮批量路径（首页 ?chain=ton 传 bulkBlocks）：6 个并行 getBlock
    // 共享一次 v3 /blocks 调用，命中缓存/批量即返；批量未命中（tip 前进
    // 导致请求高度已不在最新 6 块内）时单块兜底封顶 1 次 toncenter v2，
    // 控制扇出（最坏 4 + 6×1 = 10）。
    if (opts?.bulkBlocks) {
      const cached = blockCache.get(seqno);
      if (cached) return cached;
      const bulk = await getBulkBlocksV3Cached();
      const hit = bulk?.get(seqno);
      if (hit) return hit;
      const single = await fetchToncenterBlock(toncenter, seqno, firstTimeoutMs, fetchedAt);
      blockCache.set(seqno, single);
      if (blockCache.size > BLOCK_CACHE_MAX) {
        const first = blockCache.keys().next().value;
        if (first !== undefined) blockCache.delete(first);
      }
      return single;
    }
    // 非批量：按源交替：偶数次 toncenter、奇数次 TonAPI（2026-11-30 第三轮修复）。
    // maxAttempts=2（首页预算模式）= toncenter 1 次 + TonAPI 1 次，不再像
    // 第二轮那样两次打同一个被限流的节点；用户主动查询不传 maxAttempts，
    // 默认 3 次 = toncenter → TonAPI → toncenter。toncenter 返回 ok:false
    // 说明区块确实不存在（终态），不向 TonAPI 兜底。
    // 首轮超时收紧（第三轮补丁）：调用方（page.tsx）每路取数只有 12s 竞速，
    // 两次 8s 超时相加（16s）会把兜底挤出竞速窗口——本地冷渲染实测高度
    // 5 次仅 3 次有值，失败时渲染耗时正好 12s；首轮改 5s（仍高于实测
    // toncenter 最慢约 3s），兜底留足约 7s。
    // 第四轮：429 退避 1000ms → 500ms（同宿主节流已保证 ≥1.05s 间隔）。
    const limit = Math.max(1, opts?.maxAttempts ?? 3);
    let lastError: unknown = null;
    for (let attempt = 0; attempt < limit; attempt++) {
      const useTonapi = attempt % 2 === 1;
      const attemptTimeoutMs = attempt === 0 ? firstTimeoutMs : timeoutMs;
      try {
        if (!useTonapi) {
          const block = await fetchToncenterBlock(toncenter, seqno, attemptTimeoutMs, fetchedAt);
          // 2026-12-02：toncenter 成功但不返回交易数（txCount 恒 null）时，
          // 尽力用 TonAPI 补一次笔数（tx_quantity），失败不影响主结果；
          // maxAttempts=1（首页预算模式）时不补（省一次上游调用）。
          if (block.txCount === null && attempt < limit - 1) {
            try {
              const enriched = await fetchTonapiBlock(tonapi, seqno, timeoutMs, fetchedAt);
              if (typeof enriched.txCount === "number") {
                return {
                  ...block,
                  txCount: enriched.txCount,
                  notes: ["交易数由 TonAPI 补位（toncenter 未返回）。"],
                };
              }
            } catch {
              // 补位失败：保持 toncenter 结果，不抛错。
            }
          }
          return block;
        }
        return await fetchTonapiBlock(tonapi, seqno, attemptTimeoutMs, fetchedAt);
      } catch (error) {
        // toncenter 的 NOT_FOUND 是终态（区块不存在），直接抛出，不兜底。
        if (!useTonapi && error instanceof ChainError && error.code === "NOT_FOUND") throw error;
        lastError = error;
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes("429") && attempt < limit - 1) await sleep(RATE_LIMIT_BACKOFF_MS);
      }
    }
    throw lastError;
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    // 第四轮高度缓存：仅首页（allowStaleHeight）启用，30s 内复用，热渲染 0 上游调用。
    if (opts?.allowStaleHeight && heightCache && Date.now() < heightCache.expiresAt) {
      return heightCache.height;
    }
    const { toncenter, tonapi, timeoutMs } = await tonBases();
    // 第四轮三源循环 [v2 getMasterchainInfo, TonAPI masterchain-head,
    // v3 /masterchainInfo]（v2 与 v3 桶部分独立，诊断见文件头）；顺序保持
    // v2 → TonAPI → v3，TonAPI 仍为第二次尝试，第三轮锁定行为不变。
    // 首轮超时收紧为 5s，理由同 getBlock（两次 8s 超时会超出调用方 12s 竞速）。
    // 429 退避 1000ms → 500ms（同宿主节流已保证 ≥1.05s 间隔）。
    const firstTimeoutMs = Math.min(timeoutMs, 5000);
    const limit = Math.max(1, opts?.maxAttempts ?? 3);
    let lastError: unknown = null;
    for (let attempt = 0; attempt < limit; attempt++) {
      const sourceIndex = attempt % 3;
      const attemptTimeoutMs = attempt === 0 ? firstTimeoutMs : timeoutMs;
      try {
        let height: number;
        if (sourceIndex === 0) {
          const data = await tonFetchJson<TonMasterchainInfo>(
            "toncenter",
            toncenter,
            "/getMasterchainInfo",
            attemptTimeoutMs,
            "height",
          );
          if (!data.ok) {
            throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: TONCENTER });
          }
          height = data.result.last.seqno;
        } else if (sourceIndex === 1) {
          const data = await tonFetchJson<TonApiBlock>(
            "tonapi",
            tonapi,
            "/blockchain/masterchain-head",
            attemptTimeoutMs,
            "height",
          );
          if (typeof data.seqno !== "number") {
            throw new ChainError("TonAPI 未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: TONAPI });
          }
          height = data.seqno;
        } else {
          const data = await tonFetchJson<ToncenterV3MasterchainInfo>(
            "toncenter",
            TONCENTER_V3,
            "/masterchainInfo",
            attemptTimeoutMs,
            "height",
          );
          if (typeof data.seqno !== "number") {
            throw new ChainError("toncenter v3 未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: TONCENTER });
          }
          height = data.seqno;
        }
        if (opts?.allowStaleHeight) {
          heightCache = { height, expiresAt: Date.now() + HEIGHT_CACHE_TTL_MS };
        }
        return height;
      } catch (error) {
        lastError = error;
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes("429") && attempt < limit - 1) await sleep(RATE_LIMIT_BACKOFF_MS);
      }
    }
    throw lastError;
  },
};

export type { TonApiTx };
