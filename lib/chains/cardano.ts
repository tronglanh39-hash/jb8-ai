/**
 * Cardano 适配器 — 数据源：Koios v1 公开 API（免 Key，POST 方式）。
 *
 * - 余额与原生资产：/address_info（utxo_set 汇总，含 asset_list）。
 * - 交易列表：/address_txs（只含哈希/高度/时间，金额与手续费为空并注明）。
 * - 交易详情：/tx_info（inputs/outputs、手续费）。
 * - 区块：/block_info；最新高度：/tip。
 * 资产名称：policy_id + asset_name 以 hex 呈现（未接元数据时显示截断指纹）。
 */
import { resolveEndpoints } from "./config";
import { fetchJsonWithTimeout, formatUnits, toIso } from "../blockchain/http";
import { attachPrices } from "./common";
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

const SOURCE = "Koios";

interface KoiosAddressInfo {
  address: string;
  balance: string;
  utxo_set?: {
    value?: string;
    asset_list?: { policy_id: string; asset_name: string; quantity: string }[];
  }[];
}

interface KoiosAddressTx {
  tx_hash: string;
  block_height: number;
  block_time: number;
}

interface KoiosTxInfo {
  tx_hash: string;
  block_height: number;
  tx_timestamp: number;
  fee: string;
  inputs?: { payment_addr?: { bech32?: string }; value?: string }[];
  outputs?: { payment_addr?: { bech32?: string }; value?: string }[];
}

interface KoiosBlockInfo {
  hash: string;
  block_height: number;
  block_time: number;
  tx_count: number;
}

interface KoiosTip {
  block_height: number;
}

