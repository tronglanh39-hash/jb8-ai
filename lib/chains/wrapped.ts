/**
 * TRON / Solana 适配器包装：在已有 lib/blockchain 适配器（只读复用，不改）
 * 的基础上补 Token 余额、报价与最新高度。
 *
 * - TRON：TronGrid /v1/accounts/{address} 的 trc20 字段返回全量 TRC-20 余额，
 *   再用 /v1/trc20/info 批量取名称/符号/精度；USDT 标 coingeckoId=tether。
 * - Solana：RPC getTokenAccountsByOwner 返回全量 SPL Token 账户余额；
 *   名称/符号需 Metaplex 元数据，未接时只显示 Mint 地址。
 * - TRON 交易/区块：TronGrid V1 API 没有 /v1/transactions/{hash} 与
 *   /v1/blocks/{number}（实测 404），故改走全节点 /wallet/gettransactionbyid、
 *   /wallet/gettransactioninfobyid、/wallet/getblockbynum，失败时换 Tronscan
 *   /api/transaction-info、/api/block。注意：/wallet 系列从本机 VM 出口会
 *   超时（2026-11-25 实测），Tronscan 免费档限 3 RPS（本机 IP 已被限流 429）；
 *   两者都可能在 Workers 出口表现不同，失败时如实报错，不回退伪造数据。
 *   最新高度（getLatestHeight）双源并行竞速：顺序尝试会把预算耗在挂起的
 *   TronGrid 上，导致首页竞速截断后显示“暂无”，故两路同时发起、先成功者为准。
 */
import { tronAdapter } from "../blockchain/tron";
import { solanaAdapter } from "../blockchain/solana";
import { resolveEndpoints } from "./config";
import { fetchJsonFallback, fetchJsonWithTimeout, formatUnits, rpcPostFallback, toIso, toIsoMs } from "../blockchain/http";
import { attachPrices, fallbackNote, normalizeAddressForChain, tronHexToBase58 } from "./common";
import {
  ChainError,
  coerceNotSupportedFeatures,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type TokenBalance,
  type TxInfo20,
  type TxStatus,
  type TxSummary,
} from "./types";

export { tronHexToBase58 };

const TRON_SOURCE = "TronGrid";
const SOLANA_SOURCE = "Solana RPC";

/* ---------------- TRON ---------------- */

interface TronAccountRecord {
  address?: string;
  balance?: number;
  trc20?: Record<string, string>[];
}

interface TronAccountResponse {
  data?: TronAccountRecord[];
  success: boolean;
}

interface Trc20Info {
  data?: {
    contract_address: string;
    name?: string;
    symbol?: string;
    decimals?: string;
  }[];
  success: boolean;
}

/** TRON 稳定币合约 → CoinGecko id（USDT 旧有；2026-11-25 D 组补 USDC）。 */
const TRON_STABLE_COINGECKO: Record<string, string> = {
  TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: "tether",
  TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8: "usd-coin",
};

/**
 * P1 E-3：已知代币的链上精度（trc20/info 实测：USDT/USDC 在 TRON 上
 * 均为 6 位小数）。元数据接口 429 失败时，仅这两个已知合约可用该值
 * 兜底；未知合约绝不猜精度（decimals 置 null、显示原值）。
 */
const TRON_KNOWN_DECIMALS: Record<string, number> = {
  TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: 6,
  TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8: 6,
};

interface TronTrc20Meta {
  name?: string;
  symbol?: string;
  decimals?: string;
}

/**
 * 用已取回的账户 trc20 字段建代币余额行（不再重复调一次账户接口，
 * 旧实现调了两次账户接口，白白多一次 TronGrid 请求与一次 429 风险）。
 * 元数据批量取一次 /v1/trc20/info；失败不阻塞余额展示。
 */
async function buildTronTokens(
  entries: { contract: string; raw: string }[],
  urls: string[],
  opts: { chain: never; source: string; headers: Record<string, string>; timeoutMs: number },
): Promise<TokenBalance[]> {
  if (entries.length === 0) return [];
  const sliced = entries.slice(0, 10);
  const meta = new Map<string, TronTrc20Meta>();
  try {
    const list = sliced.map((e) => e.contract).join(",");
    const { data } = await fetchJsonFallback<Trc20Info>(
      urls,
      `/v1/trc20/info?contract_list=${encodeURIComponent(list)}`,
      opts,
    );
    for (const d of data.data ?? []) {
      meta.set(d.contract_address, d);
    }
  } catch {
    // 元数据失败不阻塞余额展示。
  }
  return sliced.map((e) => {
    const m = meta.get(e.contract);
    // P1 E-3：元数据取不到时不猜精度（旧代码默认 6 会把 2 位精度的
    // @SBQB 888888 显示成 0.888888，与链上 8888.88 不符）：decimals
    // 置 null、余额显示原值，前端标注“精度暂不可用”。已知稳定币
    // （USDT/USDC，链上精度恒为 6）可用已知值兜底。
    const decimals =
      m?.decimals
        ? Number.parseInt(m.decimals, 10)
        : (TRON_KNOWN_DECIMALS[e.contract] ?? null);
    const decimalsOk = decimals !== null && Number.isFinite(decimals);
    return {
      contractAddress: e.contract,
      name: m?.name ?? null,
      symbol: m?.symbol ?? null,
      decimals: decimalsOk ? decimals : null,
      balance: decimalsOk ? formatUnits(e.raw, decimals as number) : e.raw,
      balanceRaw: e.raw,
      standard: "TRC-20",
      priceUsd: null,
      valueUsd: null,
      share: null,
      coingeckoId: TRON_STABLE_COINGECKO[e.contract] ?? null,
    } satisfies TokenBalance;
  });
}

async function fetchTronTokenMetaMap(
  contracts: string[],
  urls: string[],
  opts: { chain: never; source: string; headers: Record<string, string>; timeoutMs: number },
): Promise<Map<string, TronTrc20Meta>> {
  const map = new Map<string, TronTrc20Meta>();
  const list = [...new Set(contracts.filter(Boolean))];
  if (list.length === 0) return map;
  try {
    const { data } = await fetchJsonFallback<Trc20Info>(
      urls,
      `/v1/trc20/info?contract_list=${encodeURIComponent(list.join(","))}`,
      opts,
    );
    for (const d of data.data ?? []) map.set(d.contract_address, d);
  } catch {
    // 元数据失败不阻塞交易展示（符号/精度缺失时只显示合约地址）。
  }
  return map;
}

