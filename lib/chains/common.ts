/**
 * 适配器共用小工具：备用节点标注、交易方向判定、代币估值汇总、交易筛选。
 */
import { createHash } from "node:crypto";
import { formatUnits } from "../blockchain/http";
import { getPrices } from "./price";
import type { AddressInfo20, ChainId20, TokenBalance, TxSummary } from "./types";
import { CHAIN_METAS } from "./types";
import { base58Encode } from "./substrate";

/** 命中非首选端点时在 notes 里如实标注（只写 host，不含密钥）。 */
export function fallbackNote(tried: number, url: string): string | null {
  if (tried <= 1) return null;
  try {
    return `主节点不可用，已自动切换到备用节点 ${new URL(url).host}（第 ${tried} 个节点）。`;
  } catch {
    return `主节点不可用，已自动切换到备用节点（第 ${tried} 个节点）。`;
  }
}

export function directionOf(
  from: string | null,
  to: string | null,
  address: string,
): "in" | "out" | "self" | "unknown" {
  const lower = address.toLowerCase();
  const f = from?.toLowerCase() === lower;
  const t = to?.toLowerCase() === lower;
  if (f && t) return "self";
  if (t) return "in";
  if (f) return "out";
  return "unknown";
}

/**
 * TRON 十六进制地址（41 开头，21 字节）转 Base58Check。
 * TronGrid 返回的 owner/to/receiver 地址一律是 41… 十六进制，而用户输入
 * 是 Base58（T…）：不归一化就永远比对不上，全部交易都会判为 unknown
 * （2026-11-25 D 组实测：TRON 两地址第 1 页 10 笔全为 unknown，根因在此）。
 * 本函数原在 lib/chains/wrapped.ts，移到此处供方向判定共用；
 * wrapped.ts 仍会重新导出，保持旧导入路径可用。
 */
export function tronHexToBase58(hex: string): string | null {
  try {
    const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
    const bytes = Buffer.from(clean, "hex");
    if (bytes.length !== 21 || bytes[0] !== 0x41) return null;
    const checksum = createHash("sha256")
      .update(createHash("sha256").update(bytes).digest())
      .digest()
      .subarray(0, 4);
    return base58Encode(Buffer.concat([bytes, checksum]));
  } catch {
    return null;
  }
}

/** 单个地址按链归一化：TRON 的 41… 十六进制转 Base58，其余链原样返回。 */
export function normalizeAddressForChain(chain: ChainId20, address: string | null | undefined): string | null {
  if (!address) return null;
  if (chain === "tron" && /^41[0-9a-fA-F]{40}$/.test(address)) {
    return tronHexToBase58(address) ?? address;
  }
  return address;
}

/**
 * 按链归一化的方向判定：TRON 先把 from/to 的十六进制转 Base58 再比对。
 * 非 TRON 链与旧 directionOf 完全一致。
 */
export function directionOfForChain(
  chain: ChainId20,
  from: string | null,
  to: string | null,
  address: string,
): "in" | "out" | "self" | "unknown" {
  if (chain === "tron") {
    return directionOf(
      normalizeAddressForChain("tron", from),
      normalizeAddressForChain("tron", to),
      address,
    );
  }
  return directionOf(from, to, address);
}

/**
 * 多地址方向判定（UTXO 链用）：按全部输入/输出地址集合判定。
 * 被查地址只在输入里 → out；只在输出里 → in；两边都有 → self；
 * 两边都没有 → unknown（调用方据此过滤掉与被查地址无关的交易）。
 * from/to 只有一个地址时用 directionOf；有全量集合时必须用本函数。
 */
export function directionOfMulti(
  fromAddresses: string[] | undefined,
  toAddresses: string[] | undefined,
  address: string,
): "in" | "out" | "self" | "unknown" {
  const lower = address.toLowerCase();
  const f = (fromAddresses ?? []).some((a) => a.toLowerCase() === lower);
  const t = (toAddresses ?? []).some((a) => a.toLowerCase() === lower);
  if (f && t) return "self";
  if (t) return "in";
  if (f) return "out";
  return "unknown";
}

/** 该笔交易是否提供了全量输入/输出地址集合（UTXO 适配器提供）。 */
export function hasFullAddressSets(tx: {
  inputAddresses?: string[];
  outputAddresses?: string[];
}): boolean {
  return (tx.inputAddresses?.length ?? 0) > 0 || (tx.outputAddresses?.length ?? 0) > 0;
}

/**
 * 给地址结果补报价：原生币单价 + 各代币单价/估值 + 总资产估值。
 *
 * 总估值规则（2026-11-25 D 组修正，旧规则见 git 历史）：
 * 旧规则要求原生币与“每一个”代币都有报价才计算总估值；TRON 地址常带
 * 无报价的空投/垃圾币（如 TJt1 的 @SBQB），一个无报价代币就让整个总
 * 估值落空，页面只剩“暂无报价”——这正是用户报的 TRON 报价问题。
 * 新规则：总估值 = 全部“已报价”资产之和；无报价的代币不计入，并在
 * excludedFromTotal 中列出、页面如实标注；没有任何资产有报价时才为 null。
 * totalChange24h 为已报价资产按估值加权的 24h 涨跌幅。
 */