async function koiosPost<T>(path: string, body: Record<string, unknown>): Promise<{ data: T; tried: number; base: string }> {
  const { urls, timeoutMs } = await resolveEndpoints("cardano");
  const data = await fetchJsonWithTimeout<T>(`${urls[0]}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    chain: "cardano" as never,
    source: SOURCE,
    timeoutMs,
  });
  return { data, tried: 1, base: urls[0] };
}

export const cardanoAdapter: ChainAdapter20 = {
  chain: "cardano",
  source: SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const { data: infos } = await koiosPost<KoiosAddressInfo[]>("/address_info", { _addresses: [address] });
    const info = infos[0];
    if (!info) {
      throw new ChainError(`未找到该 Cardano 地址：${address}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const notes: string[] = [];
    // 聚合全部 UTXO 的原生资产
    const assetMap = new Map<string, { policy: string; name: string; qty: bigint }>();
    for (const utxo of info.utxo_set ?? []) {
      for (const a of utxo.asset_list ?? []) {
        const key = `${a.policy_id}.${a.asset_name}`;
        const prev = assetMap.get(key);
        assetMap.set(key, {
          policy: a.policy_id,
          name: a.asset_name,
          qty: (prev?.qty ?? BigInt(0)) + BigInt(a.quantity),
        });
      }
    }
    const tokens: TokenBalance[] = [...assetMap.entries()].slice(0, 20).map(([key, v]) => {
      let name: string | null = null;
      try {
        name = Buffer.from(v.name, "hex").toString("utf8") || null;
      } catch {
        name = null;
      }
      return {
        contractAddress: v.policy,
        name,
        symbol: name && name.length <= 12 ? name : `${v.policy.slice(0, 8)}…${key.slice(-4)}`,
        decimals: null,
        balance: v.qty.toString(),
        balanceRaw: v.qty.toString(),
        standard: "Native Asset",
        priceUsd: null,
        valueUsd: null,
        share: null,
        coingeckoId: null,
      } satisfies TokenBalance;
    });
    if (tokens.length > 0) {
      notes.push("原生资产余额按 UTXO 集合汇总；资产名称为链上原始名称，元数据暂不可用时显示策略 ID 截断。");
    }
    let txs: TxSummary[] = [];
    let txHasMore = false;
    try {
      // P2-B：Koios 为 PostgREST 层，/address_txs 支持 limit/offset 查询参数，
      // 直接服务端分页，不再全量取回后内存切片。多取 1 行作 hasMore 探针；
      // 扫描模式（pages>0）一次取 pages×10+1 行，由入口筛选后切页。
      // 总数上游不提供，txCount 恒为 null（未知），不编造。
      const pages = opts?.pages ?? 0;
      const scanMode = pages > 0;
      const limit = scanMode ? pages * 10 + 1 : 11;
      const offset = scanMode ? 0 : (page - 1) * 10;
      const { data: list } = await koiosPost<KoiosAddressTx[]>(
        `/address_txs?limit=${limit}&offset=${offset}`,
        { _addresses: [address] },
      );
      const all = (list ?? []).map((t) => ({
        hash: t.tx_hash,
        blockHeight: t.block_height,
        timestamp: toIso(t.block_time),
        from: null,
        to: null,
        amount: null,
        amountRaw: null,
        fee: null,
        status: "confirmed" as const,
        isTokenTransfer: false,
        tokenSymbol: null,
      }));
      const want = scanMode ? pages * 10 : 10;
      txs = all.slice(0, want);
      txHasMore = all.length > want;
      notes.push("Koios 地址交易列表不含金额与手续费，仅展示哈希、高度与时间。");
    } catch {
      notes.push("最近交易列表暂不可用，仅展示余额与资产。");
    }
    const base: AddressInfo20 = {
      chain: "cardano",
      address,
      balance: formatUnits(info.balance, 6),
      balanceRaw: info.balance,
      symbol: "ADA",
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
    return attachPrices("cardano", base);
  },

  async getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { data } = await koiosPost<KoiosTxInfo[]>("/tx_info", { _tx_hashes: [hash] });
    const tx = data[0];
    if (!tx) {
      throw new ChainError(`未找到该 Cardano 交易：${hash}`, { code: "NOT_FOUND", status: 404, source: SOURCE });
    }
    const inputSum = (tx.inputs ?? []).reduce((s, i) => s + BigInt(i.value ?? "0"), BigInt(0));
    const outputSum = (tx.outputs ?? []).reduce((s, o) => s + BigInt(o.value ?? "0"), BigInt(0));
    return {
      chain: "cardano",
      hash: tx.tx_hash,
      status: "confirmed",
      blockHeight: tx.block_height,
      timestamp: toIso(tx.tx_timestamp),
      from: tx.inputs?.[0]?.payment_addr?.bech32 ?? null,
      to: tx.outputs?.[0]?.payment_addr?.bech32 ?? null,
      amount: formatUnits(outputSum, 6),
      amountRaw: outputSum.toString(),
      fee: formatUnits(tx.fee, 6),
      feeRaw: tx.fee,
      isTokenTransfer: false,
      tokenSymbol: null,
      source: SOURCE,
      fetchedAt,
      notes: [
        "金额为该笔交易的输出总额（outputs 之和），非单一接收方金额。",
        `输入总额 ${formatUnits(inputSum, 6)} ADA。`,
      ],
    };
  },

  async getToken(): Promise<never> {
    throw new ChainError(
      "Cardano 原生资产详情请在地址页查看资产列表；资产元数据（名称/符号）暂不可用。",
      { code: "NOT_SUPPORTED", status: 400, source: SOURCE },
    );
  },

  /**
   * Koios 的 /block_info 只接受区块哈希（_block_hashes），不接受高度；
   * 高度 → 哈希只能查 GET /blocks 返回的最近 1000 个区块（约 5.5 小时）。
   * 超出范围的旧高度如实报 NOT_FOUND（附原因），不编造。
   */
  async getBlock(height: number | string): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints("cardano");
    const list = await fetchJsonWithTimeout<KoiosBlockInfo[]>(`${urls[0]}/blocks`, {
      chain: "cardano" as never,
      source: SOURCE,
      timeoutMs,
    });
    const block = list.find((b) => String(b.block_height) === String(height));
    if (!block) {
      throw new ChainError(
        `未找到该 Cardano 区块：${height}（Koios /blocks 仅覆盖最近 1000 个区块；更旧的高度请用区块哈希查询）`,
        { code: "NOT_FOUND", status: 404, source: SOURCE },
      );
    }
    return {
      chain: "cardano",
      height: block.block_height,
      hash: block.hash,
      timestamp: toIso(block.block_time),
      txCount: block.tx_count,
      source: SOURCE,
      fetchedAt,
    };
  },

  async getLatestHeight(): Promise<number> {
    const { urls, timeoutMs } = await resolveEndpoints("cardano");
    const tips = await fetchJsonWithTimeout<KoiosTip[]>(`${urls[0]}/tip`, {
      chain: "cardano" as never,
      source: SOURCE,
      timeoutMs,
    });
    const n = tips[0]?.block_height;
    if (typeof n !== "number") {
      throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source: SOURCE });
    }
    return n;
  },
};

export type { TokenInfo20 };