interface TronRawTx {
  txID: string;
  blockNumber?: number;
  block_timestamp?: number;
  ret?: { contractRet?: string; fee?: number }[];
  raw_data?: {
    contract?: {
      type?: string;
      parameter?: { value?: Record<string, unknown> };
    }[];
  };
}

interface TronTxListResponse {
  data?: TronRawTx[];
  meta?: { total?: number; fingerprint?: string };
  success: boolean;
}

function tronStr(value: Record<string, unknown>, key: string): string | null {
  const v = value[key];
  return typeof v === "string" && v.length > 0 ? v : null;
}

function tronNum(value: Record<string, unknown>, key: string): number | null {
  const v = value[key];
  return typeof v === "number" ? v : null;
}

/**
 * TRON 原生交易映射（2026-11-25 D 组重写，替代旧适配器的 mapTx）。
 * 关键修正：
 * - TronGrid 返回的 owner/to/receiver 一律是 41… 十六进制，必须先转
 *   Base58 再展示与判定方向，否则全部交易判为 unknown（A5b 根因）。
 * - TriggerSmartContract 的 TRC-20 transfer（a9059cbb）要解出真实接收方
 *   与金额、标出代币，否则 to/amount 全为空。
 * - 质押/解质押/投票等非转移类合约调用标 isTransfer=false，结果页只
 *   显示类型标签，不显示误导性的 In/Out。
 */
/**
 * P1 E-3：TRC-10 资产元数据（名称/简称/精度）。TransferAssetContract 的
 * value.asset_name 是资产 id（如 "1005190"），精度各异，必须按链上
 * precision 换算，绝不猜。端点 GET /v1/assets/{id}（TronGrid，实测
 * 2026-11-30 返回 {data:[{id, abbr:"ha138com", name:"DuGame",
 * precision:6, ...}]}）；失败返回空（调用方金额置 null、只留原值）。
 */
interface TronTrc10Meta {
  name?: string;
  abbr?: string;
  precision?: number;
}

async function fetchTronTrc10MetaMap(
  assetIds: string[],
  urls: string[],
  opts: { chain: never; source: string; headers: Record<string, string>; timeoutMs: number },
): Promise<Map<string, TronTrc10Meta>> {
  const map = new Map<string, TronTrc10Meta>();
  const list = [...new Set(assetIds.filter(Boolean))];
  if (list.length === 0) return map;
  const settled = await Promise.allSettled(
    list.map(async (id) => {
      const { data } = await fetchJsonFallback<{ data?: { id?: number; name?: string; abbr?: string; precision?: number }[] }>(
        urls,
        `/v1/assets/${encodeURIComponent(id)}`,
        opts,
      );
      return { id, meta: data.data?.[0] };
    }),
  );
  for (const s of settled) {
    if (s.status === "fulfilled" && s.value.meta) map.set(s.value.id, s.value.meta);
  }
  return map;
}

function mapTronNativeTx(
  tx: TronRawTx,
  tokenMeta: Map<string, TronTrc20Meta>,
  trc10Meta?: Map<string, TronTrc10Meta>,
): TxSummary {
  const contract = tx.raw_data?.contract?.[0];
  const type = contract?.type ?? "";
  const value = contract?.parameter?.value ?? {};
  const owner = normalizeAddressForChain("tron", tronStr(value, "owner_address"));
  const fee = tx.ret?.[0]?.fee;
  const contractRet = tx.ret?.[0]?.contractRet;
  const status: TxStatus =
    contractRet === "SUCCESS" ? "confirmed" : contractRet ? "failed" : "unknown";
  const base: TxSummary = {
    hash: tx.txID,
    blockHeight: tx.blockNumber ?? null,
    timestamp: toIsoMs(tx.block_timestamp),
    from: owner,
    to: null,
    amount: null,
    amountRaw: null,
    fee: fee === undefined ? null : formatUnits(fee, 6),
    status,
    isTokenTransfer: false,
    tokenSymbol: null,
    isTransfer: false,
    txType: type || null,
  };
  const toAddr = tronStr(value, "to_address");
  const receiver = tronStr(value, "receiver_address");
  if (type === "TransferContract") {
    const amount = tronNum(value, "amount");
    return {
      ...base,
      to: normalizeAddressForChain("tron", toAddr),
      amount: amount === null ? null : formatUnits(amount, 6),
      amountRaw: amount === null ? null : String(amount),
      isTransfer: true,
      txType: "Transfer",
    };
  }
  if (type === "TransferAssetContract") {
    // P1 E-3：TRC-10 按链上 precision 换算并显示真实简称。实测
    // （2026-11-30，TronGrid）：资产 1005190（DuGame / ha138com）
    // precision=6，500000000 原值 = 500 ha138com。元数据取不到时
    // 金额置 null、只留原值与资产 id，绝不显示“—”也不猜精度。
    const amount = tronNum(value, "amount");
    const assetId = tronStr(value, "asset_name");
    const meta = assetId ? trc10Meta?.get(assetId) : undefined;
    const precision = typeof meta?.precision === "number" ? meta.precision : null;
    return {
      ...base,
      to: normalizeAddressForChain("tron", toAddr),
      amount: amount === null || precision === null ? null : formatUnits(amount, precision),
      amountRaw: amount === null ? null : String(amount),
      isTokenTransfer: true,
      tokenSymbol: meta?.abbr ?? meta?.name ?? null,
      tokenContract: assetId,
      isTransfer: true,
      txType: "TRC-10 Transfer",
    };
  }
  if (type === "TriggerSmartContract") {
    const dataHex = tronStr(value, "data");
    const contractAddress = tronStr(value, "contract_address");
    const decoded = dataHex ? decodeTrc20TransferData(dataHex) : { to: null, amountRaw: null };
    if (decoded.to) {
      const tokenContract = normalizeAddressForChain("tron", contractAddress);
      const meta = tokenContract ? tokenMeta.get(tokenContract) : undefined;
      // P1 E-3：元数据缺失时不猜精度（旧代码默认 6）：金额置 null、
      // 只留原值与合约地址；符号缺失时前端不再回退显示 TRX。
      // 已知稳定币（USDT/USDC，链上精度恒为 6）可用已知值兜底。
      const decimals = meta?.decimals
        ? Number.parseInt(meta.decimals, 10)
        : tokenContract
          ? (TRON_KNOWN_DECIMALS[tokenContract] ?? null)
          : null;
      return {
        ...base,
        to: decoded.to,
        amount:
          decoded.amountRaw && decimals !== null && Number.isFinite(decimals)
            ? formatUnits(decoded.amountRaw, decimals)
            : null,
        amountRaw: decoded.amountRaw,
        isTokenTransfer: true,
        tokenSymbol: meta?.symbol ?? null,
        tokenContract,
        isTransfer: true,
        txType: "TRC-20 Transfer",
      };
    }
    return { ...base, to: normalizeAddressForChain("tron", toAddr), txType: "Contract Call" };
  }
  if (
    type === "FreezeBalanceContract" ||
    type === "UnfreezeBalanceContract" ||
    type === "FreezeBalanceV2Contract" ||
    type === "UnfreezeBalanceV2Contract"
  ) {
    const amount = tronNum(value, "frozen_balance") ?? tronNum(value, "unfreeze_balance") ?? tronNum(value, "balance");
    return {
      ...base,
      to: normalizeAddressForChain("tron", receiver ?? toAddr),
      amount: amount === null ? null : formatUnits(amount, 6),
      amountRaw: amount === null ? null : String(amount),
      txType: type.replace("Contract", ""),
    };
  }
  if (type === "DelegateResourceContract" || type === "UnDelegateResourceContract") {
    const amount = tronNum(value, "balance");
    return {
      ...base,
      to: normalizeAddressForChain("tron", receiver ?? toAddr),
      amount: amount === null ? null : formatUnits(amount, 6),
      amountRaw: amount === null ? null : String(amount),
      txType: type.replace("Contract", ""),
    };
  }
  return {
    ...base,
    to: normalizeAddressForChain("tron", receiver ?? toAddr),
  };
}

