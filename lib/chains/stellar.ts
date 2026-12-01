/**
 * Stellar 适配器 — 数据源：Stellar Horizon 公开 API（免 Key）。
 *
 * - 余额与资产：/accounts/{id}（balances 含全部资产，含发行方）。
 * - 交易列表：/accounts/{id}/operations（payment 操作含金额与币种，
 *   Token 转账单独标识；按币种筛选在统一入口层按 tokenSymbol 过滤）。
 * - 交易详情：/transactions/{hash} + /transactions/{hash}/operations。
 * - 账本（区块）：/ledgers/{seq}；最新账本：/ledgers?order=desc&limit=1。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type TokenBalance,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

const SOURCE = "Stellar Horizon";

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
}

interface HorizonAccount {
  id: string;
  sequence: string;
  balances?: HorizonBalance[];
}

interface HorizonOperation {
  id: string;
  /** Horizon 分页游标（paging_token），下一页的 cursor 参数即取此值。 */
  paging_token?: string;
  type: string;
  from?: string;
  to?: string;
  amount?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
  transaction_hash?: string;
  created_at?: string;
}

interface HorizonOperationsResponse {
  _embedded?: { records?: HorizonOperation[] };
}

interface HorizonTransaction {
  hash: string;
  ledger: number;
  created_at: string;
  source_account: string;
  fee_charged: string;
  successful: boolean;
}

interface HorizonLedger {
  sequence: number;
  hash: string;
  closed_at: string;
  successful_transaction_count: number;
  failed_transaction_count: number;
  operation_count: number;
}

async function horizonGet<T>(path: string): Promise<{ data: T; tried: number; base: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("stellar");
  const data = await fetchJsonWithTimeout<T>(`${urls[0]}${path}`, {
    chain: "stellar" as never,
    source: SOURCE,
    timeoutMs,
  });
  return { data, tried: 1, base: urls[0] };
}

function mapOperation(op: HorizonOperation, fallbackHash: string): TxSummary {
  const isNative = op.asset_type === "native";
  return {
    hash: op.transaction_hash ?? fallbackHash,
    blockHeight: null,
    timestamp: op.created_at ?? null,
    from: op.from ?? null,
    to: op.to ?? null,
    amount: op.amount ?? null,
    amountRaw: op.amount ?? null,
    fee: null,
    status: "confirmed",
    isTokenTransfer: !isNative,
    tokenSymbol: isNative ? "XLM" : (op.asset_code ?? null),
    tokenContract: isNative ? null : (op.asset_issuer ?? null),
  };
}

