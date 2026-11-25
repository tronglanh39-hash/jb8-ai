/**
 * TRON Adapter — 数据源：TronGrid V1 API（公开接口，无 key 也可用）
 * https://api.trongrid.io
 * API key 可选：服务端环境变量 TRONGRID_API_KEY（TRON-PRO-API-KEY 请求头），
 * 仅用于提高限流额度；无 key 时直接使用公开接口，不硬编码任何密钥。
 *
 * RPC 来源优先级：D1 browser_chains（有绑定时，种子为 api.trongrid.io →
 * api.tronscan.org）> 内置默认值；每个节点 8 秒超时，失败记日志换下一个。
 * 注意：备用节点 api.tronscan.org 的接口与 TronGrid 不完全相同，切换后若
 * 返回结构不符会被当作本次失败处理并在 notes 中标注，不返回错误数据。
 *
 * 注意（2026-11-25 实测）：
 * - TRC-20 Token 元数据用 GET /v1/trc20/info?contract_list={address}；
 *   /v1/contracts/{address} 返回的是合约交易信息而非 Token 元数据，
 *   对 USDT 合约 TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t 会返回 404，故不用它查 Token。
 * - TronGrid 交易列表响应不含总数，txCount 仅在 meta.total 存在时填充，
 *   否则为 null 并在 notes 中说明，绝不用当页条数冒充总数。
 * - USDT 按链区分：TRON 的 USDT 是 TRC-20（TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t），
 *   不与 ETH 的 ERC-20 / BSC 的 BEP-20 USDT 合约混淆。
 * - 本浏览器不提供价格数据。
 */
import { resolveRpcUrls } from "./config";
import { fetchJsonFallback, formatUnits, toIsoMs } from "./http";
import {
  ChainError,
  USDT_CONTRACTS,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type TokenInfo,
  type TxInfo,
  type TxSummary,
} from "./types";

const SOURCE = "TronGrid";

function tronHeaders(): Record<string, string> {
  const key = process.env.TRONGRID_API_KEY;
  return key ? { "TRON-PRO-API-KEY": key } : {};
}

interface TronAccountResponse {
  data?: { balance?: number }[];
  success: boolean;
}

interface TronTxListResponse {
  data?: TronTx[];
  meta?: { total?: number };
  success: boolean;
}

interface TronTx {
  txID: string;
  blockNumber?: number;
  block_timestamp?: number;
  ret?: { contractRet?: string; fee?: number }[];
  raw_data?: {
    contract?: {
      type?: string;
      parameter?: { value?: { amount?: number; owner_address?: string; to_address?: string } };
    }[];
  };
}

interface TronBlockResponse {
  data?: {
    blockID: string;
    block_header?: { raw_data?: { number?: number; timestamp?: number } };
    transactions?: unknown[];
  }[];
}

interface Trc20InfoResponse {
  data?: {
    contract_address: string;
    name?: string;
    symbol?: string;
    decimals?: string;
    type?: string;
    total_supply?: string;
  }[];
  success: boolean;
}

function mapTx(tx: TronTx): TxSummary {
  const contract = tx.raw_data?.contract?.[0];
  const value = contract?.parameter?.value;
  const amountSun = value?.amount;
  return {
    hash: tx.txID,
    blockHeight: tx.blockNumber ?? null,
    timestamp: toIsoMs(tx.block_timestamp),
    from: value?.owner_address ?? null,
    to: value?.to_address ?? null,
    amount: amountSun === undefined ? null : formatUnits(amountSun, 6),
    amountRaw: amountSun === undefined ? null : String(amountSun),
    fee:
      tx.ret?.[0]?.fee === undefined ? null : formatUnits(tx.ret[0].fee, 6),
    status: tx.ret?.[0]?.contractRet === "SUCCESS" ? "confirmed" : "failed",
  };
}

function fallbackNote(tried: number, base: string): string | null {
  if (tried <= 1) return null;
  try {
    return `主节点不可用，已自动切换到备用节点 ${new URL(base).host}（第 ${tried} 个节点）。`;
  } catch {
    return `主节点不可用，已自动切换到备用节点（第 ${tried} 个节点）。`;
  }
}

