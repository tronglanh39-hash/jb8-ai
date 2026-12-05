/**
 * XRP Ledger 适配器 — 数据源：XRPL JSON-RPC（s2.ripple.com，免 Key）
 * + xrpscan.com（备用 REST，免 Key）。
 *
 * - 余额：account_info（drops，6 位精度）；信任线代币：account_lines。
 * - 交易列表：account_tx（limit 10）；交易详情：tx 方法。
 * - 账本（区块）：ledger 方法；交易数未直接提供，为 null。
 * - XRP 时间戳为 Ripple 纪元（2000-01-01）秒数，需 +946684800 转 Unix 时间。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits } from "../blockchain/http";
import { attachPrices } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TokenBalance,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

const SOURCE = "XRPL JSON-RPC";
const RIPPLE_EPOCH_OFFSET = 946684800;

interface XrplEnvelope<T> {
  result?: T;
  error?: string;
  error_message?: string;
}

interface AccountInfoResult {
  account_data?: { Account?: string; Balance?: string; OwnerCount?: number };
  ledger_index?: number;
}

interface AccountLine {
  currency: string;
  account: string;
  balance: string;
}

interface AccountLinesResult {
  lines?: AccountLine[];
}

interface XrplTxObject {
  hash?: string;
  Account?: string;
  Destination?: string;
  Amount?: string | { currency: string; issuer: string; value: string };
  Fee?: string;
  date?: number;
  ledger_index?: number;
}

interface AccountTxEntry {
  tx?: XrplTxObject;
  meta?: { TransactionResult?: string };
  validated?: boolean;
}

interface AccountTxResult {
  transactions?: AccountTxEntry[];
  /** rippled 的分页游标：存在即表示上游还有更多交易（分页/扫描用）。 */
  marker?: unknown;
}

interface TxResult {
  hash?: string;
  Account?: string;
  Destination?: string;
  Amount?: string | { currency: string; issuer: string; value: string };
  Fee?: string;
  date?: number;
  ledger_index?: number;
  meta?: { TransactionResult?: string };
}

interface LedgerResult {
  ledger_index?: number;
  ledger?: { ledger_index?: number; close_time?: number; total_coins?: string };
  ledger_hash?: string;
}

async function xrplCall<T>(method: string, params: Record<string, unknown>, options?: { maxAttempts?: number }): Promise<T> {
  const { urls, timeoutMs } = await resolveEndpoints("xrp");
  const rpcUrls = urls.filter((u) => u.includes("ripple.com") || u.includes("xrplcluster.com"));
  const candidates = rpcUrls.length > 0 ? rpcUrls : urls;
  // maxAttempts=1（首页批量取数）时只试首选节点：单次调用子请求上限 50。
  const limit = Math.max(1, Math.min(candidates.length, options?.maxAttempts ?? candidates.length));
  const lastError: unknown[] = [];
  for (const url of candidates.slice(0, limit)) {
    try {
      const res = await fetchJsonWithTimeout<XrplEnvelope<T>>(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method, params: [params] }),
        chain: "xrp" as never,
        source: SOURCE,
        timeoutMs,
      });
      if (res.error) {
        throw new ChainError(`XRPL 返回错误：${res.error}（${res.error_message ?? ""}）`, {
          code: "UPSTREAM_ERROR",
          status: 502,
          source: SOURCE,
        });
      }
      if (res.result === undefined) throw new Error("XRPL 未返回 result");
      return res.result;
    } catch (e) {
      lastError.push(e);
    }
  }
  const last = lastError[lastError.length - 1];
  if (last instanceof ChainError) throw last;
  throw new ChainError(`XRPL 查询失败：${last instanceof Error ? last.message : String(last)}`, {
    code: "UPSTREAM_ERROR",
    status: 502,
    source: SOURCE,
  });
}

function rippleTimeToIso(date: number | undefined): string | null {
  if (date === undefined) return null;
  return new Date((date + RIPPLE_EPOCH_OFFSET) * 1000).toISOString();
}

function amountToXrp(amount: XrplTxObject["Amount"]): { amount: string | null; raw: string | null; symbol: string | null; isToken: boolean } {
  if (typeof amount === "string") {
    return { amount: formatUnits(amount, 6), raw: amount, symbol: "XRP", isToken: false };
  }
  if (amount && typeof amount === "object") {
    return { amount: amount.value, raw: amount.value, symbol: amount.currency, isToken: true };
  }
  return { amount: null, raw: null, symbol: null, isToken: false };
}

function mapXrplEntry(entry: AccountTxEntry): TxSummary {
  const tx = entry.tx ?? {};
  const parsed = amountToXrp(tx.Amount);
  return {
    hash: tx.hash ?? "",
    blockHeight: tx.ledger_index ?? null,
    timestamp: rippleTimeToIso(tx.date),
    from: tx.Account ?? null,
    to: tx.Destination ?? null,
    amount: parsed.amount,
    amountRaw: parsed.raw,
    fee: tx.Fee === undefined ? null : formatUnits(tx.Fee, 6),
    status: entry.meta?.TransactionResult === "tesSUCCESS" ? "confirmed" : entry.validated === false ? "pending" : "unknown",
    isTokenTransfer: parsed.isToken,
    tokenSymbol: parsed.isToken ? parsed.symbol : null,
    tokenContract: parsed.isToken && typeof tx.Amount === "object" ? tx.Amount.issuer : null,
  };
}