interface TronTrc20Tx {
  transaction_id: string;
  block_number?: number;
  block_timestamp?: number;
  from: string;
  to: string;
  value: string;
  type?: string;
  token_info?: { symbol?: string; decimals?: number; address?: string };
}

interface TronTrc20ListResponse {
  data?: TronTrc20Tx[];
  meta?: { fingerprint?: string };
  success: boolean;
}

function mapTronTrc20Tx(tx: TronTrc20Tx): TxSummary {
  const decimals = tx.token_info?.decimals;
  return {
    hash: tx.transaction_id,
    blockHeight: tx.block_number ?? null,
    timestamp: toIsoMs(tx.block_timestamp),
    from: tx.from ?? null,
    to: tx.to ?? null,
    amount:
      decimals !== undefined && decimals !== null
        ? formatUnits(tx.value, decimals)
        : tx.value,
    amountRaw: tx.value,
    fee: null,
    status: "confirmed",
    isTokenTransfer: true,
    tokenSymbol: tx.token_info?.symbol ?? null,
    tokenContract: tx.token_info?.address ?? null,
    isTransfer: true,
    txType: "TRC-20 Transfer",
  };
}

interface TronPageOpts {
  page?: number;
  /**
   * F1（N15）扫描模式：一次返回第 1..pages 页的合并交易（供服务端全量
   * 筛选后切页）；不传时只返回 page 当页。单次走页上限 50（后台配置上限）。
   */
  pages?: number;
  /** 日期筛选直通 TronGrid trc20 接口（毫秒时间戳；原生交易接口不支持，改由入口内存筛选）。 */
  minTimestampMs?: number;
  maxTimestampMs?: number;
}

/**
 * TronGrid 列表分页：fingerprint 游标逐页走到目标页。扫描模式（pages）
 * 时累积各页交易一次返回。单页失败返回空列表 + 失败标记，由调用方注记，
 * 不抛错阻塞余额展示。hasMore 按末页是否满 10 笔且仍有 fingerprint 判定。
 */
async function fetchTronNativeTxs(
  address: string,
  urls: string[],
  opts: { chain: never; source: string; headers: Record<string, string>; timeoutMs: number },
  page: number,
  pages?: number,
): Promise<{ txs: TxSummary[]; ok: boolean; hasMore: boolean }> {
  try {
    let fingerprint: string | undefined;
    let pageData: TronRawTx[] = [];
    const collected: TronRawTx[] = [];
    const collectAll = pages !== undefined && pages > 0;
    const lastPage = Math.max(1, Math.min(collectAll ? pages : page, 50));
    for (let p = 1; p <= lastPage; p++) {
      const qs = new URLSearchParams({
        limit: "10",
        order_by: "block_timestamp,desc",
      });
      if (fingerprint) qs.set("fingerprint", fingerprint);
      const { data } = await fetchJsonFallback<TronTxListResponse>(
        urls,
        `/v1/accounts/${encodeURIComponent(address)}/transactions?${qs.toString()}`,
        opts,
      );
      pageData = data.data ?? [];
      if (collectAll) collected.push(...pageData);
      fingerprint = data.meta?.fingerprint;
      if (pageData.length === 0 || !fingerprint) break;
    }
    const rows = collectAll ? collected : pageData;
    const contracts = rows
      .map((t) => tronStr(t.raw_data?.contract?.[0]?.parameter?.value ?? {}, "contract_address"))
      .filter((c): c is string => c !== null)
      .map((c) => normalizeAddressForChain("tron", c) ?? c);
    const tokenMeta = await fetchTronTokenMetaMap(contracts, urls, opts);
    // P1 E-3：TRC-10 资产 id 与 TRC-20 合约元数据并行取回。
    const assetIds = rows
      .map((t) => {
        const v = t.raw_data?.contract?.[0]?.parameter?.value ?? {};
        return t.raw_data?.contract?.[0]?.type === "TransferAssetContract" ? tronStr(v, "asset_name") : null;
      })
      .filter((c): c is string => c !== null);
    const trc10Meta = await fetchTronTrc10MetaMap(assetIds, urls, opts);
    return {
      txs: rows.map((t) => mapTronNativeTx(t, tokenMeta, trc10Meta)),
      ok: true,
      hasMore: pageData.length >= 10 && Boolean(fingerprint),
    };
  } catch {
    return { txs: [], ok: false, hasMore: false };
  }
}

