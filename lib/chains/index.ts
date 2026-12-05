/**
 * 多链浏览器统一入口（V3.8，21 链）：queryChain20 / getLatestHeight20 / listEnabledChains。
 *
 * - 内存缓存（Map，TTL 30s，仅缓存成功结果）；超时/错误统一包装为 ChainError。
 * - 每次调用（命中缓存的也记，source 记为 'cache'）都 best-effort 写一行
 *   browser_query_logs（见 lib/chains/config.ts 的 logQuery20）。
 * - 地址查询支持分页（page，1 起）与币种筛选（token：all | native | 代币符号）；
 *   方向（转入/转出）由统一入口按 from/to 与被查地址计算；提供全量输入/
 *   输出地址集合的 UTXO 链按集合判定，并过滤掉集合中不含被查地址的无关交易。
 * - F1（N15）：分页上限与筛选扫描页数走后台 system_settings
 *   （explorer_tx_max_pages / explorer_tx_filter_scan_pages，默认各 10 页，
 *   见 lib/chains/tx-config.ts）；带筛选或币种筛选时服务端一次扫描
 *   filterScanPages 页、在扫描窗口内全量筛选后再切出当前 UI 页，
 *   超出窗口的更早历史不在筛选范围内（txScanTruncated 如实标注）。
 * - 只做用户主动查询；不含任何转账、交易、钱包连接、监控、提醒、监听、
 *   Webhook 逻辑。
 */
