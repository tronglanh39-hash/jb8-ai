/**
 * Aptos 适配器 — 数据源：Aptos REST API v1（免 Key）。
 *
 * - 余额：CoinStore<0x1::aptos_coin::AptosCoin> 资源。
 * - 代币：账户 resources 枚举全部 CoinStore（全量代币余额）。
 * - 交易列表：/accounts/{address}/transactions（entry function coin::transfer
 *   时解析金额，其余类型金额为空并注明）。
 * - Token 详情：CoinInfo 资源（名称/符号/精度/供应量）。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonFallback, formatUnits } from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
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

const SOURCE = "Aptos REST API";
const APT_COIN = "0x1::aptos_coin::AptosCoin";

interface AptosResource {
  type: string;
  data: { coin?: { value?: string } };
}

interface AptosCoinInfo {
  data: {
    decimals?: number;
    name?: string;
    symbol?: string;
    supply?: { vec?: { integer?: { value?: string } }[] };
  };
}

interface AptosTx {
  hash: string;
  sender: string;
  success: boolean;
  version?: string;
  /** 该账户的 sequence number（翻页游标；缺失时无法继续向后翻页）。 */
  sequence_number?: string;
  timestamp?: string;
  gas_used?: string;
  gas_unit_price?: string;
  payload?: { function?: string; arguments?: unknown[] };
}

interface AptosBlock {
  block_height: string;
  block_hash: string;
  block_timestamp: string;
  transactions?: unknown[];
}

interface AptosLedgerInfo {
  block_height: string;
}

async function aptosGet<T>(path: string, options?: { maxAttempts?: number }): Promise<{ data: T; tried: number; base: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("aptos");
  return fetchJsonFallback<T>(urls, path, { chain: "aptos" as never, source: SOURCE, timeoutMs, maxAttempts: options?.maxAttempts });
}

function parseCoinStoreType(type: string): string | null {
  const m = type.match(/^0x1::coin::CoinStore<(.+)>$/);
  return m ? m[1] : null;
}

function coinLabel(coinType: string): { symbol: string; coingeckoId: string | null } {
  if (coinType === APT_COIN) return { symbol: "APT", coingeckoId: "aptos" };
  const parts = coinType.split("::");
  const name = parts[parts.length - 1] ?? coinType;
  return { symbol: name.length > 12 ? `${name.slice(0, 8)}…` : name, coingeckoId: null };
}

