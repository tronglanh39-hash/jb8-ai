/**
 * NEAR 适配器 — 数据源：NEAR RPC（余额/区块）+ NearBlocks 公开 API（交易列表/详情）。
 *
 * - 余额：RPC query view_account（yoctoNEAR，24 位精度）。
 * - 交易列表：NearBlocks /account/{account}/txns（免 Key 实测可用）。
 * - 交易详情：NearBlocks /txns/{hash}（RPC 的 tx 方法需发送方账户，无法仅凭哈希查询）。
 * - FT 代币余额需逐合约查询，首批只做 NEAR 原生余额。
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
  actions?: { action?: string; deposit?: string | number }[];
  outcomes_agg?: { transaction_fee?: string | number };
  outcomes?: { status?: unknown };
}

interface NearBlocksTxnsResponse {
  txns: NearBlocksTxn[];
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
  const base = urls.find((u) => u.includes("nearblocks")) ?? "https://api.nearblocks.io/v1";
  return fetchJsonWithTimeout<T>(`${base}${path}`, {
    chain: "near" as never,
    source: INDEXER_SOURCE,
    timeoutMs,
  });
}

function mapNearblocksTx(t: NearBlocksTxn): TxSummary {
  let depositRaw: bigint | null = null;
  for (const a of t.actions ?? []) {
    if (a.deposit !== undefined && a.deposit !== null) {
      try {
        depositRaw = (depositRaw ?? BigInt(0)) + BigInt(a.deposit);
      } catch {
        // 忽略无法解析的 deposit
      }
    }
  }
  const feeRaw = t.outcomes_agg?.transaction_fee;
  return {
    hash: t.transaction_hash,
    blockHeight: null,
    timestamp: nsToIso(t.block_timestamp),
    from: t.signer_account_id ?? null,
    to: t.receiver_account_id ?? null,
    amount: depositRaw === null ? null : formatUnits(depositRaw, 24),
    amountRaw: depositRaw === null ? null : depositRaw.toString(),
    fee: feeRaw === undefined ? null : yoctoToNear(feeRaw),
    status: "confirmed",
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
    // P2-B：NearBlocks /account/{account}/txns 支持 page/per_page 真实分页。
    // per_page 是每页条数（不是绝对偏移），多取 1 行会错位（第 2 页从
    // 第 12 笔起），故取当页（per_page=10）+ 下一页探针（满页时才探，
    // per_page=1，有数据即 hasMore）；扫描模式并行取第 1..pages 页再探
    // 第 pages+1 页。总数上游不提供，txCount 恒为 null（未知），不编造。
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const fetchPage = async (p: number, perPage: number): Promise<TxSummary[]> => {
        const res = await nearblocksGet<NearBlocksTxnsResponse>(
          `/account/${encodeURIComponent(address)}/txns?page=${p}&per_page=${perPage}`,
        );
        return (res.txns ?? []).map(mapNearblocksTx);
      };
      if (!scanMode) {
        const rows = await fetchPage(page, 10);
        if (rows.length === 10) {
          const probe = await fetchPage(page + 1, 1);
          txHasMore = probe.length > 0;
        }
        txs = rows.slice(0, 10);
      } else {
        const raws = await Promise.all(
          Array.from({ length: scanPages }, (_, i) => fetchPage(i + 1, 10)),
        );
        const flat = raws.flat();
        const lastRows = raws[raws.length - 1];
        if (lastRows.length === 10) {
          const probe = await fetchPage(scanPages + 1, 1);
          txHasMore = probe.length > 0;
        }
        txs = flat.slice(0, scanPages * 10);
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
    const res = await nearblocksGet<NearBlocksTxnsResponse>(`/txns/${encodeURIComponent(hash)}`);
    const t = (res.txns ?? [])[0];
    if (!t) {
      throw new ChainError(`未找到该 NEAR 交易：${hash}`, { code: "NOT_FOUND", status: 404, source: INDEXER_SOURCE });
    }
    const mapped = mapNearblocksTx(t);
    return {
      chain: "near",
      hash: t.transaction_hash,
      status: "confirmed",
      blockHeight: null,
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
      notes: ["NearBlocks 未返回交易所在区块高度，故区块高度为空。"],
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