async function fetchTronTrc20Txs(
  address: string,
  urls: string[],
  opts: { chain: never; source: string; headers: Record<string, string>; timeoutMs: number },
  page: number,
  dateRange?: { minTimestampMs?: number; maxTimestampMs?: number },
  pages?: number,
): Promise<{ txs: TxSummary[]; ok: boolean; hasMore: boolean }> {
  try {
    let fingerprint: string | undefined;
    let pageData: TronTrc20Tx[] = [];
    const collected: TronTrc20Tx[] = [];
    const collectAll = pages !== undefined && pages > 0;
    const lastPage = Math.max(1, Math.min(collectAll ? pages : page, 50));
    for (let p = 1; p <= lastPage; p++) {
      const qs = new URLSearchParams({
        limit: "10",
        only_confirmed: "true",
        order_by: "block_timestamp,desc",
      });
      if (dateRange?.minTimestampMs !== undefined) qs.set("min_timestamp", String(dateRange.minTimestampMs));
      if (dateRange?.maxTimestampMs !== undefined) qs.set("max_timestamp", String(dateRange.maxTimestampMs));
      if (fingerprint) qs.set("fingerprint", fingerprint);
      const { data } = await fetchJsonFallback<TronTrc20ListResponse>(
        urls,
        `/v1/accounts/${encodeURIComponent(address)}/transactions/trc20?${qs.toString()}`,
        opts,
      );
      pageData = data.data ?? [];
      if (collectAll) collected.push(...pageData);
      fingerprint = data.meta?.fingerprint;
      if (pageData.length === 0 || !fingerprint) break;
    }
    return {
      txs: (collectAll ? collected : pageData).map(mapTronTrc20Tx),
      ok: true,
      hasMore: pageData.length >= 10 && Boolean(fingerprint),
    };
  } catch {
    return { txs: [], ok: false, hasMore: false };
  }
}

/**
 * 交易总数尽力而为：TronGrid 不返回总数，Tronscan /api/transaction 与
 * /api/token_trc20/transfers 带 count=true 时返回 total；Tronscan 免费档
 * 限 3 RPS、常 429，失败即返回 null（页面如实显示“暂不可用”，不编造）。
 */
async function fetchTronscanTotal(
  address: string,
  kind: "native" | "token",
): Promise<number | null> {
  try {
    const { urls, timeoutMs } = await resolveEndpoints("tron");
    const tronscan = urls.find((u) => u.includes("tronscan"));
    if (!tronscan) return null;
    const path =
      kind === "native"
        ? `/api/transaction?sort=-timestamp&count=true&limit=1&start=0&address=${encodeURIComponent(address)}`
        : `/api/token_trc20/transfers?sort=-timestamp&count=true&limit=1&start=0&relatedAddress=${encodeURIComponent(address)}`;
    const res = await fetchJsonWithTimeout<{ total?: number; Error?: string }>(`${tronscan}${path}`, {
      chain: "tron" as never,
      source: "Tronscan",
      timeoutMs: Math.min(timeoutMs, 4000),
    });
    return typeof res.total === "number" ? res.total : null;
  } catch {
    return null;
  }
}

/** 解码 TRC-20 transfer(address,uint256) 调用数据（选择子 a9059cbb，导出供测试）。 */
export function decodeTrc20TransferData(dataHex: string): { to: string | null; amountRaw: string | null } {
  const clean = dataHex.startsWith("0x") ? dataHex.slice(2) : dataHex;
  if (!clean.startsWith("a9059cbb") || clean.length < 8 + 64 + 64) {
    return { to: null, amountRaw: null };
  }
  const toWord = clean.slice(8, 8 + 64);
  const amountWord = clean.slice(8 + 64, 8 + 128);
  const toHex = `41${toWord.slice(-40)}`;
  return { to: tronHexToBase58(toHex), amountRaw: BigInt(`0x${amountWord}`).toString() };
}

interface TronWalletTx {
  txID?: string;
  raw_data?: {
    timestamp?: number;
    contract?: {
      type?: string;
      parameter?: {
        value?: {
          amount?: number;
          owner_address?: string;
          to_address?: string;
          contract_address?: string;
          data?: string;
          /** TRC-10 资产 id（TransferAssetContract 的 asset_name，P1 E-3）。 */
          asset_name?: string;
        };
      };
    }[];
  };
}

interface TronWalletTxInfo {
  id?: string;
  blockNumber?: number;
  blockTimeStamp?: number;
  fee?: number;
  receipt?: { result?: string };
}

interface TronscanTxInfo {
  hash?: string;
  block?: number;
  timestamp?: number;
  from?: string;
  to?: string;
  amount?: number | string;
  fee?: number | string;
  confirmed?: boolean;
  contractType?: number;
  tokenInfo?: { tokenAbbr?: string; tokenName?: string };
}

interface TronscanBlock {
  number?: number;
  hash?: string;
  timestamp?: number;
  txCount?: number;
  size?: number;
}

async function fetchTronTokenMeta(contractAddress: string): Promise<{ symbol: string | null; decimals: number | null }> {
  try {
    const { urls, timeoutMs } = await resolveEndpoints("tron");
    const base = urls.find((u) => u.includes("trongrid")) ?? urls[0];
    const res = await fetchJsonWithTimeout<Trc20Info>(
      `${base}/v1/trc20/info?contract_list=${encodeURIComponent(contractAddress)}`,
      { chain: "tron" as never, source: TRON_SOURCE, timeoutMs },
    );
    const d = res.data?.[0];
    // P1 E-3：取不到时 decimals 置 null（旧代码默认 6 会算错金额），
    // 调用方金额置 null、只留原值；已知稳定币可用链上已知精度 6 兜底。
    const decimals =
      d?.decimals !== undefined
        ? Number(d.decimals)
        : (TRON_KNOWN_DECIMALS[contractAddress] ?? null);
    return { symbol: d?.symbol ?? null, decimals: decimals !== null && Number.isFinite(decimals) ? decimals : null };
  } catch {
    return { symbol: null, decimals: TRON_KNOWN_DECIMALS[contractAddress] ?? null };
  }
}