function toIsoMicroseconds(microseconds: string | undefined): string | null {
  if (!microseconds) return null;
  const ms = Number(BigInt(microseconds) / BigInt(1000));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function mapAptosTx(tx: AptosTx): TxSummary {
  let amount: string | null = null;
  let amountRaw: string | null = null;
  let to: string | null = null;
  if (tx.payload?.function === "0x1::coin::transfer") {
    const args = tx.payload.arguments ?? [];
    if (typeof args[0] === "string") to = args[0];
    if (typeof args[1] === "string") {
      amountRaw = args[1];
      amount = formatUnits(args[1], 8);
    }
  }
  const gasUsed = tx.gas_used ? BigInt(tx.gas_used) : null;
  const gasPrice = tx.gas_unit_price ? BigInt(tx.gas_unit_price) : null;
  const fee = gasUsed !== null && gasPrice !== null ? formatUnits(gasUsed * gasPrice, 8) : null;
  return {
    hash: tx.hash,
    blockHeight: tx.version ? Number(tx.version) : null,
    timestamp: toIsoMicroseconds(tx.timestamp),
    from: tx.sender,
    to,
    amount,
    amountRaw,
    fee,
    status: tx.success ? "confirmed" : "failed",
    isTokenTransfer: false,
    tokenSymbol: amount !== null ? "APT" : null,
  };
}

export const aptosAdapter: ChainAdapter20 = {
  chain: "aptos",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data: resources, base, tried } = await aptosGet<AptosResource[]>(
      `/accounts/${encodeURIComponent(address)}/resources`,
    );
    const stores = resources.filter((r) => r.type.startsWith("0x1::coin::CoinStore<"));
    const aptStore = stores.find((r) => parseCoinStoreType(r.type) === APT_COIN);
    const aptRaw = aptStore?.data?.coin?.value ?? "0";
    const tokens: TokenBalance[] = stores
      .filter((r) => parseCoinStoreType(r.type) !== APT_COIN)
      .map((r) => {
        const coinType = parseCoinStoreType(r.type) ?? r.type;
        const { symbol } = coinLabel(coinType);
        const raw = r.data?.coin?.value ?? "0";
        return {
          contractAddress: coinType,
          name: null,
          symbol,
          decimals: null,
          balance: raw,
          balanceRaw: raw,
          standard: "CoinStore",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: null,
        } satisfies TokenBalance;
      })
      .filter((t) => t.balanceRaw !== "0")
      .slice(0, 20);
    const notes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) notes.push(fb);
    // P2-B：/accounts/{address}/transactions 按账户 sequence number 分页
    // （start = 起始 sequence number，缺省为最新，返回按 sequence 降序；
    // 下一页 start = 上页末笔 sequence_number - 1；多取 1 行作 hasMore 探针）。
    // 共享 http 助手不回传 X-APTOS-CURSOR 响应头（lib/blockchain/http.ts，
    // 本包范围外），故用 sequence_number 算术游标；总数上游不提供，txCount 为 null。
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const targetPages = scanMode ? scanPages : page;
      const collected: TxSummary[] = [];
      let start: string | undefined;
      let reached = false;
      for (let p = 1; p <= targetPages; p++) {
        const isLast = p === targetPages;
        const limit = isLast ? 11 : 10;
        const qs = new URLSearchParams({ limit: String(limit) });
        if (start !== undefined) qs.set("start", start);
        const { data: txList } = await aptosGet<AptosTx[]>(
          `/accounts/${encodeURIComponent(address)}/transactions?${qs.toString()}`,
        );
        const rows = txList ?? [];
        if (isLast) {
          const pageRows = scanMode ? [...collected, ...rows.map(mapAptosTx)] : rows.map(mapAptosTx);
          txHasMore = pageRows.length > (scanMode ? scanPages * 10 : 10);
          txs = pageRows.slice(0, scanMode ? scanPages * 10 : 10);
          reached = true;
        } else {
          collected.push(...rows.map(mapAptosTx));
          if (rows.length === 0) break;
          const lastSeq = rows[rows.length - 1].sequence_number;
          if (lastSeq === undefined) break;
          try {
            start = (BigInt(lastSeq) - BigInt(1)).toString();
          } catch {
            break;
          }
        }
      }
      if (!reached) {
        // 游标中断或中途取尽：目标页无数据（扫描模式只返回已收集部分）。
        txs = scanMode ? collected.slice(0, scanPages * 10) : [];
        txHasMore = false;
      }
    } catch {
      notes.push("最近交易列表暂不可用，仅展示余额与代币余额。");
    }
    if (tokens.length > 0) {
      notes.push("代币余额只显示币种类型，未展示精度与估值（CoinInfo 元数据需另查）。");
    }
    const baseInfo: AddressInfo20 = {
      chain: "aptos",
      address,
      balance: formatUnits(aptRaw, 8),
      balanceRaw: aptRaw,
      symbol: "APT",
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
    return attachPrices("aptos", baseInfo);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data: tx } = await aptosGet<AptosTx>(`/transactions/by_hash/${encodeURIComponent(hash)}`);
    const mapped = mapAptosTx(tx);
    const gasUsed = tx.gas_used ? BigInt(tx.gas_used) : null;
    const gasPrice = tx.gas_unit_price ? BigInt(tx.gas_unit_price) : null;
    const feeRaw = gasUsed !== null && gasPrice !== null ? (gasUsed * gasPrice).toString() : null;
    return {
      chain: "aptos",
      hash: tx.hash,
      status: tx.success ? "confirmed" : "failed",
      blockHeight: tx.version ? Number(tx.version) : null,
      timestamp: toIsoMicroseconds(tx.timestamp),
      from: tx.sender,
      to: mapped.to,
      amount: mapped.amount,
      amountRaw: mapped.amountRaw,
      fee: mapped.fee,
      feeRaw,
      isTokenTransfer: false,
      tokenSymbol: mapped.tokenSymbol,
      source: SOURCE,
      fetchedAt,
      notes:
        mapped.amount === null
          ? ["该交易不是 coin::transfer，金额未解析；blockHeight 此处为交易 version。"]
          : ["blockHeight 此处为交易 version（Aptos 交易序号）。"],
    };
  },

  async getToken(coinType: string): Promise<TokenInfo20> {
    const fetchedAt = new Date().toISOString();
    const m = coinType.trim().match(/^(0x[0-9a-fA-F]+)::([A-Za-z0-9_]+)::([A-Za-z0-9_]+)$/);
    if (!m) {
      throw new ChainError(
        "Aptos 代币查询须输入完整币种类型，如 0x1::aptos_coin::AptosCoin。",
        { code: "INVALID_INPUT", status: 400, source: SOURCE },
      );
    }
    const moduleAddress = m[1];
    const { data } = await aptosGet<AptosCoinInfo>(
      `/accounts/${moduleAddress}/resource/0x1::coin::CoinInfo<${encodeURIComponent(coinType.trim())}>`,
    );
    const supplyRaw = data.data?.supply?.vec?.[0]?.integer?.value ?? null;
    const decimals = typeof data.data?.decimals === "number" ? data.data.decimals : null;
    return {
      chain: "aptos",
      contractAddress: coinType.trim(),
      name: data.data?.name ?? null,
      symbol: data.data?.symbol ?? null,
      decimals,
      totalSupply:
        supplyRaw === null || decimals === null ? null : formatUnits(supplyRaw, decimals),
      totalSupplyRaw: supplyRaw,
      holders: null,
      standard: "CoinStore",
      source: SOURCE,
      fetchedAt,
      notSupported: ["holders"],
      notes: ["Aptos 不提供持有人数；持有人数需接索引数据源。"],
    };
  },

  async getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data } = await aptosGet<AptosBlock>(`/blocks/by_height/${encodeURIComponent(String(height))}`, opts);
    return {
      chain: "aptos",
      height: Number.parseInt(data.block_height, 10),
      hash: data.block_hash,
      timestamp: toIsoMicroseconds(data.block_timestamp),
      txCount: data.transactions?.length ?? null,
      source: SOURCE,
      fetchedAt,
    };
  },

  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { data } = await aptosGet<AptosLedgerInfo>("/", opts);
    const n = Number.parseInt(data.block_height, 10);
    if (!Number.isInteger(n)) {
      throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};