export async function getAddress(address: string): Promise<AddressInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("tron");
  const opts = { chain: "tron" as const, source: SOURCE, headers: tronHeaders(), timeoutMs };
  const { data: account, base, tried } = await fetchJsonFallback<TronAccountResponse>(
    urls,
    `/v1/accounts/${encodeURIComponent(address)}`,
    opts,
  );
  const record = account.data?.[0];
  if (!record) {
    throw new ChainError(`TRON 地址不存在或无任何链上记录：${address}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "tron",
      source: SOURCE,
    });
  }
  const balanceSun = record.balance ?? 0;

  let txs: TxSummary[] = [];
  let txCount: number | null = null;
  const notes: string[] = [];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  try {
    const { data: list } = await fetchJsonFallback<TronTxListResponse>(
      urls,
      `/v1/accounts/${encodeURIComponent(address)}/transactions?limit=10&order_by=block_timestamp,desc`,
      opts,
    );
    txs = (list.data ?? []).slice(0, 10).map(mapTx);
    txCount = list.meta?.total ?? null;
  } catch {
    notes.push("最近交易列表暂不可用，仅展示余额。");
  }
  if (txCount === null) {
    notes.push("TronGrid 不返回地址交易总数，交易数量暂不可用，仅展示最近交易。");
  }

  return {
    chain: "tron",
    address,
    balance: formatUnits(balanceSun, 6),
    balanceRaw: String(balanceSun),
    symbol: "TRX",
    txCount,
    txs,
    source: SOURCE,
    fetchedAt,
    notes: notes.length > 0 ? notes : undefined,
  };
}

export async function getTx(txid: string): Promise<TxInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("tron");
  const { data: res, base, tried } = await fetchJsonFallback<TronTxListResponse>(
    urls,
    `/v1/transactions/${encodeURIComponent(txid)}`,
    { chain: "tron", source: SOURCE, headers: tronHeaders(), timeoutMs },
  );
  const tx = res.data?.[0];
  if (!tx) {
    throw new ChainError(`未找到该 TRON 交易：${txid}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "tron",
      source: SOURCE,
    });
  }
  const summary = mapTx(tx);
  const notes = ["智能合约调用类交易的金额字段可能为空，仅转账类交易有金额。"];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  return {
    chain: "tron",
    hash: tx.txID,
    status: summary.status,
    blockHeight: summary.blockHeight,
    timestamp: summary.timestamp,
    from: summary.from,
    to: summary.to,
    amount: summary.amount,
    amountRaw: summary.amountRaw,
    fee: summary.fee,
    feeRaw: tx.ret?.[0]?.fee === undefined ? null : String(tx.ret[0].fee),
    source: SOURCE,
    fetchedAt,
    notes,
  };
}

export async function getToken(contractAddress: string): Promise<TokenInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("tron");
  const { data: res } = await fetchJsonFallback<Trc20InfoResponse>(
    urls,
    `/v1/trc20/info?contract_list=${encodeURIComponent(contractAddress)}`,
    { chain: "tron", source: SOURCE, headers: tronHeaders(), timeoutMs },
  );
  const info = res.data?.[0];
  if (!info) {
    throw new ChainError(`未找到该 TRC-20 Token：${contractAddress}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "tron",
      source: SOURCE,
    });
  }
  const decimals = info.decimals === undefined ? null : Number.parseInt(info.decimals, 10);
  const totalSupplyRaw = info.total_supply ?? null;
  const notes = ["TronGrid /v1/trc20/info 不提供持有人数。", "本浏览器不提供价格数据。"];
  if (contractAddress.trim() === USDT_CONTRACTS.tron) {
    notes.push("该合约为 USDT（TRC-20，波场链），不与以太坊的 ERC-20 / BSC 的 BEP-20 USDT 合约混淆。");
  }
  return {
    chain: "tron",
    contractAddress: info.contract_address,
    name: info.name ?? null,
    symbol: info.symbol ?? null,
    decimals: Number.isNaN(decimals) ? null : decimals,
    totalSupply:
      totalSupplyRaw === null || decimals === null || Number.isNaN(decimals)
        ? null
        : formatUnits(totalSupplyRaw, decimals),
    totalSupplyRaw,
    holders: null,
    source: SOURCE,
    fetchedAt,
    notSupported: ["holders"],
    notes,
  };
}

export async function getBlock(height: number | string): Promise<BlockInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("tron");
  const { data: res, base, tried } = await fetchJsonFallback<TronBlockResponse>(
    urls,
    `/v1/blocks/${encodeURIComponent(String(height))}`,
    { chain: "tron", source: SOURCE, headers: tronHeaders(), timeoutMs },
  );
  const block = res.data?.[0];
  const raw = block?.block_header?.raw_data;
  if (!block || raw?.number === undefined) {
    throw new ChainError(`未找到该 TRON 区块：${height}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "tron",
      source: SOURCE,
    });
  }
  const notes: string[] = [];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  return {
    chain: "tron",
    height: raw.number,
    hash: block.blockID,
    timestamp: toIsoMs(raw.timestamp),
    txCount: block.transactions?.length ?? null,
    source: SOURCE,
    fetchedAt,
    notes: notes.length > 0 ? notes : undefined,
  };
}

export const tronAdapter: ChainAdapter = {
  chain: "tron",
  source: SOURCE,
  getAddress,
  getTx,
  getToken,
  getBlock,
};
