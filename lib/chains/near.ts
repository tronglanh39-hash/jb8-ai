/**
 * NEAR 适配器 — 数据源：NEAR RPC（余额/区块）+ NearBlocks 公开 API v3（交易列表/详情）。
 *
 * - 余额：RPC query view_account（yoctoNEAR，24 位精度）。
 * - 交易列表：NearBlocks v3 /accounts/{account}/txns（免 Key 实测可用）。
 * - 交易详情：NearBlocks v3 /txns/{hash}（RPC 的 tx 方法需发送方账户，无法仅凭哈希查询）。
 * - FT 代币余额需逐合约查询，首批只做 NEAR 原生余额。
 *
 * v3 分页实测结论（2026-12-02，curl/Node 多轮验证）：
 * - v1 已退役分页探针模式：v1 对 page=2 返回 HTTP 422（cursor 制），旧适配器
 *   把 422 吞掉导致列表归零；v3 不再走 v1。
 * - v3 忽略 page/per_page/cursor 等一切分页参数，每次固定返回最新 25 笔；
 *   meta.next_page 是 base64 cursor，但无可用翻页参数，故本地按 10 笔/页切片，
 *   hasMore 只按窗口内余量判定，第 3 页后如实附注“仅展示最近 25 笔”。
 * - v3 详情含 block.block_height（v1 没有），故交易详情可填区块高度。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TxInfo20,
  type TxSummary,
} from "./types";

const RPC_SOURCE = "NEAR RPC";
const INDEXER_SOURCE = "NearBlocks";

interface NearAccountResult {
  amount: string;
  locked: string;
  storage_usage: number;
}

interface NearBlocksTxn {
  transaction_hash: string;
  signer_account_id?: string;
  receiver_account_id?: string;
  block_timestamp?: string;
  /** v3：交易所在区块（block_height 为字符串，如 "224492710"）。 */
  block?: { block_height?: string | number; block_hash?: string; block_timestamp?: string };
  actions?: { action?: string; method?: string; deposit?: string | number }[];
  /** v3：actions 聚合 deposit（yocto 字符串），优先于逐条 actions 求和（避免重复计）。 */
  actions_agg?: { deposit?: string | number };
  outcomes_agg?: { transaction_fee?: string | number };
  /** v3：outcomes.status 为布尔（true=成功）；v1 无此字段。 */
  outcomes?: { status?: boolean | string };
}

/** v3 账户交易列表：{data: [...25 笔固定窗口...], meta: {next_page: cursor|null}}。 */
interface NearBlocksV3TxnsResponse {
  data: NearBlocksTxn[];
  meta?: { next_page?: string | null };
}

/** v3 交易详情：{data: {...}}。 */
interface NearBlocksV3TxnResponse {
  data: NearBlocksTxn;
}

interface NearBlockResult {
  header?: { height?: number; hash?: string; timestamp?: number };
}

function yoctoToNear(raw: string | number | undefined): string | null {
  if (raw === undefined) return null;
  try {
    return formatUnits(BigInt(raw).toString(), 24);
  } catch {
    return null;
  }
}