export const stellarAdapter: ChainAdapter20 = {
  chain: "stellar",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data: account, base, tried } = await horizonGet<HorizonAccount>(
      `/accounts/${encodeURIComponent(address)}`,
    );
    const balances = account.balances ?? [];
    const native = balances.find((b) => b.asset_type === "native");
    const nativeRaw = native ? BigInt(Math.round(Number(native.balance) * 10_000_000)) : BigInt(0);
    const tokens: TokenBalance[] = balances
      .filter((b) => b.asset_type !== "native")
      .slice(0, 20)
      .map((b) => ({
        contractAddress: b.asset_issuer ?? null,
        name: null,
        symbol: b.asset_code ?? null,
        decimals: 7,
        balance: b.balance,
        balanceRaw: b.balance,
        standard: b.asset_type === "credit_alphanum12" ? "Credit Alphanum12" : "Credit Alphanum4",
        priceUsd: null,
        valueUsd: null,
        share: null,
        coingeckoId: null,
      }) satisfies TokenBalance);
    const notes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) notes.push(fb);
    if (tokens.length > 0) {
      notes.push("资产余额无可靠报价，只显示余额，不编造估值。");
    }
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      // P2-B：Horizon /operations 支持 cursor+limit 分页（order=desc）。
      // 只展示 payment 类操作：逐批取回原始操作（每批 20 条）过滤出
      // payment/path_payment，直到凑够一页 10 笔 + 1 行探针，或上游取尽；
      // 下一页游标取本页末笔 payment 操作的 paging_token（Horizon cursor
      // 为排他游标，从该 token 之后开始），不取原始批末条，避免漏笔。
      // 无状态翻页时按游标逐页走到目标页；总数上游不提供，txCount 为 null。
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const targetPages = scanMode ? scanPages : page;
      const isPayment = (op: HorizonOperation): boolean =>
        op.type === "payment" ||
        op.type === "path_payment_strict_send" ||
        op.type === "path_payment_strict_receive";
      const fetchPaymentPage = async (
        cursor: string | undefined,
      ): Promise<{ ops: TxSummary[]; hasMore: boolean; nextCursor: string | undefined }> => {
        const ops: HorizonOperation[] = [];
        let cur = cursor;
        let exhausted = false;
        // 单页最多 5 次原始拉取（防非 payment 操作占比过高时无尽循环）。
        for (let attempt = 0; attempt < 5; attempt++) {
          const qs = new URLSearchParams({ limit: "20", order: "desc" });
          if (cur) qs.set("cursor", cur);
          const { data: res } = await horizonGet<HorizonOperationsResponse>(
            `/accounts/${encodeURIComponent(address)}/operations?${qs.toString()}`,
          );
          const records = res._embedded?.records ?? [];
          for (const op of records) {
            if (isPayment(op)) ops.push(op);
          }
          if (ops.length > 10) break;
          if (records.length < 20) {
            exhausted = true;
            break;
          }
          cur = records[records.length - 1].paging_token ?? records[records.length - 1].id;
        }
        const shown = ops.slice(0, 10);
        return {
          ops: shown.map((op) => mapOperation(op, op.id)),
          hasMore: ops.length > 10 || !exhausted,
          nextCursor:
            shown.length > 0
              ? (shown[shown.length - 1].paging_token ?? shown[shown.length - 1].id)
              : cur,
        };
      };
      const collected: TxSummary[] = [];
      let cursor: string | undefined;
      let reached = false;
      for (let p = 1; p <= targetPages; p++) {
        const isLast = p === targetPages;
        const { ops, hasMore, nextCursor } = await fetchPaymentPage(cursor);
        if (isLast) {
          txs = scanMode ? [...collected, ...ops] : ops;
          txHasMore = hasMore;
          reached = true;
        } else {
          collected.push(...ops);
          if (!hasMore) break;
          cursor = nextCursor;
          if (cursor === undefined) break;
        }
      }
      if (!reached) {
        txs = scanMode ? collected.slice(0, scanPages * 10) : [];
        txHasMore = false;
      }
    } catch {
      notes.push("最近交易列表暂不可用，仅展示余额与资产。");
    }
    const baseInfo: AddressInfo20 = {
      chain: "stellar",
      address,
      balance: formatUnits(nativeRaw, 7),
      balanceRaw: nativeRaw.toString(),
      symbol: "XLM",
      txCount: null,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: SOURCE,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("stellar", baseInfo);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data: tx } = await horizonGet<HorizonTransaction>(`/transactions/${encodeURIComponent(hash)}`);
    let amount: string | null = null;
    let to: string | null = null;
    let isToken = false;
    let tokenSymbol: string | null = null;
    let tokenContract: string | null = null;
    try {
      const { data: ops } = await horizonGet<HorizonOperationsResponse>(
        `/transactions/${encodeURIComponent(hash)}/operations`,
      );
      const pay = (ops._embedded?.records ?? []).find((op) => op.type === "payment");
      if (pay) {
        amount = pay.amount ?? null;
        to = pay.to ?? null;
        isToken = pay.asset_type !== "native";
        tokenSymbol = isToken ? (pay.asset_code ?? null) : "XLM";
        tokenContract = isToken ? (pay.asset_issuer ?? null) : null;
      }
    } catch {
      // 操作列表失败不阻塞交易本身
    }
    return {
      chain: "stellar",
      hash: tx.hash,
      status: tx.successful ? "confirmed" : "failed",
      blockHeight: tx.ledger,
      timestamp: tx.created_at ?? null,
      from: tx.source_account,
      to,
      amount,
      amountRaw: amount,
      fee: formatUnits(tx.fee_charged, 7),
      feeRaw: tx.fee_charged,
      isTokenTransfer: isToken,
      tokenSymbol,
      tokenContract,
      source: SOURCE,
      fetchedAt,
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "Stellar 资产详情请在地址页查看资产列表；资产由代码 + 发行方标识，无独立合约地址可查。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  async getBlock(height: number | string): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data: ledger } = await horizonGet<HorizonLedger>(`/ledgers/${encodeURIComponent(String(height))}`);
    return {
      chain: "stellar",
      height: ledger.sequence,
      hash: ledger.hash,
      timestamp: ledger.closed_at ?? null,
      txCount: ledger.successful_transaction_count + ledger.failed_transaction_count,
      source: SOURCE,
      fetchedAt,
      extra: { operationCount: ledger.operation_count },
    };
  },

  async getLatestHeight(): Promise<number> {
    const { data } = await horizonGet<{ _embedded?: { records?: { sequence: number }[] } }>(
      "/ledgers?order=desc&limit=1",
    );
    const n = data._embedded?.records?.[0]?.sequence;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新账本号", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};

export type { TokenInfo20 };