/** P1 E-3：单笔 TRC-10 交易的资产元数据（与列表页同源：/v1/assets/{id}）。 */
async function fetchTronTrc10Meta(assetId: string): Promise<TronTrc10Meta | null> {
  try {
    const { urls, timeoutMs } = await resolveEndpoints("tron");
    const { data } = await fetchJsonFallback<{ data?: TronTrc10Meta[] }>(
      urls,
      `/v1/assets/${encodeURIComponent(assetId)}`,
      { chain: "tron" as never, source: TRON_SOURCE, headers: {}, timeoutMs },
    );
    return data.data?.[0] ?? null;
  } catch {
    return null;
  }
}

async function getTronTx(hash: string): Promise<TxInfo20> {
  const { urls, timeoutMs } = await resolveEndpoints("tron");
  const trongrid = urls.find((u) => u.includes("trongrid")) ?? urls[0];
  const tronscan = urls.find((u) => u.includes("tronscan"));
  const fetchedAt = new Date().toISOString();
  let sawEmptyResponse = false;
  let sawUpstreamError = false;
  // 1) TronGrid 全节点 /wallet/gettransactionbyid + 回执 /wallet/gettransactioninfobyid
  try {
    const tx = await fetchJsonWithTimeout<TronWalletTx>(`${trongrid}/wallet/gettransactionbyid`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: hash }),
      chain: "tron" as never,
      source: TRON_SOURCE,
      timeoutMs,
    });
      if (tx?.txID) {
      let info: TronWalletTxInfo | null = null;
      try {
        info = await fetchJsonWithTimeout<TronWalletTxInfo>(`${trongrid}/wallet/gettransactioninfobyid`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ value: hash }),
          chain: "tron" as never,
          source: TRON_SOURCE,
          timeoutMs,
        });
      } catch {
        info = null;
      }
      const contract = tx.raw_data?.contract?.[0];
      const value = contract?.parameter?.value;
      const type = contract?.type ?? "";
      let status: TxStatus = "unknown";
      if (info?.receipt?.result === "SUCCESS") status = "confirmed";
      else if (info?.receipt?.result) status = "failed";
      const notes: string[] = [];
      let amount: string | null = null;
      let amountRaw: string | null = null;
      const from = value?.owner_address ? (tronHexToBase58(value.owner_address) ?? value.owner_address) : null;
      let to = value?.to_address ? (tronHexToBase58(value.to_address) ?? value.to_address) : null;
      let isTokenTransfer = false;
      let tokenSymbol: string | null = null;
      let tokenContract: string | null = null;
      if (type === "TransferContract" && typeof value?.amount === "number") {
        amount = formatUnits(value.amount, 6);
        amountRaw = String(value.amount);
      } else if (type === "TransferAssetContract" && typeof value?.amount === "number") {
        // P1 E-3：单笔 TRC-10 同样按链上 precision 换算并显示真实简称。
        amountRaw = String(value.amount);
        const assetId = typeof value?.asset_name === "string" ? value.asset_name : null;
        if (assetId) {
          tokenContract = assetId;
          isTokenTransfer = true;
          const meta = await fetchTronTrc10Meta(assetId);
          tokenSymbol = meta?.abbr ?? meta?.name ?? null;
          if (typeof meta?.precision === "number") amount = formatUnits(value.amount, meta.precision);
        }
      } else if (type === "TriggerSmartContract" && value?.data) {
        const decoded = decodeTrc20TransferData(value.data);
        if (decoded.to) {
          isTokenTransfer = true;
          to = decoded.to;
          amountRaw = decoded.amountRaw;
          tokenContract = value.contract_address
            ? (tronHexToBase58(value.contract_address) ?? value.contract_address)
            : null;
          if (tokenContract) {
            const meta = await fetchTronTokenMeta(tokenContract);
            tokenSymbol = meta.symbol;
            if (amountRaw && meta.decimals !== null) amount = formatUnits(amountRaw, meta.decimals);
          }
        } else {
          notes.push("智能合约调用类交易，金额字段为空，仅转账类交易有金额。");
        }
      } else if (type) {
        notes.push("非转账类交易，金额字段为空。");
      }
      if (!info) notes.push("回执暂不可用，交易状态未知。");
      return {
        chain: "tron",
        hash: tx.txID,
        status,
        blockHeight: info?.blockNumber ?? null,
        timestamp: tx.raw_data?.timestamp ? new Date(tx.raw_data.timestamp).toISOString() : null,
        from,
        to,
        amount,
        amountRaw,
        fee: info?.fee === undefined ? null : formatUnits(info.fee, 6),
        feeRaw: info?.fee === undefined ? null : String(info.fee),
        isTokenTransfer,
        tokenSymbol,
        tokenContract,
        source: TRON_SOURCE,
        fetchedAt,
        notes: notes.length > 0 ? notes : undefined,
      };
    }
    // /wallet 返回空对象表示该哈希无交易（与请求失败不同）。
    sawEmptyResponse = true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`[jb8 chains] TRON 交易查询 TronGrid /wallet 失败：${msg}；尝试 Tronscan。`);
    sawUpstreamError = true;
  }
  // 2) Tronscan /api/transaction-info
  if (tronscan) {
    try {
      const res = await fetchJsonWithTimeout<TronscanTxInfo>(
        `${tronscan}/api/transaction-info?hash=${encodeURIComponent(hash)}`,
        { chain: "tron" as never, source: "Tronscan", timeoutMs },
      );
      if (res?.hash) {
        const amount = res.amount === undefined ? null : String(res.amount);
        return {
          chain: "tron",
          hash: res.hash,
          status: res.confirmed === true ? "confirmed" : res.confirmed === false ? "failed" : "unknown",
          blockHeight: res.block ?? null,
          timestamp: res.timestamp ? new Date(res.timestamp).toISOString() : null,
          from: res.from ?? null,
          to: res.to ?? null,
          amount,
          amountRaw: amount,
          fee: res.fee === undefined ? null : String(res.fee),
          feeRaw: res.fee === undefined ? null : String(res.fee),
          isTokenTransfer: Boolean(res.tokenInfo?.tokenAbbr),
          tokenSymbol: res.tokenInfo?.tokenAbbr ?? null,
          tokenContract: null,
          source: "Tronscan",
          fetchedAt,
          notes: ["TronGrid 全节点暂不可用，数据来自 Tronscan。"],
        };
      }
      // Tronscan 返回无 hash 的结果视为“未找到”。
      sawEmptyResponse = true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] TRON 交易查询 Tronscan 失败：${msg}。`);
      sawUpstreamError = true;
    }
  }
  // 任一源明确返回“无此交易” → NOT_FOUND；若所有源都是请求失败 → 明确报上游不可用。
  if (sawUpstreamError && !sawEmptyResponse) {
    throw new ChainError(`TRON 交易查询暂不可用：${hash}（TronGrid 全节点与 Tronscan 均请求失败，请稍后重试）`, {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: TRON_SOURCE,
    });
  }
  throw new ChainError(`未找到该 TRON 交易：${hash}`, {
    code: "NOT_FOUND",
    status: 404,
    source: TRON_SOURCE,
  });
}

async function getTronBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
  const { urls, timeoutMs } = await resolveEndpoints("tron");
  const trongrid = urls.find((u) => u.includes("trongrid")) ?? urls[0];
  const tronscan = urls.find((u) => u.includes("tronscan"));
  const fetchedAt = new Date().toISOString();
  let sawEmptyResponse = false;
  let sawUpstreamError = false;
  // 1) TronGrid 全节点 /wallet/getblockbynum
  try {
    const res = await fetchJsonWithTimeout<{
      blockID?: string;
      block_header?: { raw_data?: { number?: number; timestamp?: number } };
      transactions?: unknown[];
    }>(`${trongrid}/wallet/getblockbynum`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ num: Number(height) }),
      chain: "tron" as never,
      source: TRON_SOURCE,
      timeoutMs,
    });
    const n = res?.block_header?.raw_data?.number;
    if (typeof n === "number") {
      return {
        chain: "tron",
        height: n,
        hash: res.blockID ?? null,
        timestamp: res.block_header?.raw_data?.timestamp
          ? new Date(res.block_header.raw_data.timestamp).toISOString()
          : null,
        txCount: Array.isArray(res.transactions) ? res.transactions.length : null,
        source: TRON_SOURCE,
        fetchedAt,
      };
    }
    sawEmptyResponse = true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`[jb8 chains] TRON 区块查询 TronGrid /wallet 失败：${msg}；尝试 Tronscan。`);
    sawUpstreamError = true;
  }
  // 2) Tronscan /api/block?number=（maxAttempts=1 首页批量取数时跳过：
  // 单次调用子请求上限 50，TronGrid 一次已够，备用源留给用户主动查询）
  if (tronscan && opts?.maxAttempts !== 1) {
    try {
      const res = await fetchJsonWithTimeout<{ data?: TronscanBlock[] } | TronscanBlock>(
        `${tronscan}/api/block?number=${encodeURIComponent(String(height))}`,
        { chain: "tron" as never, source: "Tronscan", timeoutMs },
      );
      const b = Array.isArray((res as { data?: unknown }).data)
        ? (res as { data: TronscanBlock[] }).data[0]
        : (res as TronscanBlock);
      if (b?.number !== undefined) {
        return {
          chain: "tron",
          height: b.number,
          hash: b.hash ?? null,
          timestamp: b.timestamp ? new Date(b.timestamp).toISOString() : null,
          txCount: b.txCount ?? null,
          source: "Tronscan",
          fetchedAt,
          notes: ["TronGrid 全节点暂不可用，数据来自 Tronscan。"],
        };
      }
      sawEmptyResponse = true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] TRON 区块查询 Tronscan 失败：${msg}。`);
      sawUpstreamError = true;
    }
  }
  if (sawUpstreamError && !sawEmptyResponse) {
    throw new ChainError(`TRON 区块查询暂不可用：${height}（TronGrid 全节点与 Tronscan 均请求失败，请稍后重试）`, {
      code: "UPSTREAM_ERROR",
      status: 502,
      source: TRON_SOURCE,
    });
  }
  throw new ChainError(`未找到该 TRON 区块：${height}`, {
    code: "NOT_FOUND",
    status: 404,
    source: TRON_SOURCE,
  });
}