export const xrpAdapter: ChainAdapter20 = {
  chain: "xrp",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const info = await xrplCall<AccountInfoResult>("account_info", {
      account: address,
      ledger_index: "validated",
    });
    if (!info.account_data) {
      throw new ChainError(`未找到该 XRP 账户：${address}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const notes: string[] = [];
    let tokens: TokenBalance[] = [];
    try {
      const lines = await xrplCall<AccountLinesResult>("account_lines", {
        account: address,
        ledger_index: "validated",
      });
      tokens = (lines.lines ?? [])
        .filter((l) => l.balance !== "0")
        .slice(0, 20)
        .map((l) => ({
          contractAddress: l.account,
          name: null,
          symbol: l.currency,
          decimals: null,
          balance: l.balance,
          balanceRaw: l.balance,
          standard: "IOU",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: null,
        }) satisfies TokenBalance);
      if (tokens.length > 0) {
        notes.push("信任线 IOU 代币无可靠报价，只显示余额，不编造估值。");
      }
    } catch {
      notes.push("信任线代币列表暂不可用，仅展示 XRP 余额。");
    }
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      // F1（N15）：account_tx 单次 limit 上限 400（rippled 口径）；扫描模式
      // 一次取回 pages×10 笔（至多 400），无 pages 时取回 page×10 笔后切页。
      const want = (opts?.pages !== undefined && opts.pages > 0 ? opts.pages : page) * 10;
      const res = await xrplCall<AccountTxResult>("account_tx", {
        account: address,
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit: Math.min(want, 400),
        forward: false,
      });
      const all = (res.transactions ?? []).map((e) => mapXrplEntry(e));
      txHasMore = res.marker !== undefined && res.marker !== null;
      txs = opts?.pages !== undefined && opts.pages > 0
        ? all.slice(0, want)
        : all.slice((page - 1) * 10, page * 10);
    } catch {
      notes.push("最近交易列表暂不可用，仅展示余额与代币余额。");
    }
    const base: AddressInfo20 = {
      chain: "xrp",
      address,
      balance: formatUnits(info.account_data.Balance ?? "0", 6),
      balanceRaw: info.account_data.Balance ?? "0",
      symbol: "XRP",
      txCount: null,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      // F1（N15）：此前写死 false，分页永不可达；现按 rippled marker 判定
      // 上游是否还有更多（入口再按后台分页上限收口）。
      txHasMore,
      source: SOURCE,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("xrp", base);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const tx = await xrplCall<TxResult>("tx", { transaction: hash });
    if (!tx.hash) {
      throw new ChainError(`未找到该 XRP 交易：${hash}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const parsed = amountToXrp(tx.Amount);
    return {
      chain: "xrp",
      hash: tx.hash,
      status: tx.meta?.TransactionResult === "tesSUCCESS" ? "confirmed" : "unknown",
      blockHeight: tx.ledger_index ?? null,
      timestamp: rippleTimeToIso(tx.date),
      from: tx.Account ?? null,
      to: tx.Destination ?? null,
      amount: parsed.amount,
      amountRaw: parsed.raw,
      fee: tx.Fee === undefined ? null : formatUnits(tx.Fee, 6),
      feeRaw: tx.Fee ?? null,
      isTokenTransfer: parsed.isToken,
      tokenSymbol: parsed.isToken ? parsed.symbol : null,
      tokenContract: parsed.isToken && typeof tx.Amount === "object" ? tx.Amount.issuer : null,
      source: SOURCE,
      fetchedAt,
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "XRP Ledger 代币（IOU）由发行方 + 币种标识，无独立合约地址可查；请在地址页查看信任线余额列表。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const res = await xrplCall<LedgerResult>("ledger", { ledger_index: Number(height) }, opts);
    if (!res.ledger) {
      throw new ChainError(`未找到该 XRP 账本：${height}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    return {
      chain: "xrp",
      height: res.ledger.ledger_index ?? Number(height),
      hash: res.ledger_hash ?? null,
      timestamp: rippleTimeToIso(res.ledger.close_time),
      txCount: null,
      source: SOURCE,
      fetchedAt,
      extra: { totalCoins: res.ledger.total_coins ?? null },
      notes: ["XRPL 账本接口未直接返回交易数，暂不可用。"],
    };
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const res = await xrplCall<LedgerResult>("ledger", { ledger_index: "validated" }, opts);
    // 注意：最新账本号在 result 顶层（result.ledger.ledger_index 在 validated 查询下缺失）。
    const n = res.ledger_index ?? res.ledger?.ledger_index;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新账本号", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};

export type { TokenInfo20 };
