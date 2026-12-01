/**
 * Polkadot 适配器 — 数据源：Polkadot 公开 RPC。
 *
 * - 余额：System Account 存储项（state_getStorage），存储键推导与 SCALE 解码
 *   见 lib/chains/substrate.ts；2026-11-25 已实测验证（free=25602365886 planck）。
 * - 区块：chain_getBlockHash + chain_getBlock（交易数 = extrinsics 数量；
 *   时间戳在 Timestamp extrinsic 内，未解析，故为空）。
 * - 交易列表（P2-B）：公开 RPC 不提供，需 Subscan 索引器
 *   POST https://polkadot.api.subscan.io/api/scan/transfers（page 0 起，
 *   row=10，响应 data.count 为真实总数）。Subscan 现须 API Key（不再发新
 *   免费 Key），仅当服务端环境变量 SUBSCAN_API_KEY 存在时调用；无 key
 *   或调用失败时 txs: [] + notSupported tx-list，如实标注，不编数。
 *   生产环境 key 配置状态未核实（见 docs/PAGINATION_CONTRACT_20261130.md
 *   的 EVM Key 核实结论，同类原因：本环境无 Dashboard / API 权限可查）。
 * - 交易详情：公开 RPC 不提供按哈希查交易，getTx 仍列为不支持。
 * - DOT 为原生币，无 Token 合约。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits, rpcPostFallback, toIso } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  decodeSystemAccount,
  ss58DecodeToPubkey,
  systemAccountStorageKey,
} from "./substrate";
import {
  ChainError,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

const SOURCE = "Polkadot RPC";

async function dotRpc<T>(method: string, params: unknown[], options?: { maxAttempts?: number }): Promise<{ result: T | null; url: string; tried: number }> {
  const { urls, timeoutMs } = await resolveEndpoints("polkadot");
  return rpcPostFallback<T>(urls, method, params, { chain: "polkadot" as never, source: SOURCE, timeoutMs, maxAttempts: options?.maxAttempts });
}

function hexToNumber(hex: string | null | undefined): number | null {
  if (!hex) return null;
  const n = Number.parseInt(hex, 16);
  return Number.isNaN(n) ? null : n;
}

/** Subscan /api/scan/transfers 单笔转账（仅取映射所需字段）。 */
interface SubscanTransfer {
  hash?: string;
  block_num?: number;
  block_timestamp?: number;
  from?: string;
  to?: string;
  amount?: string;
}

interface SubscanTransfersResponse {
  data?: {
    count?: number;
    transfers?: SubscanTransfer[];
  };
}

const SUBSCAN_API = "https://polkadot.api.subscan.io";

/**
 * P2-B：Subscan 交易列表。无 key 返回 null（调用方标 notSupported）；
 * 上游失败同样返回 null（余额仍展示，不抛错阻塞）；成功返回当页交易、
 * 真实总数与 hasMore。page 为 1 起的 UI 页，Subscan 侧 page 从 0 起。
 */
async function fetchSubscanTransfers(
  address: string,
  page: number,
  pages?: number,
): Promise<{ txs: TxSummary[]; txCount: number | null; txHasMore: boolean } | null> {
  const key = process.env.SUBSCAN_API_KEY?.trim();
  if (!key) return null;
  const { timeoutMs } = await resolveEndpoints("polkadot");
  const scanMode = pages !== undefined && pages > 0;
  // 扫描模式取第 1..pages 页；单页只取 page 当页（各 1 次上游调用）。
  const pageList = scanMode ? Array.from({ length: pages as number }, (_, i) => i + 1) : [page];
  try {
    const raws = await Promise.all(
      pageList.map((p) =>
        fetchJsonWithTimeout<SubscanTransfersResponse>(`${SUBSCAN_API}/api/scan/transfers`, {
          method: "POST",
          headers: { "content-type": "application/json", "X-API-Key": key },
          body: JSON.stringify({ address, page: p - 1, row: 10 }),
          chain: "polkadot" as never,
          source: "Subscan",
          timeoutMs,
        }),
      ),
    );
    const first = raws[0]?.data;
    const total = typeof first?.count === "number" ? first.count : null;
    const all = raws.flatMap((r) =>
      (r.data?.transfers ?? []).map((t) => ({
        hash: t.hash ?? "",
        blockHeight: t.block_num ?? null,
        timestamp: toIso(t.block_timestamp),
        from: t.from ?? null,
        to: t.to ?? null,
        amount: t.amount === undefined ? null : formatUnits(t.amount, 10),
        amountRaw: t.amount ?? null,
        fee: null,
        status: "confirmed" as const,
        isTokenTransfer: false,
        tokenSymbol: "DOT",
      })),
    );
    const want = scanMode ? (pages as number) * 10 : 10;
    const txs = all.slice(0, want);
    const txHasMore =
      total !== null ? (scanMode ? want : (page - 1) * 10 + txs.length) < total : all.length > want;
    return { txs, txCount: total, txHasMore };
  } catch {
    return null;
  }
}