export const tronAdapter20: ChainAdapter20 = {
  chain: "tron",
  source: TRON_SOURCE,
  async getAddress(address: string, opts?: TronPageOpts): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    // F1（N15）：页码上限由入口 queryChain20 按后台配置钳制（默认 10 页）；
    // 适配器内只做 50 页防御性上限，不再写死 3 页。
    const page = Math.max(1, Math.min(50, opts?.page ?? 1));
    const { urls, timeoutMs } = await resolveEndpoints("tron");
    const headers: Record<string, string> = process.env.TRONGRID_API_KEY
      ? { "TRON-PRO-API-KEY": process.env.TRONGRID_API_KEY }
      : {};
    const httpOpts = { chain: "tron" as never, source: TRON_SOURCE, headers, timeoutMs };
    // 1) 账户一次取回：余额 + TRC-20 全量余额（旧实现调了两次账户接口）。
    const { data: account, base, tried } = await fetchJsonFallback<TronAccountResponse>(
      urls,
      `/v1/accounts/${encodeURIComponent(address)}`,
      httpOpts,
    );
    const record = account.data?.[0];
    if (!record) {
      throw new ChainError(`TRON 地址不存在或无任何链上记录：${address}`, {
        code: "NOT_FOUND",
        status: 404,
        source: TRON_SOURCE,
      });
    }
    const notes: string[] = [];
    const fb = fallbackNote(tried, base);
    if (fb) notes.push(fb);
    const trc20Entries: { contract: string; raw: string }[] = [];
    for (const obj of record.trc20 ?? []) {
      for (const [contract, raw] of Object.entries(obj)) {
        if (raw && raw !== "0") trc20Entries.push({ contract, raw });
      }
    }
    // 2) 代币余额行 + 两类交易列表并行（原生 / TRC-20 各一页；扫描模式
    // 各取前 pages 页合并，由入口筛选后切页）。
    const [tokens, native, tokenTxs] = await Promise.all([
      buildTronTokens(trc20Entries, urls, httpOpts),
      fetchTronNativeTxs(address, urls, httpOpts, page, opts?.pages),
      fetchTronTrc20Txs(address, urls, httpOpts, page, {
        minTimestampMs: opts?.minTimestampMs,
        maxTimestampMs: opts?.maxTimestampMs,
      }, opts?.pages),
    ]);
    if (!native.ok) notes.push("最近交易列表暂不可用，仅展示余额。");
    if (!tokenTxs.ok) notes.push("代币转账列表暂不可用，仅展示原生交易。");
    // 3) 总数尽力而为（Tronscan 限流时为 null，页面如实显示暂不可用）。
    const [txCount, tokenTxCount] = await Promise.all([
      fetchTronscanTotal(address, "native"),
      fetchTronscanTotal(address, "token"),
    ]);
    if (txCount === null) {
      notes.push("TronGrid 不返回地址交易总数，交易数量暂不可用，仅展示最近交易。");
    }
    const info: AddressInfo20 = {
      chain: "tron",
      address,
      balance: formatUnits(record.balance ?? 0, 6),
      balanceRaw: String(record.balance ?? 0),
      symbol: "TRX",
      txCount,
      txs: native.txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: native.hasMore,
      tokenTxs: tokenTxs.txs,
      tokenTxCount,
      tokenTxHasMore: tokenTxs.hasMore,
      source: TRON_SOURCE,
      fetchedAt,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("tron", info);
  },
  async getTx(hash: string) {
    // 不用旧适配器：其 /v1/transactions/{hash} 路径在 TronGrid 上 404（实测）。
    return getTronTx(hash);
  },
  async getToken(contractAddress: string) {
    const old = await tronAdapter.getToken(contractAddress);
    return {
      chain: "tron" as const,
      contractAddress: old.contractAddress,
      name: old.name,
      symbol: old.symbol,
      decimals: old.decimals,
      totalSupply: old.totalSupply,
      totalSupplyRaw: old.totalSupplyRaw,
      holders: old.holders,
      standard: "TRC-20",
      source: old.source,
      fetchedAt: old.fetchedAt,
      notSupported: coerceNotSupportedFeatures(old.notSupported),
      notes: old.notes,
    };
  },
  async getBlock(height: number | string, opts?: ChainFetchOptions) {
    // 不用旧适配器：其 /v1/blocks/{number} 路径在 TronGrid 上 404（实测）。
    return getTronBlock(height, opts);
  },
  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { urls, timeoutMs } = await resolveEndpoints("tron");
    // 双源并行竞速，先成功者为准：TronGrid /wallet/getnowblock 曾多次
    // 超时（本机出口 15s 超时；Workers 出口亦不稳定），旧代码顺序尝试会
    // 把全部预算耗在第一个挂起的节点上，Tronscan 还没试就被首页 6s
    // 竞速截断 → 显示“暂无”。每路单设 5s 上限（低于首页预算），
    // Tronscan 免费档 429 时返回 200 + {"Error": ...}，无 number 即视为失败。
    // 2026-11-25 D 组补：双源全败时 1.2s 后重试一次（Tronscan 限流常只
    // 暂停 2 秒，短暂 429 不应直接判死刑）；重试仍失败才抛 502。
    // maxAttempts=1（首页批量取数）时只竞速一轮、不重试：单次调用
    // 子请求上限 50，一轮 2 次已够，再重试会挤占后续区块/报价预算。
    const attemptTimeoutMs = Math.min(timeoutMs, 5000);
    const trongrid = urls.find((u) => u.includes("trongrid")) ?? urls[0];
    const tronscan = urls.find((u) => u.includes("tronscan"));
    const raceOnce = (): Promise<number> => {
      const attempts: Promise<number>[] = [
        (async () => {
          const data = await fetchJsonWithTimeout<{
            block_header?: { raw_data?: { number?: number } };
          }>(`${trongrid}/wallet/getnowblock`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
            chain: "tron" as never,
            source: TRON_SOURCE,
            timeoutMs: attemptTimeoutMs,
          });
          const n = data?.block_header?.raw_data?.number;
          if (typeof n !== "number") throw new Error("TronGrid 未返回区块高度");
          return n;
        })(),
      ];
      if (tronscan) {
        attempts.push(
          (async () => {
            const res = await fetchJsonWithTimeout<{ data?: { number?: number }[]; Error?: string }>(
              `${tronscan}/api/block?sort=-number&limit=1`,
              { chain: "tron" as never, source: "Tronscan", timeoutMs: attemptTimeoutMs },
            );
            const n = res.data?.[0]?.number;
            if (typeof n !== "number") {
              throw new Error(
                res.Error ? `Tronscan 限流/错误：${res.Error.slice(0, 120)}` : "Tronscan 未返回区块高度",
              );
            }
            return n;
          })(),
        );
      }
      return Promise.any(attempts);
    };
    try {
      return await raceOnce();
    } catch (firstError) {
      if (opts?.maxAttempts === 1) {
        throw new ChainError("上游未返回最新区块高度（TronGrid 与 Tronscan 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source: TRON_SOURCE,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        return await raceOnce();
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.warn(`[jb8 chains] TRON 最新高度双源均失败（已重试 1 次）：${msg}；首次失败：${firstError instanceof Error ? firstError.message : String(firstError)}。`);
        throw new ChainError("上游未返回最新区块高度（TronGrid 与 Tronscan 均失败）", {
          code: "UPSTREAM_ERROR",
          status: 502,
          source: TRON_SOURCE,
        });
      }
    }
  },
};