function nsToIso(ns: string | undefined): string | null {
  if (!ns) return null;
  const ms = Number(BigInt(ns) / BigInt(1_000_000));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/**
 * NEAR JSON-RPC 必须用命名参数（params 为对象，不是数组）：
 * 数组形式会被 rpc.mainnet.near.org 以 HTTP 400 拒绝（2026-11-25 实测）。
 * 故不用通用 rpcPostFallback，改用直发 fetch + 多节点逐个尝试。
 */
async function nearRpc<T>(method: string, params: Record<string, unknown>, options?: { maxAttempts?: number }): Promise<{ result: T | null; tried: number; url: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("near");
  const rpcUrls = urls.filter((u) => u.includes("near.org"));
  const candidates = rpcUrls.length > 0 ? rpcUrls : urls;
  // maxAttempts=1（首页批量取数）时只试首选节点：单次调用子请求上限 50。
  const limit = Math.max(1, Math.min(candidates.length, options?.maxAttempts ?? candidates.length));
  let lastError: unknown = null;
  for (let i = 0; i < limit; i++) {
    const url = candidates[i];
    try {
      const res = await fetchJsonWithTimeout<{ result?: T; error?: { message?: string; name?: string } }>(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: "jb8", method, params }),
        chain: "near" as never,
        source: RPC_SOURCE,
        timeoutMs,
      });
      if (res.error) {
        throw new ChainError(`NEAR RPC 返回错误：${res.error.message ?? res.error.name ?? method}`, {
          code: "RPC_ERROR",
          status: 502,
          source: RPC_SOURCE,
        });
      }
      return { result: res.result ?? null, tried: i + 1, url };
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] NEAR RPC ${url} ${method} 失败（第 ${i + 1}/${limit} 个节点）：${msg}；尝试下一个节点。`);
    }
  }
  if (lastError instanceof ChainError) {
    throw new ChainError(`${lastError.message}（已尝试 ${limit} 个节点，均失败）`, {
      code: lastError.code,
      status: lastError.status,
      source: RPC_SOURCE,
    });
  }
  throw new ChainError(`NEAR RPC 查询失败，已尝试 ${limit} 个节点，均失败。`, {
    code: "UPSTREAM_ERROR",
    status: 502,
    source: RPC_SOURCE,
  });
}

async function nearblocksGet<T>(path: string): Promise<T> {
  const { urls, timeoutMs } = await resolveEndpoints("near");
  const base = urls.find((u) => u.includes("nearblocks")) ?? "https://api.nearblocks.io/v3";
  return fetchJsonWithTimeout<T>(`${base}${path}`, {
    chain: "near" as never,
    source: INDEXER_SOURCE,
    timeoutMs,
  });
}

function mapNearblocksTx(t: NearBlocksTxn): TxSummary {
  // v3：deposit 优先取 actions_agg.deposit（聚合值）；缺失时再逐条 actions 求和。
  let depositRaw: bigint | null = null;
  const aggDeposit = t.actions_agg?.deposit;
  if (aggDeposit !== undefined && aggDeposit !== null) {
    try {
      depositRaw = BigInt(aggDeposit);
    } catch {
      depositRaw = null;
    }
  }
  if (depositRaw === null) {
    for (const a of t.actions ?? []) {
      if (a.deposit !== undefined && a.deposit !== null) {
        try {
          depositRaw = (depositRaw ?? BigInt(0)) + BigInt(a.deposit);
        } catch {
          // 忽略无法解析的 deposit
        }
      }
    }
  }
  const feeRaw = t.outcomes_agg?.transaction_fee;
  const blockHeightRaw = t.block?.block_height;
  const blockHeight =
    blockHeightRaw === undefined || blockHeightRaw === null
      ? null
      : typeof blockHeightRaw === "number"
        ? blockHeightRaw
        : Number.parseInt(blockHeightRaw, 10);
  // v3 outcomes.status 为布尔：true→confirmed，false→failed；缺失时按 confirmed
  //（v3 列表只含已上链交易；v1 兼容路径无该字段时同样按 confirmed）。
  const status =
    t.outcomes?.status === false || t.outcomes?.status === "false" ? "failed" : "confirmed";
  return {
    hash: t.transaction_hash,
    blockHeight: Number.isFinite(blockHeight) ? blockHeight : null,
    timestamp: nsToIso(t.block_timestamp),
    from: t.signer_account_id ?? null,
    to: t.receiver_account_id ?? null,
    amount: depositRaw === null ? null : formatUnits(depositRaw, 24),
    amountRaw: depositRaw === null ? null : depositRaw.toString(),
    fee: feeRaw === undefined ? null : yoctoToNear(feeRaw),
    status,
    isTokenTransfer: false,
    tokenSymbol: depositRaw !== null ? "NEAR" : null,
  };
}

export const nearAdapter: ChainAdapter20 = {
  chain: "near",
  source: `${RPC_SOURCE} + ${INDEXER_SOURCE}`,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const { result, url, tried } = await nearRpc<NearAccountResult>("query", {
      request_type: "view_account",
      finality: "final",
      account_id: address,
    });
    if (!result) {
      throw new ChainError(`未找到该 NEAR 账户：${address}`, {
        code: "NOT_FOUND",
        status: 404,
        source: RPC_SOURCE,
      });
    }
    const notes: string[] = [];
    const fb = fallbackNote(tried, url);
    if (fb) notes.push(fb);
    notes.push("FT 代币余额需逐合约查询，首批只做 NEAR 原生余额。");
    // v3 固定窗口：GET /v3/accounts/{account}/txns 一次返回最新 25 笔，
    // page/per_page/cursor 等参数均被忽略（2026-12-02 实测），故只发一次
    // 请求、本地按 10 笔/页切片；hasMore 只按窗口内余量判定，不再发探针
    // 调用（v1 的 page=2 探针会返回 422）。总数上游不提供，txCount 恒为
    // null（未知），不编造。meta.next_page 非空表示窗口外还有更早交易，
    // 如实附注“仅展示最近 25 笔”。
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const res = await nearblocksGet<NearBlocksV3TxnsResponse>(
        `/accounts/${encodeURIComponent(address)}/txns`,
      );
      const window = (res.data ?? []).map(mapNearblocksTx);
      const sliceEnd = scanMode ? scanPages * 10 : page * 10;
      txs = scanMode
        ? window.slice(0, sliceEnd)
        : window.slice((page - 1) * 10, sliceEnd);
      txHasMore = window.length > sliceEnd;
      if (res.meta?.next_page) {
        notes.push("NearBlocks v3 仅返回最近 25 笔交易，暂不支持翻到更早的交易。");
      }
    } catch {
      notes.push("最近交易列表暂不可用（NearBlocks 查询失败），仅展示余额。");
    }
    const base: AddressInfo20 = {
      chain: "near",
      address,
      balance: formatUnits(result.amount, 24),
      balanceRaw: result.amount,
      symbol: "NEAR",
      txCount: null,
      txs,
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: `${RPC_SOURCE} + ${INDEXER_SOURCE}`,
      fetchedAt,
      notSupported: ["tx-count"],
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("near", base);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const res = await nearblocksGet<NearBlocksV3TxnResponse>(`/txns/${encodeURIComponent(hash)}`);
    const t = res.data;
    if (!t?.transaction_hash) {
      throw new ChainError(`未找到该 NEAR 交易：${hash}`, { code: "NOT_FOUND", status: 404, source: INDEXER_SOURCE });
    }
    const mapped = mapNearblocksTx(t);
    return {
      chain: "near",
      hash: t.transaction_hash,
      status: mapped.status,
      blockHeight: mapped.blockHeight,
      timestamp: mapped.timestamp,
      from: mapped.from,
      to: mapped.to,
      amount: mapped.amount,
      amountRaw: mapped.amountRaw,
      fee: mapped.fee,
      feeRaw: t.outcomes_agg?.transaction_fee === undefined ? null : String(t.outcomes_agg.transaction_fee),
      isTokenTransfer: false,
      tokenSymbol: mapped.tokenSymbol,
      source: INDEXER_SOURCE,
      fetchedAt,
      notes: mapped.blockHeight === null ? ["NearBlocks 未返回交易所在区块高度，故区块高度为空。"] : undefined,
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "NEAR FT 代币详情需逐合约查询（view_account 不返回 FT 余额），FT 余额暂不可用。",
      { code: "NOT_SUPPORTED", status: 400, source: RPC_SOURCE },
    );
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { result } = await nearRpc<NearBlockResult>("block", { block_id: Number(height) }, opts);
    if (!result?.header) {
      throw new ChainError(`未找到该 NEAR 区块：${height}`, { code: "NOT_FOUND", status: 404, source: RPC_SOURCE });
    }
    return {
      chain: "near",
      height: result.header.height ?? Number(height),
      hash: result.header.hash ?? null,
      timestamp: nsToIso(result.header.timestamp === undefined ? undefined : String(result.header.timestamp)),
      txCount: null,
      source: RPC_SOURCE,
      fetchedAt,
      notes: ["NEAR RPC 区块接口未直接返回交易数，暂不可用。"],
    };
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { result } = await nearRpc<NearBlockResult>("block", { finality: "final" }, opts);
    const n = result?.header?.height;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: RPC_SOURCE });
    }
    return n;
  },
};