import { aptosAdapter } from "./aptos";
import { cardanoAdapter } from "./cardano";
import { cosmosAdapter } from "./cosmos";
import { createEvmAdapter20 } from "./evm";
import { nearAdapter } from "./near";
import { polkadotAdapter } from "./polkadot";
import { solanaAdapter20, tronAdapter20 } from "./wrapped";
import { stellarAdapter } from "./stellar";
import { suiAdapter } from "./sui";
import { tonAdapter } from "./ton";
import { createDogecoinAdapter, createLitecoinAdapter, createMempoolAdapter } from "./utxo";
import { xrpAdapter } from "./xrp";
import { getAllChainConfigs, getChainConfig, logQuery20 } from "./config";
import { getExplorerTxConfig } from "./tx-config";
import { getDb } from "../d1";
import { applyTxFilters, directionOfForChain, directionOfMulti, hasFullAddressSets, normalizeAddressForChain, type TxFilters } from "./common";
import {
  CHAIN_IDS20,
  CHAIN_METAS,
  ChainError,
  isChainId20,
  isQueryType20,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type ChainId20,
  type QueryResult20,
  type QueryType20,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

export {
  CHAIN_IDS20,
  CHAIN_METAS,
  ChainError,
  detectQuery20,
  incompatibleReasonKind,
  isChainId20,
  isQueryType20,
  isUtxoChain20,
  matchChainsForQuery,
} from "./types";
export type { AddressInfo20, BlockInfo20, ChainId20, QueryResult20, QueryType20, TokenInfo20, TxInfo20 };

const ADAPTERS: Record<ChainId20, ChainAdapter20> = {
  btc: createMempoolAdapter("btc", "Blockstream", "BTC"),
  eth: createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" }),
  tron: tronAdapter20,
  bsc: createEvmAdapter20({ chain: "bsc", chainIdNumber: 56, source: "BSC public RPC", symbol: "BNB" }),
  solana: solanaAdapter20,
  ton: tonAdapter,
  arbitrum: createEvmAdapter20({ chain: "arbitrum", chainIdNumber: 42161, source: "Arbitrum RPC", symbol: "ETH" }),
  optimism: createEvmAdapter20({ chain: "optimism", chainIdNumber: 10, source: "Optimism public RPC", symbol: "ETH" }),
  polygon: createEvmAdapter20({ chain: "polygon", chainIdNumber: 137, source: "Polygon public RPC", symbol: "POL" }),
  base: createEvmAdapter20({ chain: "base", chainIdNumber: 8453, source: "Base public RPC", symbol: "ETH" }),
  avalanche: createEvmAdapter20({ chain: "avalanche", chainIdNumber: 43114, source: "Avalanche C-Chain RPC", symbol: "AVAX" }),
  cosmos: cosmosAdapter,
  sui: suiAdapter,
  aptos: aptosAdapter,
  near: nearAdapter,
  polkadot: polkadotAdapter,
  // LTC/DOGE 为主备复合：主源失败时自动试备用源（见 utxo.ts；
  // LTC：Litecoinspace + BlockCypher；DOGE：BlockCypher + dogechain.info）。
  litecoin: createLitecoinAdapter(),
  dogecoin: createDogecoinAdapter(),
  xrp: xrpAdapter,
  cardano: cardanoAdapter,
  stellar: stellarAdapter,
};

export function getChainAdapter20(chainId: ChainId20): ChainAdapter20 {
  const adapter = ADAPTERS[chainId];
  if (!adapter) {
    throw new ChainError(`不支持的链：${chainId}`, { code: "INVALID_INPUT", status: 400 });
  }
  return adapter;
}

const CACHE_TTL_MS = 30_000;

interface CacheEntry {
  expiresAt: number;
  data: QueryResult20;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(
  chainId: ChainId20,
  type: QueryType20,
  value: string,
  page: number,
  token: string,
  extra = "",
): string {
  return `${chainId}:${type}:${value.trim()}:${page}:${token}:${extra}`;
}

export interface QueryOptions {
  page?: number;
  /**
   * P1 E-5：累计加载——结果页“加载更多”用。设置后地址查询返回第 1..N 页
   * 的累计交易（N = cumulativePages，每页 10 笔），而非仅第 N 页；
   * 扫描模式（带筛选/币种筛选）下一次扫描即取全窗口、只切累计片，
   * 不重复扫描；无筛选时并行取第 1..N 页再合并去重。
   */
  cumulativePages?: number;
  /** 币种筛选：all（全部）| native（主币）| 代币符号（如 USDT）。 */
  token?: string;
  /** 地址页页签：txs（交易）| token（代币转账）| balances（代币余额）。 */
  tab?: string;
  /** 筛选：发送方 / 接收方（子串匹配）。 */
  from?: string;
  to?: string;
  /** 筛选：交易状态 confirmed | failed | pending。 */
  status?: string;
  /** P2-F E-11：筛选：方向 in | out | self（相对被查地址）；非法值由入口忽略。 */
  direction?: string;
  /** 筛选：金额下限 / 上限（数值）。 */
  minAmount?: number;
  maxAmount?: number;
  /** 筛选：日期范围 YYYY-MM-DD。 */
  dateFrom?: string;
  dateTo?: string;
  /**
   * 故障转移尝试上限（见 ChainFetchOptions）：首页批量取数传 1，
   * 只取首选节点，把单次调用的子请求数压进 Workers 上限 50；
   * 用户主动查询不传，保持全部节点故障转移。
   */
  maxAttempts?: number;
  /**
   * TON 批量取块（2026-11-30 第四轮，见 ChainFetchOptions 与
   * lib/chains/ton.ts）：仅首页 ?chain=ton 传 true，6 个并行 getBlock
   * 共享一次 toncenter v3 /blocks 调用取最新 6 块。
   */
  bulkBlocks?: boolean;
}

/**
 * 统一查询入口。value 为地址 / 交易哈希 / Token 合约地址 / 区块高度。
 * 参数错误 → 400；上游未找到 → 404；上游失败/超时 → 502（ChainError 携带）；
 * 链被停用 → 503。
 *
 * 分页契约（冻结 2026-11-30，见 docs/PAGINATION_CONTRACT_20261130.md）：
 * page 为 1 起的 UI 页，每页固定 10 笔；page 超上限时钳制（默认 10 页）；
 * txCount 为上游真实总数、拿不到时为 null（未知，绝不编造）；txHasMore
 * 仅在上游证明还有更多时为 true；适配器只给某一页数据 + 总数/hasMore，
 * UI 的 25 条先览 + View all 由组件层实现，不进适配器。本函数签名冻结。
 */
export async function queryChain20(
  chainId: string,
  type: string,
  value: string,
  opts: QueryOptions = {},
): Promise<QueryResult20> {
  if (!isChainId20(chainId)) {
    throw new ChainError(`不支持的链：${chainId}`, { code: "INVALID_INPUT", status: 400 });
  }
  if (!isQueryType20(type)) {
    throw new ChainError(`不支持的查询类型：${type}`, { code: "INVALID_INPUT", status: 400 });
  }
  const query = value.trim();
  if (!query) {
    throw new ChainError("查询内容为空。", { code: "INVALID_INPUT", status: 400 });
  }
  // F1（N15）：分页上限与筛选扫描页数走后台配置（默认各 10 页，钳制 1–50）；
  // 无 D1/无键时用默认值（测试环境 getDb() 为 null，同样走默认值）。
  const txCfg = await getExplorerTxConfig(getDb());
  const page = Math.max(1, Math.min(txCfg.maxPages, opts.page ?? 1));
  // P1 E-5：累计页数仅在调用方显式传 cumulativePages 时生效（结果页
  // “加载更多”用）；不传时保持旧的单页行为（导出接口与 /api/blockchain
  // 不受影响，仍为单页）。
  const cumulativePages =
    opts.cumulativePages === undefined
      ? null
      : Math.max(1, Math.min(txCfg.maxPages, opts.cumulativePages));
  const tokenFilter = (opts.token ?? "all").trim() || "all";
  const filters: TxFilters = {
    from: (opts.from ?? "").trim() || undefined,
    to: (opts.to ?? "").trim() || undefined,
    status: (opts.status ?? "").trim() || undefined,
    // P2-F E-11：方向只接受 in | out | self，其余值忽略（不进扫描模式、不报错）；
    // 方向进入 filters 即参与 hasFilters → 扫描模式，在窗口内全量筛选后切页。
    direction: ["in", "out", "self"].includes((opts.direction ?? "").trim())
      ? (opts.direction as string).trim()
      : undefined,
    minAmount: opts.minAmount,
    maxAmount: opts.maxAmount,
    dateFrom: (opts.dateFrom ?? "").trim() || undefined,
    dateTo: (opts.dateTo ?? "").trim() || undefined,
  };
  const hasFilters = Object.values(filters).some((v) => v !== undefined);
  /** F1（N15）：扫描模式——带结果页筛选或币种筛选时，服务端一次扫描
   * filterScanPages 页、在窗口内全量筛选后再切页（旧行为只筛当页）。 */
  const scanMode = hasFilters || tokenFilter !== "all";
  const filterKey = hasFilters ? JSON.stringify(filters) : "";
  const dateToMs = (s: string | undefined): number | undefined => {
    if (!s) return undefined;
    const ms = Date.parse(`${s}T23:59:59.999Z`);
    return Number.isFinite(ms) ? ms : undefined;
  };
  const dateFromMs = (s: string | undefined): number | undefined => {
    if (!s) return undefined;
    const ms = Date.parse(`${s}T00:00:00Z`);
    return Number.isFinite(ms) ? ms : undefined;
  };

  const startedAt = Date.now();
  // 链在 D1 被停用时直接拒绝（缓存也不返回）；配置读不到时不阻塞查询。
  try {
    const cfg = await getChainConfig(chainId);
    if (cfg.status === "disabled") {
      throw new ChainError(`该链已在后台停用或未接通：${chainId}`, {
        code: "CHAIN_DISABLED",
        status: 503,
      });
    }
  } catch (error) {
    if (error instanceof ChainError && error.code === "CHAIN_DISABLED") throw error;
    // 配置读取失败时继续走默认值。
  }

  const key = cacheKey(chainId, type, query, page, tokenFilter, `${filterKey}|cum${cumulativePages === null ? "off" : cumulativePages}`);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    // P0（2026-12-02 后端审计）：日志写不 await——D1 写是单写者串行，
    // 缓存命中也记一次写会把用户可见查询拖慢并贡献 1102 风险。
    // logQuery20 内部吞掉全部错误、永不抛错，fire-and-forget 安全；
    // 丢失少量日志行可接受（best-effort 统计），查询本身不受影响。
    void logQuery20(chainId, type, query, "ok", Date.now() - startedAt, "cache");
    return hit.data;
  }
  if (hit) cache.delete(key);

  const adapter = getChainAdapter20(chainId);
  try {
    let data: QueryResult20;
    switch (type) {
      case "address": {
        // TRON 的日期范围直通适配器（trc20 接口支持 min/max_timestamp；
        // 原生接口不支持，仍由下方内存筛选兜底）。
        // F1（N15）：扫描模式下适配器一次返回第 1..filterScanPages 页的
        // 合并交易（pages 选项）；无筛选时只取当前 UI 页（旧行为）。
        const addrOpts: { page: number; pages?: number; minTimestampMs?: number; maxTimestampMs?: number } =
          scanMode ? { page: 1, pages: txCfg.filterScanPages } : { page };
        const fromMs = dateFromMs(filters.dateFrom);
        const toMs = dateToMs(filters.dateTo);
        if (fromMs !== undefined) addrOpts.minTimestampMs = fromMs;
        if (toMs !== undefined) addrOpts.maxTimestampMs = toMs;
        // P1 E-5：累计加载——无筛选时并行取第 1..cumulativePages 页再合并
        // （每页一次上游调用，30s 缓存分担重复加载）；扫描模式下仍为
        // 一次全窗口扫描（见下方的累计切片），不重复扫描。
        let info: AddressInfo20;
        let mergedHasMore: boolean | null = null;
        let mergedTokenHasMore: boolean | null = null;
        if (!scanMode && cumulativePages !== null && cumulativePages > 1) {
          const pages = await Promise.all(
            Array.from({ length: cumulativePages }, (_, i) =>
              adapter.getAddress(query, { ...addrOpts, page: i + 1 }),
            ),
          );
          const [first] = pages;
          const last = pages[pages.length - 1];
          info = {
            ...first,
            txs: pages.flatMap((p) => p.txs),
            tokenTxs: pages.flatMap((p) => p.tokenTxs ?? []),
          };
          mergedHasMore = last.txHasMore;
          mergedTokenHasMore = last.tokenTxHasMore ?? false;
        } else {
          info = await adapter.getAddress(query, addrOpts);
        }
        // 方向：有全量输入/输出地址集合的（UTXO 链）按集合判定——被查地址
        // 可能在第 2 个及之后的输入/输出里，只看 from/to（第 1 个）会把
        // 真正相关的交易误判为 unknown（实测：BTC 创世地址交易 9cc9edd1…
        // 的创世地址在 vout[1]）。无集合的链仍按单 from/to 判定，但 TRON
        // 须先把十六进制地址归一化为 Base58 再比对，否则全部判 unknown
        // （2026-11-25 D 组实测根因：TronGrid 返回的地址全是 41… hex）。
        // 相关性过滤：只对提供全量集合的交易做——集合里既无被查地址，
        // 说明上游把无关交易混进列表，必须过滤掉；无集合的链不过滤，
        // 避免误伤单地址链上 from/to 之外的合法交易（如合约/代币转账）。
        const fixDirection = (t: (typeof info.txs)[number]) => {
          const normalized = {
            ...t,
            from: normalizeAddressForChain(chainId, t.from) ?? t.from,
            to: normalizeAddressForChain(chainId, t.to) ?? t.to,
          };
          return {
            ...normalized,
            direction: hasFullAddressSets(normalized)
              ? directionOfMulti(normalized.inputAddresses, normalized.outputAddresses, query)
              : directionOfForChain(chainId, normalized.from, normalized.to, query),
          };
        };
        // F1（N15）：扫描模式下适配器返回多页合并交易（不支持多页扫描的
        // 适配器只返回单页）；按哈希去重（游标走页可能在同区块处重复，
        // 如 BlockCypher 的 before 游标），再做方向修正与相关性过滤。
        const dedupe = (list: TxSummary[]): TxSummary[] => {
          const seen = new Set<string>();
          return list.filter((t) => {
            if (!t.hash) return true;
            if (seen.has(t.hash)) return false;
            seen.add(t.hash);
            return true;
          });
        };
        const txs = dedupe(info.txs.map(fixDirection)).filter(
          (t) => !hasFullAddressSets(t) || t.direction !== "unknown",
        );
        const scannedCount = txs.length;
        // 代币转账：TRON 由适配器独立拉取；其他链从交易列表派生。
        const tokenTxs = dedupe((info.tokenTxs ?? txs.filter((t) => t.isTokenTransfer)).map(fixDirection));
        const scannedTokenCount = tokenTxs.length;
        // 币种筛选：native → 仅原生币转账；代币符号 → 仅该代币转账。
        let filtered = txs;
        if (tokenFilter === "native") {
          filtered = txs.filter((t) => !t.isTokenTransfer);
        } else if (tokenFilter !== "all") {
          filtered = txs.filter(
            (t) => t.isTokenTransfer && t.tokenSymbol?.toLowerCase() === tokenFilter.toLowerCase(),
          );
        }
        // 结果页筛选（发送方/接收方/金额/状态/日期）：扫描模式下作用于
        // 扫描到的全部交易（服务端全量筛选），再切出当前 UI 页；
        // 无筛选时沿用旧行为。TRON 日期已直通上游。
        let filteredTokenTxs = hasFilters ? applyTxFilters(tokenTxs, chainId, filters) : tokenTxs;
        // 币种筛选同样作用于代币转账页签（native 下无代币转账）。
        if (tokenFilter === "native") {
          filteredTokenTxs = [];
        } else if (tokenFilter !== "all") {
          filteredTokenTxs = filteredTokenTxs.filter(
            (t) => t.tokenSymbol?.toLowerCase() === tokenFilter.toLowerCase(),
          );
        }
        const filteredNative = hasFilters ? applyTxFilters(filtered, chainId, filters) : filtered;
        if (!scanMode) {
          data = {
            ...info,
            txs: filteredNative,
            tokenTxs: filteredTokenTxs,
            // F1（N15）：到分页上限时不再提供下一页（各适配器只知上游是否
            // 还有更多，不知道后台配置的上限，统一由入口收口）。
            // P1 E-5：累计加载时 hasMore 取末页结果（已合并多页）。
            txHasMore:
              mergedHasMore !== null
                ? (cumulativePages ?? page) < txCfg.maxPages && mergedHasMore
                : page < txCfg.maxPages && info.txHasMore,
            tokenTxHasMore:
              mergedTokenHasMore !== null
                ? (cumulativePages ?? page) < txCfg.maxPages && mergedTokenHasMore
                : page < txCfg.maxPages && (info.tokenTxHasMore ?? false),
          };
          break;
        }
        // 扫描模式：切出当前 UI 页（每页 10 笔）；总数改为扫描窗口内的
        // 筛选后总数（前台“共 N 笔”为筛选后结果数，不再是上游总数）；
        // 扫描撞到上游更多交易（info.txHasMore / tokenTxHasMore）时如实
        // 标注截断（更早历史未进筛选）。
        // P1 E-5：累计加载——显式传 cumulativePages 时切 0..N*10 累计行，
        // 否则保持旧的单页切片。
        const shownEnd = (cumulativePages ?? page) * 10;
        data = {
          ...info,
          txs: cumulativePages !== null ? filteredNative.slice(0, shownEnd) : filteredNative.slice((page - 1) * 10, page * 10),
          tokenTxs: cumulativePages !== null ? filteredTokenTxs.slice(0, shownEnd) : filteredTokenTxs.slice((page - 1) * 10, page * 10),
          txCount: filteredNative.length,
          tokenTxCount: filteredTokenTxs.length,
          txHasMore: filteredNative.length > shownEnd,
          tokenTxHasMore: filteredTokenTxs.length > shownEnd,
          txScanTruncated: info.txHasMore,
          txScannedCount: scannedCount,
          tokenTxScanTruncated: info.tokenTxHasMore ?? false,
          tokenTxScannedCount: scannedTokenCount,
        };
        break;
      }
      case "tx":
        data = await adapter.getTx(query);
        break;
      case "token":
        data = await adapter.getToken(query);
        break;
      case "block": {
        const height = Number(query);
        if (!Number.isInteger(height) || height < 0) {
          throw new ChainError(`区块高度无效：${query}`, {
            code: "INVALID_INPUT",
            status: 400,
          });
        }
        data = await adapter.getBlock(
          height,
          opts.maxAttempts || opts.bulkBlocks
            ? { maxAttempts: opts.maxAttempts, bulkBlocks: opts.bulkBlocks }
            : undefined,
        );
        break;
      }
    }
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
    // 日志写不 await（见上方缓存命中处注释）：D1 写单写者串行，绝不挤占用户可见查询路径。
    void logQuery20(chainId, type, query, "ok", Date.now() - startedAt, data.source);
    return data;
  } catch (error) {
    void logQuery20(chainId, type, query, "error", Date.now() - startedAt, adapter.source);
    if (error instanceof ChainError) throw error;
    throw new ChainError(
      `查询失败：${error instanceof Error ? error.message : String(error)}`,
      { code: "UPSTREAM_ERROR", status: 502, source: adapter.source },
    );
  }
}

/** 取某链最新区块高度（首页卡片用）。失败时抛错，由调用方显示“暂无”。 */
export async function getLatestHeight20(chainId: ChainId20, opts?: ChainFetchOptions): Promise<number> {
  const cfg = await getChainConfig(chainId).catch(() => null);
  if (cfg?.status === "disabled") {
    throw new ChainError(`该链已在后台停用或未接通：${chainId}`, { code: "CHAIN_DISABLED", status: 503 });
  }
  return getChainAdapter20(chainId).getLatestHeight(opts);
}

/** 链元数据 + D1 状态（供链选择器与后台使用；D1 读不到时默认 active）。 */
export async function listChains20(): Promise<
  { meta: (typeof CHAIN_METAS)[ChainId20]; status: string; configSource: string }[]
> {
  // 一次全表查询拿全 21 链配置（2026-12-02 后端审计 P1）：原先每链各调
  // 一次 getChainConfig，冷 isolate 下 21 次 D1 读；现一次查询 + 内存缓存回填。
  const configs = await getAllChainConfigs();
  return CHAIN_IDS20.map((id) => {
    const meta = CHAIN_METAS[id];
    const cfg = configs[id];
    return { meta, status: cfg?.status ?? "active", configSource: cfg?.configSource ?? "default" };
  });
}

/** 仅已启用的链（选择器用；未接通/已停用的链不显示）。 */
export async function listEnabledChains20(): Promise<(typeof CHAIN_METAS)[ChainId20][]> {
  const all = await listChains20();
  return all.filter((c) => c.status !== "disabled").map((c) => c.meta);
}