/* ---------------- Solana ---------------- */

/** getSignaturesForAddress 单条签名（与 lib/blockchain/solana.ts 的映射一致）。 */
interface SolanaSignatureInfo {
  signature: string;
  slot: number;
  blockTime?: number | null;
  err?: unknown;
}

interface SplTokenAccount {
  pubkey: string;
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { amount?: string; decimals?: number; uiAmount?: number };
        };
      };
    };
  };
}

async function fetchSolanaTokens(address: string): Promise<TokenBalance[]> {
  try {
    const { urls, timeoutMs } = await resolveEndpoints("solana");
    const { result } = await rpcPostFallback<{ value: SplTokenAccount[] }>(
      urls,
      "getTokenAccountsByOwner",
      [
        address,
        { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
        { encoding: "jsonParsed" },
      ],
      { chain: "solana" as never, source: SOLANA_SOURCE, timeoutMs },
    );
    const accounts = result?.value ?? [];
    const out: TokenBalance[] = [];
    for (const acc of accounts.slice(0, 20)) {
      const info = acc.account?.data?.parsed?.info;
      const amount = info?.tokenAmount;
      if (!info?.mint || !amount || amount.amount === "0" || amount.amount === undefined) continue;
      const decimals = typeof amount.decimals === "number" ? amount.decimals : null;
      out.push({
        contractAddress: info.mint,
        name: null,
        symbol: null,
        decimals,
        balance:
          decimals !== null ? formatUnits(amount.amount, decimals) : String(amount.uiAmount ?? amount.amount),
        balanceRaw: amount.amount,
        standard: "SPL",
        priceUsd: null,
        valueUsd: null,
        share: null,
        coingeckoId: null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export const solanaAdapter20: ChainAdapter20 = {
  chain: "solana",
  source: SOLANA_SOURCE,
  async getAddress(address: string, opts?: { page?: number; pages?: number }): Promise<AddressInfo20> {
    const old = await solanaAdapter.getAddress(address);
    const tokens = await fetchSolanaTokens(address);
    const notes = [...(old.notes ?? [])];
    if (tokens.length > 0) {
      notes.push("SPL Token 名称/符号暂不可用时只显示 Mint 地址。");
    }
    // P2-B：getSignaturesForAddress 支持 before 游标分页（limit 10/页，
    // 多取 1 行作 hasMore 探针；总数上游不提供，txCount 恒为 null）。
    // 旧适配器（lib/blockchain/solana.ts，本包范围外）只取首 10 笔，
    // 故在此直接调 RPC 走页；失败时第 1 页回退旧数据，其余页置空并注记。
    let txs: TxSummary[] = (old.txs ?? []).map((t) => ({
      ...t,
      isTokenTransfer: false,
      tokenSymbol: null,
    }));
    let txHasMore = false;
    try {
      const page = Math.max(1, opts?.page ?? 1);
      const scanPages = opts?.pages ?? 0;
      const scanMode = scanPages > 0;
      const targetPages = scanMode ? scanPages : page;
      const { urls, timeoutMs } = await resolveEndpoints("solana");
      const mapSig = (s: SolanaSignatureInfo): TxSummary => ({
        hash: s.signature,
        blockHeight: s.slot,
        timestamp: toIso(s.blockTime),
        from: address,
        to: null,
        amount: null,
        amountRaw: null,
        fee: null,
        status: s.err ? "failed" : "confirmed",
        isTokenTransfer: false,
        tokenSymbol: null,
      });
      const collected: TxSummary[] = [];
      let before: string | undefined;
      let reached = false;
      for (let p = 1; p <= targetPages; p++) {
        const isLast = p === targetPages;
        const limit = isLast ? 11 : 10;
        const params: unknown[] =
          before === undefined
            ? [address, { limit }]
            : [address, { limit, before }];
        const { result: sigs } = await rpcPostFallback<SolanaSignatureInfo[]>(
          urls,
          "getSignaturesForAddress",
          params,
          { chain: "solana" as never, source: SOLANA_SOURCE, timeoutMs },
        );
        // getSignaturesForAddress 的 RPC result 本身就是签名数组。
        const rows = (Array.isArray(sigs) ? sigs : []).map(mapSig);
        if (isLast) {
          const pageRows = scanMode ? [...collected, ...rows] : rows;
          txHasMore = pageRows.length > (scanMode ? scanPages * 10 : 10);
          txs = pageRows.slice(0, scanMode ? scanPages * 10 : 10);
          reached = true;
        } else {
          collected.push(...rows);
          if (rows.length === 0) break;
          before = rows[rows.length - 1].hash;
        }
      }
      if (!reached) {
        txs = scanMode ? collected.slice(0, scanPages * 10) : [];
        txHasMore = false;
      }
    } catch {
      if ((opts?.page ?? 1) > 1 || (opts?.pages ?? 0) > 0) {
        txs = [];
        notes.push("该页交易签名列表暂不可用，请返回上一页或稍后重试。");
      } else {
        notes.push("交易签名列表分页查询失败，仅展示最近签名。");
      }
    }
    const info: AddressInfo20 = {
      chain: "solana",
      address: old.address,
      balance: old.balance,
      balanceRaw: old.balanceRaw,
      symbol: old.symbol,
      txCount: old.txCount,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore,
      source: old.source,
      fetchedAt: old.fetchedAt,
      notSupported: coerceNotSupportedFeatures(old.notSupported),
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices("solana", info);
  },
  async getTx(hash: string) {
    const old = await solanaAdapter.getTx(hash);
    return {
      chain: "solana" as const,
      hash: old.hash,
      status: old.status,
      blockHeight: old.blockHeight,
      timestamp: old.timestamp,
      from: old.from,
      to: old.to,
      amount: old.amount,
      amountRaw: old.amountRaw,
      fee: old.fee,
      feeRaw: old.feeRaw,
      isTokenTransfer: false,
      tokenSymbol: null,
      source: old.source,
      fetchedAt: old.fetchedAt,
      notes: old.notes,
    };
  },
  async getToken() {
    throw new ChainError("Solana Token 元数据暂不支持（公开 RPC 不直接返回 name/symbol/decimals）。", {
      code: "NOT_SUPPORTED",
      status: 400,
      source: SOLANA_SOURCE,
    });
  },
  async getBlock(height: number | string, opts?: ChainFetchOptions) {
    const old = await solanaAdapter.getBlock(height, opts);
    return {
      chain: "solana" as const,
      height: old.height,
      hash: old.hash,
      timestamp: old.timestamp,
      txCount: old.txCount,
      source: old.source,
      fetchedAt: old.fetchedAt,
      extra: old.extra,
      notes: old.notes,
    };
  },
  async getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { urls, timeoutMs } = await resolveEndpoints("solana");
    const { result } = await rpcPostFallback<number>(urls, "getSlot", [], {
      chain: "solana" as never,
      source: SOLANA_SOURCE,
      timeoutMs,
      maxAttempts: opts?.maxAttempts,
    });
    if (typeof result !== "number") {
      throw new ChainError("上游未返回最新 slot", { code: "UPSTREAM_ERROR", status: 502, source: SOLANA_SOURCE });
    }
    return result;
  },
};