export const polkadotAdapter: ChainAdapter20 = {
  chain: "polkadot",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    let pubkey: Buffer;
    try {
      pubkey = ss58DecodeToPubkey(address);
    } catch (e) {
      throw new ChainError(`Polkadot 地址无效：${e instanceof Error ? e.message : address}`, {
        code: "INVALID_INPUT",
        status: 400,
        source: SOURCE,
      });
    }
    const key = systemAccountStorageKey(pubkey);
    const { result: storage, url, tried } = await dotRpc<string>("state_getStorage", [key]);
    if (storage === null) {
      throw new ChainError(`未找到该 Polkadot 账户（链上无此账户）：${address}`, {
        code: "NOT_FOUND",
        status: 404,
        source: SOURCE,
      });
    }
    const account = decodeSystemAccount(storage);
    const notes: string[] = [];
    const fb = fallbackNote(tried, url);
    if (fb) notes.push(fb);
    // P2-B：交易列表走 Subscan（有 key 时）。无 key / 调用失败时如实标注
    // 不支持，不编数；余额仍正常展示。txCount 为 Subscan 真实总数，
    // 无 key 时沿用账户 nonce（已发交易数，见旧注记）。
    const transfers = await fetchSubscanTransfers(address, Math.max(1, opts?.page ?? 1), opts?.pages);
    if (transfers === null) {
      notes.push(
        "公开 RPC 不提供地址交易列表（需 Subscan 索引器，须配置 SUBSCAN_API_KEY），仅展示余额；交易总数用账户 nonce（已发交易数）表示。",
      );
    }
    const base: AddressInfo20 = {
      chain: "polkadot",
      address,
      balance: formatUnits(account.free, 10),
      balanceRaw: account.free.toString(),
      symbol: "DOT",
      txCount: transfers?.txCount ?? account.nonce,
      txs: transfers?.txs ?? [],
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: transfers?.txHasMore ?? false,
      source: transfers === null ? SOURCE : `${SOURCE} + Subscan`,
      fetchedAt,
      notSupported: transfers === null ? ["tx-list", "tx-lookup"] : ["tx-lookup"],
      notes,
    };
    return attachPrices("polkadot", base);
  },

  async getTx(): Promise<never> {
    throw new ChainError(
      "Polkadot 交易详情暂不支持：公开 RPC 不提供按哈希查交易。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  async getToken(): Promise<never> {
    throw new ChainError("DOT 不支持 Token 合约查询（中继链原生币，无 Token 合约）。", {
      code: "NOT_SUPPORTED",
      status: 400,
      source: SOURCE,
    });
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { result: hash } = await dotRpc<string>("chain_getBlockHash", [Number(height)], opts);
    if (!hash) {
      throw new ChainError(`未找到该 Polkadot 区块：${height}`, {
        code: "NOT_FOUND",
        status: 404,
        source: SOURCE,
      });
    }
    const { result: block } = await dotRpc<{
      block?: { header?: { number?: string }; extrinsics?: unknown[] };
    }>("chain_getBlock", [hash], opts);
    const headerNumber = block?.block?.header?.number;
    return {
      chain: "polkadot",
      height: hexToNumber(headerNumber) ?? Number(height),
      hash,
      timestamp: null,
      txCount: block?.block?.extrinsics?.length ?? null,
      source: SOURCE,
      fetchedAt,
      notes: ["Polkadot 区块时间戳在 Timestamp extrinsic 内，未解析，故时间为空。"],
    };
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { result } = await dotRpc<{ number?: string }>("chain_getHeader", [], opts);
    const n = hexToNumber(result?.number);
    if (n === null) {
      throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};

export type { TokenInfo20, TxInfo20 };