export async function attachPrices(
  chain: ChainId20,
  info: AddressInfo20,
): Promise<AddressInfo20> {
  const meta = CHAIN_METAS[chain];
  const tokenIds = info.tokens
    .map((t) => t.coingeckoId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const ids = [...new Set([meta.coingeckoId, ...tokenIds])];
  let priceMap: Record<string, { usd: number; change24h?: number | null } | null> = {};
  let priceSource = "none";
  let priceSources: Record<string, string> = {};
  try {
    const res = await getPrices(ids);
    priceMap = res.prices;
    priceSource = res.source;
    priceSources = res.sources ?? {};
  } catch {
    priceMap = {};
  }
  const nativeQuote = priceMap[meta.coingeckoId] ?? null;
  const priceUsd = nativeQuote?.usd ?? null;
  const priceChange24h = nativeQuote?.change24h ?? null;
  const nativeValue =
    priceUsd === null ? null : Number(info.balance) * priceUsd;

  let total = 0;
  let pricedAnything = false;
  let changeWeightSum = 0;
  let changeWeighted = 0;
  const excludedFromTotal: string[] = [];
  if (nativeValue !== null) {
    total += nativeValue;
    pricedAnything = true;
    if (priceChange24h !== null) {
      changeWeightSum += nativeValue;
      changeWeighted += nativeValue * priceChange24h;
    }
  }
  const tokens: TokenBalance[] = info.tokens.map((t) => {
    const quote = t.coingeckoId ? (priceMap[t.coingeckoId] ?? null) : null;
    const p = quote?.usd ?? null;
    const change = quote?.change24h ?? null;
    const value = p === null ? null : Number(t.balance) * p;
    if (value === null) {
      if (t.balance !== "0") {
        excludedFromTotal.push(t.symbol ?? t.contractAddress ?? "unknown-token");
      }
    } else {
      total += value;
      pricedAnything = true;
      if (change !== null) {
        changeWeightSum += value;
        changeWeighted += value * change;
      }
    }
    return {
      ...t,
      priceUsd: p,
      valueUsd: value,
      share: null,
      change24h: change,
      priceSource: t.coingeckoId ? (priceSources[t.coingeckoId] ?? null) : null,
    };
  });
  const totalValueUsd = pricedAnything ? total : null;
  const totalChange24h =
    totalValueUsd !== null && changeWeightSum > 0 ? changeWeighted / changeWeightSum : null;
  for (const t of tokens) {
    t.share =
      totalValueUsd !== null && totalValueUsd > 0 && t.valueUsd !== null
        ? t.valueUsd / totalValueUsd
        : null;
  }
  const sources = [...new Set(Object.values(priceSources))];
  return {
    ...info,
    tokens,
    priceUsd,
    priceChange24h,
    totalChange24h,
    priceSource: priceUsd === null && sources.length === 0 ? null : priceSource,
    priceSources: sources,
    excludedFromTotal,
    totalValueUsd,
  };
}

export interface TxFilters {
  /** 发送方（子串匹配，TRON 十六进制与 Base58 均可）。 */
  from?: string;
  /** 接收方（子串匹配）。 */
  to?: string;
  /** 交易状态：confirmed | failed | pending。 */
  status?: string;
  /** P2-F E-11：方向 in（转入）/ out（转出）/ self（自转），相对被查地址；
   * 方向未知（unknown）的交易不命中任一方向（与金额为空时不参与金额筛选同理）。 */
  direction?: string;
  /** 最小金额（按 amount 数值比较；金额为空的交易不参与金额筛选时被排除）。 */
  minAmount?: number;
  /** 最大金额。 */
  maxAmount?: number;
  /** 起始日期（含，YYYY-MM-DD）。 */
  dateFrom?: string;
  /** 截止日期（含，YYYY-MM-DD）。 */
  dateTo?: string;
}

/**
 * 对已加载的交易列表做筛选（结果页筛选栏用）。注意：筛选只作用于当前
 * 已加载的页内交易（上游分页接口不支持任意条件组合查询），页面须如实
 * 标注这一点；TRON 的日期范围另有上游参数直通（见 wrapped.ts）。
 */
export function applyTxFilters(
  txs: TxSummary[],
  chain: ChainId20,
  filters: TxFilters,
): TxSummary[] {
  const fromQ = (filters.from ?? "").trim().toLowerCase();
  const toQ = (filters.to ?? "").trim().toLowerCase();
  const statusQ = (filters.status ?? "").trim();
  const directionQ = (filters.direction ?? "").trim();
  const dateFromMs = filters.dateFrom ? Date.parse(`${filters.dateFrom}T00:00:00Z`) : Number.NaN;
  const dateToMs = filters.dateTo ? Date.parse(`${filters.dateTo}T23:59:59.999Z`) : Number.NaN;
  return txs.filter((t) => {
    if (fromQ) {
      const from = (normalizeAddressForChain(chain, t.from) ?? t.from ?? "").toLowerCase();
      if (!from.includes(fromQ) && !(t.from ?? "").toLowerCase().includes(fromQ)) return false;
    }
    if (toQ) {
      const to = (normalizeAddressForChain(chain, t.to) ?? t.to ?? "").toLowerCase();
      if (!to.includes(toQ) && !(t.to ?? "").toLowerCase().includes(toQ)) return false;
    }
    if (statusQ && t.status !== statusQ) return false;
    if (directionQ && t.direction !== directionQ) return false;
    if (filters.minAmount !== undefined || filters.maxAmount !== undefined) {
      const amount = t.amount === null ? Number.NaN : Number(t.amount);
      if (!Number.isFinite(amount)) return false;
      if (filters.minAmount !== undefined && amount < filters.minAmount) return false;
      if (filters.maxAmount !== undefined && amount > filters.maxAmount) return false;
    }
    if (Number.isFinite(dateFromMs) || Number.isFinite(dateToMs)) {
      const ts = t.timestamp ? Date.parse(t.timestamp) : Number.NaN;
      if (!Number.isFinite(ts)) return false;
      if (Number.isFinite(dateFromMs) && ts < dateFromMs) return false;
      if (Number.isFinite(dateToMs) && ts > dateToMs) return false;
    }
    return true;
  });
}

export { formatUnits };
