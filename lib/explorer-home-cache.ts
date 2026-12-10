/**
 * 区块链浏览器首页上游数据跨请求缓存（页面缓存 2026-12-01，page-cache lane）。
 *
 * 背景：浏览器首页是 force-dynamic（最新区块为实时链上数据），冷渲染要发
 * 约 29–47 次上游子请求（21 链高度 + 首页链 6 区块 + 批量报价），线上实测
 * TTFB 约 9–10.6 秒。三路取数各走独立 unstable_cache 条目（60 秒，
 * 2026-12-07 高度冻结修复：原单体 ["explorer-home"] 条目的再验证要重跑
 * 全量取数、冷渲染可达 ~30 秒，反复撞 DO 30 秒上限、条目数小时冻住；
 * 拆成高度 / 区块 / 报价三条目后每段再验证只做本段取数、数秒完成），
 * 命中时不再发上游请求，TTFB 回到正常水平；页壳仍每请求渲染（force-dynamic
 * 不变），链选择器 / 搜索框等交互不受影响。
 *
 * 缓存键 = (homeChainId, enabledIds)：?chain= 各选链一份缓存条目；默认
 * （无 ?chain=，首页链 ETH）是最热的一份。无标签——上游链上数据不是后台
 * 可编辑内容，60 秒陈旧是数据本身固有的（区块/价格每秒都在变，页内对
 * 取不到的值本就显示“暂无”）；后台停用某链时，页内按当次 listEnabledChains20()
 * 的启用清单过滤，缓存里多余的链不显示、新启用的链最迟 60 秒内补齐高度。
 *
 * 分段缓存（2026-12-07 高度冻结修复 ②）：高度 / 区块 / 报价各一个独立
 * unstable_cache 条目（explorer-heights / explorer-blocks / explorer-prices，
 * 各 revalidate 60 秒）。旧单一条目 ["explorer-home"] 的再验证要重跑全量
 * 取数（冷渲染约 30 秒），撞上 DO 30 秒超时上限即被掐断、条目数小时不写回
 * （2026-12-06 高度冻结约 4 小时）；分段后单次再验证只剩本段取数，数秒完成。
 * 旧键废弃——新键冷启动一次即建新条目，无需迁移。
 * 高度段另有 5 分钟年龄护栏（capStaleExplorerHeights）：条目组装时刻记
 * heightsAssembledAt，超龄即标延迟、高度置“暂无”，不再静默展示旧高度；
 * 无组装时刻的旧条目按过期处理（2026-12-10 高度陈旧修复 ③）。
 *
 * 只缓存原始数据：区块的 age 文案按语言格式化，须由页内在渲染时按当前
 * 语言现算（缓存里不存格式化后的文案，否则第一请求的语言会污染其他语言）。
 *
 * 报价（2026-12-02 行情统一）：批量报价改走 lib/market.ts 的统一快照
 * （getUnifiedMarketSnapshot，2026-12-05 行情统一修复 A：与主页
 * /api/market 同一份快照、同一缓存键），不再直调 getPrices lazy——此前
 * 两路口径不一致（同刻 BTC 主页 $267M、浏览器 $85B）。lazyEngine 仍走
 * lazyPerCoin 兜底（批量源先行、逐币源只补缺价币种），报价仍排最后、失败
 * 只降级为个别价格“暂无”。
 */
import { unstable_cache } from "next/cache";
import { CHAIN_METAS, getLatestHeight20, queryChain20, type ChainId20 } from "@/lib/chains";
import {
  DEFAULT_REFRESH_SECONDS,
  GLOBAL_SNAPSHOT_MAX_AGE_MS,
  getUnifiedMarketSnapshot,
  projectMarketSnapshot,
  type MarketCoinDef,
} from "@/lib/market";
import { type PriceResult } from "@/lib/chains/price";
import type { BlockInfo20 } from "@/lib/chains/types";

/** 首页每链最新高度的单链预算（照搬原页逻辑，12 秒竞速超时）。 */
const FETCH_TIMEOUT_MS = 12000;

/** 首页缓存的单个区块原始数据（不含按语言格式化的 age）。 */
export interface ExplorerHomeBlockRaw {
  height: number;
  hash: string | null;
  timestamp: string | null;
  txCount: number | null;
  producer: string | null;
  source: string;
  /** 上游返回的取数时间；页内算 age 文案的“现在”基准（与原页同口径）。 */
  fetchedAt: string;
}

export interface ExplorerHomeData {
  /** 链 id → 最新高度；取不到为 null（页内显示“暂无”）。 */
  heights: Record<string, number | null>;
  /** 高度 stale 回退（2026-12-05）：任一链用了 ≤5 分钟的上次好高度时为 true。 */
  heightsStale?: boolean;
  /** 最旧合并高度值的取数时间（heightsStale 时为原取数时间，供前台显示“数据截至”）；无回退时为 undefined。 */
  heightsFetchedAt?: string;
  /** 高度段组装完成时刻（2026-12-07 高度冻结修复 ①）：本条目 heights 的取数
   * 时间，供服务时年龄护栏（capStaleExplorerHeights）用；无此字段的旧条目
   * 按过期处理（2026-12-10 高度陈旧修复 ③：高度置 null，不原样返回）。 */
  heightsAssembledAt?: string;
  /** 首页链最新 6 块（原始数据）；取不到为空数组。 */
  blocks: ExplorerHomeBlockRaw[];
  /** 6 块全取不到（原 homeBlocksFailed）。 */
  blocksFailed: boolean;
  /** 全链批量报价；批量源全败时为 null。 */
  prices: PriceResult | null;
  /** 链原生币市值/流通量（按 CoinGecko id 索引）；仅 CoinGecko 主路提供，
   * 引擎兜底时值为 null（页内按既有规则隐藏/显示“不支持”，绝不编造）。 */
  market: Record<string, { marketCap: number | null; circulatingSupply: number | null }>;
}

async function latestHeight(
  chain: ChainId20,
  maxAttempts: number,
  allowStaleHeight = false,
): Promise<number | null> {
  try {
    const result = await Promise.race([
      getLatestHeight20(chain, { maxAttempts, allowStaleHeight }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error("timeout")), FETCH_TIMEOUT_MS),
      ),
    ]);
    return result;
  } catch {
    return null;
  }
}

/**
 * 三路取数（2026-12-07 流式修复：高度与报价并行启动，区块只依赖首页链
 * 高度、与报价并行等；冷渲染首字节前耗时由三段串行之和降为
 * max(高度+区块, 报价)；子请求总量与预算不变，见原页注释）。
 * 取数预算与原页完全一致：高度 TON maxAttempts=6 + allowStaleHeight、
 * 首页链 2、其余 1；区块 maxAttempts=2、TON 时 bulkBlocks + maxAttempts=6；
 * 报价一次批量取（与主页同一快照函数，lazyEngine 兜底，见下）。
 * 扇出账（2026-11-30 四轮修复实测）：健康约 29–35 次（高度 25 + 区块 6
 * 或 TON 批量 1 + 报价 3–4）；首选端点限流时约 41–43 次；最坏（BTC 首页
 * 区块兜底 / TON 高度与区块同时兜底）约 43–47 次，仍在 50 上限内。
 * 2026-12-04 预算修复：报价段最坏由约 38 次（Kraken 逐币 Ticker+OHLC）
 * 降到约 9 次（CoinGecko markets 1 + simple/price 1 + Binance 1 +
 * Kraken 批量 Ticker 1 + OHLC 仅 Live Prices 6 币），冷渲染总量回到
 * 50 上限内；高度与区块仍按原上限计。
 * 保护策略是总量本身：高度与区块有硬上限（≤45 次），报价一次批量取；
 * 并行只改耗时，不改总量。
 */
/**
 * 全上游失败判定（2026-12-05 行情统一修复 C）：启用链非空、高度全空且
 * 报价全空时为真——此时返回空数据会被 unstable_cache 再验证写进条目、
 * 顶掉好价；抛错可让再验证保留旧条目。单独抽出供单元测试覆盖判定本身。
 * 2026-12-07 高度冻结修复 ②：生产路径已分段缓存，本判定只在未缓存组装器
 * fetchExplorerHomeData 内使用；生产路径 getExplorerHomeData 不抛错，
 * 改由各段降级 + 服务时年龄护栏兜底（见检查点）。
 */
export function isTotalUpstreamFailure(
  heights: Record<string, number | null>,
  prices: PriceResult | null,
  enabledCount: number,
): boolean {
  if (enabledCount <= 0 || prices !== null) return false;
  return Object.values(heights).every((h) => h === null);
}

/** 高度段 stale 回退窗口（2026-12-05 高度 stale 回退 lane）：与价格 5 分钟口径一致。 */
export const EXPLORER_HEIGHTS_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * 模块级上次好高度（per-isolate 内存，与价格 staleFallback 同局限：
 * 冷 isolate 首渲无旧值，仍可能“暂无”，不回归）。随成功取数更新。
 */
const lastKnownHeights = new Map<string, { height: number; fetchedAt: string }>();

/**
 * 高度单调性校验（2026-12-10 高度陈旧修复 ①，纯函数，便于单元测试）：
 * 上游高度源是多源竞速（BTC 三源 Promise.any 先胜者为准），某源可能返回
 * 一年前甚至更旧的高度；新高度低于该链上次确认高度即判脏——该链置 null
 * 显示“暂无”，不显示旧数。等于上次高度时放行（同一高度重复取到是正常
 * 的，慢链两次取样之间可能不出块）。调用方负责：被判脏的链不更新
 * lastKnown、也不参与 stale 回退（回退会把上次好值顶回来，仍属旧数）。
 */
export function rejectRegressedHeights(
  heights: Record<string, number | null>,
  known: Map<string, { height: number; fetchedAt: string }>,
): { heights: Record<string, number | null>; rejected: string[] } {
  const out: Record<string, number | null> = {};
  const rejected: string[] = [];
  for (const [id, h] of Object.entries(heights)) {
    const k = known.get(id);
    if (h !== null && k && h < k.height) {
      out[id] = null;
      rejected.push(id);
    } else {
      out[id] = h;
    }
  }
  return { heights: out, rejected };
}

/**
 * 高度段 stale 回退（纯函数，便于单元测试）：单链取数失败（null）时，
 * 若 lastKnown 有 ≤5 分钟的旧值则返回旧值并记 stale；超 5 分钟置 null。
 * heightsFetchedAt 取最旧回退值的取数时间（与价格 fetchedAt 即原快照时间
 * 同口径）；无回退时 heightsStale=false、heightsFetchedAt=null。
 * 边界含内（恰好 5 分钟保留），与价格 capStaleExplorerPrices 同口径。
 * skipFallback（2026-12-10 高度陈旧修复 ①）：被单调性校验判脏的链不参与
 * 回退——回退值本身就是旧数，判脏链宁缺毋滥，等下次再验证取到更新值再恢复。
 */
export function applyStaleHeights(
  heights: Record<string, number | null>,
  known: Map<string, { height: number; fetchedAt: string }>,
  nowMs = Date.now(),
  skipFallback: ReadonlySet<string> = new Set(),
): { heights: Record<string, number | null>; heightsStale: boolean; heightsFetchedAt: string | null } {
  let heightsStale = false;
  let oldestMs: number | null = null;
  const out: Record<string, number | null> = {};
  for (const [id, h] of Object.entries(heights)) {
    if (h !== null) {
      out[id] = h;
      continue;
    }
    if (skipFallback.has(id)) {
      out[id] = null;
      continue;
    }
    const k = known.get(id);
    const fetchedMs = k ? Date.parse(k.fetchedAt) : Number.NaN;
    if (k && !Number.isNaN(fetchedMs) && nowMs - fetchedMs <= EXPLORER_HEIGHTS_MAX_AGE_MS) {
      out[id] = k.height;
      heightsStale = true;
      if (oldestMs === null || fetchedMs < oldestMs) oldestMs = fetchedMs;
    } else {
      out[id] = null;
    }
  }
  return { heights: out, heightsStale, heightsFetchedAt: oldestMs === null ? null : new Date(oldestMs).toISOString() };
}

/**
 * 报价段单取（2026-12-07 流式修复）：原 fetchExplorerHomeData 内第三段
 * 原样抽出——统一快照 + 投影到本页链原生币，组装 prices + market。
 * 不取高度、不取区块；供 ① fetchExplorerHomeData 内与高度段并行、
 * ② 空价时只重取报价段（refetchPricesOnly），冷 + 空价不再翻倍。
 * 失败只降级（prices null、market {}），不抛错。
 */
export async function fetchExplorerPrices(
  enabledIds: string[],
): Promise<Pick<ExplorerHomeData, "prices" | "market">> {
  let prices: PriceResult | null = null;
  let market: ExplorerHomeData["market"] = {};
  try {
    // 2026-12-02 行情统一：与主页同一快照函数（CoinGecko /coins/markets
    // 主路 + 引擎兜底），同源优先级、同成交量口径；lazyEngine 保住子请求
    // 预算（见 lib/market.ts MarketSnapshotOptions）。多链共用同一
    // coingeckoId 时去重（Base / Arbitrum / Optimism 与 ETH 共用 'ethereum'）。
    // 2026-12-05 行情统一修复 A：改走统一快照（23 币）再投影到本页链原生币
    // ——与首页 /api/market 同一份快照、同一缓存键，一次成功取数暖两路。
    const chainCoins: MarketCoinDef[] = [];
    const seenIds = new Set<string>();
    for (const id of enabledIds) {
      const meta = CHAIN_METAS[id as ChainId20];
      const geckoId = meta?.coingeckoId;
      if (!geckoId || seenIds.has(geckoId)) continue;
      seenIds.add(geckoId);
      chainCoins.push({ id: geckoId, symbol: meta.symbol, name: meta.name });
    }
    const snapshot = projectMarketSnapshot(
      await getUnifiedMarketSnapshot({ lazyEngine: true }),
      chainCoins,
    );
    // 市值/流通量与报价同一次快照、同一缓存条目，不新增上游调用；
    // 与 prices 的全无价门不同：即使全无价也照实透传（值多为 null）。
    for (const c of snapshot.items) {
      market[c.id] = { marketCap: c.marketCap ?? null, circulatingSupply: c.circulatingSupply ?? null };
    }
    // 全无价（source none）时保持 null，与旧 getPrices 全败口径一致：
    // 页内 homeOverview.failed（batchPrices === null && homeHeight === null）
    // 与 MarketGrid 空态都依赖它。
    if (snapshot.items.some((c) => c.price !== null)) {
      const priceMap: PriceResult["prices"] = {};
      const sourceMap: Record<string, string> = {};
      // 成交量口径随快照透传（行情口径 lane A2：PriceResult.volumeScopes 必填）；
      // 快照条目自带每币 volumeScope（market / exchange / null）。
      const volumeScopes: PriceResult["volumeScopes"] = {};
      for (const c of snapshot.items) {
        priceMap[c.id] =
          c.price !== null
            ? { usd: c.price, change24h: c.change24h, volume24h: c.volume24h }
            : null;
        if (c.price !== null) {
          sourceMap[c.id] = snapshot.sources?.[c.id] ?? snapshot.source;
        }
        volumeScopes[c.id] = c.volumeScope ?? null;
      }
      prices = {
        prices: priceMap,
        volumeScopes,
        source: snapshot.source,
        sources: sourceMap,
        fetchedAt: snapshot.updatedAt,
        // 旧价复用标记随快照透传（2026-12-05 stale 提示接线）：stale 时
        // 浏览器页 MarketGrid / 链墙提示“行情延迟”，fetchedAt 即原快照时间。
        stale: snapshot.stale ?? false,
      };
    }
  } catch {
    prices = null;
    market = {};
  }
  return { prices, market };
}

/**
 * 区块段单取（2026-12-07 流式修复）：原 fetchExplorerHomeData 内第二段
 * 原样抽出——首页链最新 6 块。只依赖首页链高度（homeHeight），不依赖报价。
 */
async function fetchHomeBlocks(
  homeChainId: string | null,
  homeHeight: number | null,
): Promise<Pick<ExplorerHomeData, "blocks" | "blocksFailed">> {
  const homeMeta = homeChainId ? CHAIN_METAS[homeChainId as ChainId20] : undefined;
  if (!homeMeta || !homeChainId) return { blocks: [], blocksFailed: false };
  if (homeHeight === null) return { blocks: [], blocksFailed: true };
  const blockResults = await Promise.all(
    Array.from({ length: 6 }, (_, i) => homeHeight - i).map(async (h) => {
      try {
        const r = await Promise.race([
          queryChain20(homeChainId, "block", String(h), {
            maxAttempts: homeChainId === "ton" ? 6 : 2,
            bulkBlocks: homeChainId === "ton",
          }),
          new Promise<never>((_resolve, reject) =>
            setTimeout(() => reject(new Error("timeout")), FETCH_TIMEOUT_MS),
          ),
        ]);
        if (r && typeof r === "object" && "height" in r) {
          const b = r as BlockInfo20;
          return {
            height: b.height,
            hash: b.hash ?? null,
            timestamp: b.timestamp,
            txCount: b.txCount ?? null,
            producer: typeof b.extra?.miner === "string" ? (b.extra.miner as string) : null,
            source: homeMeta.source,
            fetchedAt: b.fetchedAt,
          } satisfies ExplorerHomeBlockRaw;
        }
        return null;
      } catch {
        return null;
      }
    }),
  );
  const blocks = blockResults.filter((b): b is ExplorerHomeBlockRaw => b !== null);
  return { blocks, blocksFailed: blocks.length === 0 };
}

/**
 * 高度段单取（2026-12-07 高度冻结修复 ②）：原 fetchExplorerHomeData 内第一段
 * 原样抽出——21 链并行取高度 + 成功值记入模块级 lastKnown + stale 回退。
 * 只取高度，不取区块、不取报价；供 ① fetchExplorerHomeData 内与报价/
 * 区块并行、② 独立 unstable_cache 条目（explorer-heights）。单次再验证
 * 只剩 21 次并行取数（冷渲染数秒），不再被 30 秒 DO 超时掐断。
 * 单链失败只降级（null + ≤5 分钟 lastKnown 回退），不抛错；全灭时仍返回
 * 全 null（页内“暂无”空态），不走错误页——旧 C-守卫只在整条目级才抛错，
 * 分段后高度段不知报价状态，不再代行整条目守卫（见检查点）。
 */
export interface ExplorerHeightsData {
  heights: Record<string, number | null>;
  heightsStale?: boolean;
  heightsFetchedAt?: string;
  /** 本段组装完成时刻（高度值的取数时间），供服务时年龄护栏用。 */
  assembledAt: string;
}

export async function fetchExplorerHeights(
  homeChainId: string | null,
  enabledIds: string[],
): Promise<ExplorerHeightsData> {
  const heights: Record<string, number | null> = {};
  await Promise.all(
    enabledIds.map(async (id) => {
      heights[id] = await latestHeight(
        id as ChainId20,
        id === "ton" ? 6 : id === homeChainId ? 2 : 1,
        id === "ton",
      );
    }),
  );

  // 高度单调性校验（2026-12-10 高度陈旧修复 ①）：新高度低于该链上次确认
  // 高度即判脏（上游竞速源可能返回一年前的旧值，见 2026-12-10 诊断）——
  // 判脏链置 null 显示“暂无”，不更新 lastKnown、不参与 stale 回退。
  // 注意：lastKnown 是 per-isolate 内存，冷 isolate 首渲无基线、校验不生效，
  // 仍可能放行首个旧值；这是本层能力的边界，见检查点。
  const { heights: checkedHeights, rejected } = rejectRegressedHeights(heights, lastKnownHeights);
  if (rejected.length > 0) {
    console.warn(
      `[explorer-heights] regressed heights rejected: ${rejected
        .map((id) => `${id}=${heights[id]}<${lastKnownHeights.get(id)?.height}`)
        .join(", ")}`,
    );
  }
  // 高度 stale 回退（2026-12-05）：成功取到的高度记入模块级 lastKnown，
  // 供下次单链失败时顶替；取数时间取本次组装完成时刻（各链取数在数秒内
  // 完成，5 分钟窗口下误差可忽略）。
  const assembledAt = new Date().toISOString();
  for (const [id, h] of Object.entries(checkedHeights)) {
    if (h !== null) lastKnownHeights.set(id, { height: h, fetchedAt: assembledAt });
  }
  const staleHeights = applyStaleHeights(checkedHeights, lastKnownHeights, Date.now(), new Set(rejected));
  // 轻量失败日志（2026-12-07 高度冻结修复，③顺手）：本函数只在缓存未命中 /
  // 再验证时跑一次，不在每次请求上跑——DO 再验证的部分失败从此可见。
  const failedCount = Object.values(staleHeights.heights).filter((h) => h === null).length;
  if (failedCount > 0) {
    console.warn(
      `[explorer-heights] ${failedCount}/${enabledIds.length} heights null after stale fallback (home=${homeChainId ?? "none"})`,
    );
  }
  // 条目可观测性（2026-12-10 高度陈旧修复 ⑤）：每次组装（即每次条目写入 /
  // 再验证）记一行写入时间 + 各链高度，供下次诊断直接比对 R2 条目内容
  // （条目本身已有 assembledAt + heights 字段，本行让它进 Worker 日志）。
  console.info(
    `[explorer-heights] entry assembled at ${assembledAt}: ${enabledIds
      .map((id) => `${id}=${staleHeights.heights[id] ?? "null"}`)
      .join(" ")}`,
  );
  return {
    heights: staleHeights.heights,
    heightsStale: staleHeights.heightsStale,
    heightsFetchedAt: staleHeights.heightsFetchedAt ?? undefined,
    assembledAt,
  };
}

/**
 * 区块段单取（2026-12-07 高度冻结修复 ②）：原 fetchExplorerHomeData 内第二段
 * 抽出——先单取首页链高度（1 次调用；与高度段的首页链高度可能差 1 块，属
 * 实时数据固有误差），再取最新 6 块（原 fetchHomeBlocks 不动）。只依赖
 * homeChainId，不依赖高度段结果，故可与高度/报价两段并行；独立
 * unstable_cache 条目（explorer-blocks，键只含 homeChainId，不含高度——
 * 按高度分键会使每出一块产生一个永不再命中的条目，R2 只增不减）。
 */
export interface ExplorerBlocksData {
  blocks: ExplorerHomeBlockRaw[];
  blocksFailed: boolean;
}

export async function fetchExplorerBlocks(
  homeChainId: string | null,
): Promise<ExplorerBlocksData> {
  if (!homeChainId) return { blocks: [], blocksFailed: false };
  const homeHeight = await latestHeight(
    homeChainId as ChainId20,
    homeChainId === "ton" ? 6 : 2,
    homeChainId === "ton",
  );
  const { blocks, blocksFailed } = await fetchHomeBlocks(homeChainId, homeHeight);
  // 轻量失败日志（与高度段同口径）：只在缓存未命中 / 再验证时跑一次。
  if (blocksFailed) {
    console.warn(
      `[explorer-blocks] home chain ${homeChainId} blocks unavailable (height=${homeHeight ?? "null"})`,
    );
  }
  return { blocks, blocksFailed };
}

export async function fetchExplorerHomeData(
  homeChainId: string | null,
  enabledIds: string[],
): Promise<ExplorerHomeData> {
  // 2026-12-07 高度冻结修复 ②：三段改走独立单取函数并行——高度 / 区块 /
  // 报价各只做自己的取数，冷渲染首字节前耗时仍为 max(高度+区块, 报价)
  // （区块段内含 1 次首页链高度取数）；子请求总量与预算不变（仍按原上限计，
  // 见文件头注释）。2026-12-07 流式修复的并行性保持：报价 fetch 在高度
  // 未完成前即已启动（见 tests/explorer-streaming-fix.test.ts ③）。
  const [heightsPart, blocksPart, pricesPart] = await Promise.all([
    fetchExplorerHeights(homeChainId, enabledIds),
    fetchExplorerBlocks(homeChainId),
    fetchExplorerPrices(enabledIds),
  ]);

  // C：全上游失败时抛错而不是返回空数据——本函数是未缓存的组装器，守卫
  // 保留供既有调用方（测试 / refetchWhenPricesNull 闭包）沿用旧口径。
  // 与旧版一处差别：守卫看的是回退后的高度（旧版看原始高度）——原始高度
  // 全灭但回退补上 ≥1 链时不再抛错，改为返回回退高度 + “暂无”报价，
  // 好过错误页。生产路径 getExplorerHomeData 不走本函数：三段条目已各自
  // 写缓存，组装后抛错保不住已写条目，改由各段降级 + 服务时年龄护栏兜底。
  if (isTotalUpstreamFailure(heightsPart.heights, pricesPart.prices, enabledIds.length)) {
    throw new Error("explorer home: all upstreams failed (no heights and no prices)");
  }

  return {
    heights: heightsPart.heights,
    heightsStale: heightsPart.heightsStale,
    heightsFetchedAt: heightsPart.heightsFetchedAt,
    heightsAssembledAt: heightsPart.assembledAt,
    blocks: blocksPart.blocks,
    blocksFailed: blocksPart.blocksFailed,
    prices: pricesPart.prices,
    market: pricesPart.market,
  };
}

/** Explorer 价格快照年龄上限（修法 A，2026-12-04）：超过 5 分钟即视为陈旧，丢弃展示。 */
export const EXPLORER_PRICES_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * 价格段年龄护栏：缓存条目本身按 revalidate: 60 刷新，但再验证可能因 DO 超时
 * 等原因冻结数小时（2026-12-04 根因 D：Explorer 快照冻结约 3 小时）；超龄的
 * 价格快照不再展示，置 null 走页内既有“暂无报价”空态。只动价格段（prices +
 * market，同一次市场快照）；高度/区块是链上数据、有自己的陈旧语义与“暂无”
 * 规则，不动。不在超龄时内联重取（那会让每次超龄命中都付出约 10 秒冷渲染，
 * 且不回写 unstable_cache 条目）；靠修好的 DO 再验证回填。
 * 服务时重标 stale（2026-12-05 全局兜底跟进）：保留条目在 30 秒–5 分钟窗口
 * 内原先无“行情延迟”标记——快照组装时是新鲜的，但条目在 unstable_cache 里
 * 坐了几分钟后 fetchedAt 已超刷新间隔；按年龄重标 stale，前台据此提示延迟。
 * 阈值取 DEFAULT_REFRESH_SECONDS（30 秒）：浏览器页统一快照固定用默认 30 秒，
 * 与首页 B 的边缘命中标 stale 同口径。
 * 兜底价保留（2026-12-05 兜底第三轮 market-fallback-3）：已标 stale 的兜底
 * 快照（R2 全局兜底 30 分钟窗内、内存 5 分钟回退、边缘超 TTL）不再被 5 分钟
 * 上限丢弃——它已诚实标延迟，前台据此提示“行情延迟”，与首页同口径；否则
 * 坏相位超 5 分钟后浏览器页恒全空（2026-12-05 13:04 / 13:09 / 13:19 三轮
 * live 观测：首页有 R2 旧价，浏览器页全 “No quote”）。未标 stale 却超
 * 5 分钟的条目仍置 null（冻结护栏原意不变）；超 30 分钟（R2 窗外）一律置 null。
 * 边界含内：恰好 5 分钟 / 恰好 30 分钟均保留。
 */
export function capStaleExplorerPrices(data: ExplorerHomeData, nowMs = Date.now()): ExplorerHomeData {
  const fetchedAt = data.prices?.fetchedAt;
  if (!fetchedAt) return data;
  const ageMs = nowMs - Date.parse(fetchedAt);
  if (Number.isNaN(ageMs)) return data;
  // 已标 stale 的兜底快照：30 分钟窗内保留（与 R2 全局兜底同口径，见
  // lib/market.ts GLOBAL_SNAPSHOT_MAX_AGE_MS）；超 30 分钟一律丢弃。
  // 未标 stale 的条目：5 分钟上限不变（冻结护栏）。
  if (
    ageMs > EXPLORER_PRICES_MAX_AGE_MS &&
    !(data.prices?.stale && ageMs <= GLOBAL_SNAPSHOT_MAX_AGE_MS)
  ) {
    return { ...data, prices: null, market: {} };
  }
  if (ageMs > DEFAULT_REFRESH_SECONDS * 1000 && data.prices && !data.prices.stale) {
    return { ...data, prices: { ...data.prices, stale: true } };
  }
  return data;
}

/**
 * 高度段年龄护栏（2026-12-07 高度冻结修复 ①）：与 capStaleExplorerPrices
 * 同口径（5 分钟）。缓存条目本身按 revalidate: 60 刷新，但再验证可能因
 * DO 超时冻结数小时（2026-12-06 根因：浏览器页高度冻结约 4 小时）；超龄的
 * 高度不再静默展示——全部置 null 走页内既有“暂无”空态，同时标 heightsStale、
 * heightsFetchedAt 取条目组装时刻（有更旧的回退时间时取回退时间），ChainWall
 * 据此在标题下提示“高度延迟 · 数据截至 HH:MM”（既有渲染位，不动组件）。
 * 只动高度段（heights + heightsStale + heightsFetchedAt）；区块/报价各有
 * 自己的年龄语义，不动。不在超龄时内联重取（那会让每次超龄命中都付出约
 * 10 秒冷渲染，且不回写 unstable_cache 条目）；靠修好的分段 DO 再验证回填。
 * 边界含内：恰好 5 分钟保留，与价格护栏同口径。无 heightsAssembledAt 的
 * 旧条目（2026-12-10 高度陈旧修复 ③，收口旁路）：无法证明新鲜度，不得原样
 * 返回，按过期处理——高度全部置 null 走“暂无”空态、标 stale；下次再验证
 * 写回带 assembledAt 的新条目后恢复。
 */
export function capStaleExplorerHeights(data: ExplorerHomeData, nowMs = Date.now()): ExplorerHomeData {
  const assembledAt = data.heightsAssembledAt;
  if (!assembledAt) {
    const nulled: Record<string, number | null> = {};
    for (const id of Object.keys(data.heights)) nulled[id] = null;
    return {
      ...data,
      heights: nulled,
      heightsStale: true,
      heightsFetchedAt: data.heightsFetchedAt,
    };
  }
  const ageMs = nowMs - Date.parse(assembledAt);
  if (Number.isNaN(ageMs) || ageMs <= EXPLORER_HEIGHTS_MAX_AGE_MS) return data;
  const nulled: Record<string, number | null> = {};
  for (const id of Object.keys(data.heights)) nulled[id] = null;
  return {
    ...data,
    heights: nulled,
    heightsStale: true,
    heightsFetchedAt: data.heightsFetchedAt ?? assembledAt,
  };
}

/**
 * 分段缓存（2026-12-07 高度冻结修复 ②）：高度 / 区块 / 报价各一个独立
 * unstable_cache 条目（R2），各 revalidate 60 秒。旧单一条目
 * ["explorer-home"] 的再验证要重跑全量取数（冷渲染约 30 秒），撞上 DO
 * 30 秒超时上限即被掐断、条目数小时不写回；分段后单次再验证只剩本段取数
 * （高度 21 次并行、区块 1 高度 + 6 块、报价 1 批量快照），数秒完成。
 * 旧键废弃——新键冷启动一次即建新条目，无需迁移。
 */
const getExplorerHeightsCached = unstable_cache(fetchExplorerHeights, ["explorer-heights"], {
  revalidate: 60,
});
const getExplorerBlocksCached = unstable_cache(fetchExplorerBlocks, ["explorer-blocks"], {
  revalidate: 60,
});
const getExplorerPricesCached = unstable_cache(fetchExplorerPrices, ["explorer-prices"], {
  revalidate: 60,
});

/**
 * 空价条目直取（2026-12-05 浏览器页价格缺失修复 ①）：缓存条目 prices 为
 * null 时（高度有值、价格全空——C-守卫只在“高度全灭 + 行情全灭”时抛错
 * 保旧条目，空价结果会被 unstable_cache 再验证写进条目、顶掉好价），做
 * 一次不走缓存的直取；有价即用（不回写条目，下次命中仍走缓存），仍无价
 * 或直取抛错（全上游失败）则原样返回缓存条目。决策抽成纯函数供单元测试；
 * 直取本身由调用方以闭包传入（fetchExplorerHomeData）。
 * 2026-12-07 流式修复：getExplorerHomeData 已改走只重取报价段的
 * refetchPricesOnly（完整直取会重做 21 链高度 + 6 区块 + 报价，冷 + 空价
 * 时工作量翻倍）；本函数保留导出供既有测试兼容，不再被生产路径调用。
 */
export async function refetchWhenPricesNull(
  cached: ExplorerHomeData,
  refetch: () => Promise<ExplorerHomeData>,
): Promise<ExplorerHomeData> {
  if (cached.prices !== null) return cached;
  try {
    const fresh = await refetch();
    if (fresh.prices !== null) return fresh;
  } catch {
    // 直取失败：原样返回缓存条目，不降级、不抛错。
  }
  return cached;
}

/**
 * 空价条目只重取报价段（2026-12-07 流式修复）：缓存条目 prices 为 null
 * 时只重取报价（fetchExplorerPrices），不重做 21 链高度与 6 区块——冷 +
 * 空价时不再让工作量翻倍；有价即把 prices + market 合并回缓存条目
 * （高度/区块沿用缓存值，不回写条目），仍无价或重取抛错则原样返回缓存
 * 条目。空价本就可显示“暂无”，不阻塞页壳与高度区流式输出。
 */
export async function refetchPricesOnly(
  cached: ExplorerHomeData,
  refetchPrices: () => Promise<Pick<ExplorerHomeData, "prices" | "market">>,
): Promise<ExplorerHomeData> {
  if (cached.prices !== null) return cached;
  try {
    const fresh = await refetchPrices();
    if (fresh.prices !== null) {
      return { ...cached, prices: fresh.prices, market: fresh.market };
    }
  } catch {
    // 只重取报价失败：原样返回缓存条目，不降级、不抛错。
  }
  return cached;
}

/**
 * 浏览器首页上游数据（60 秒分段缓存 + 高度/价格两段 5 分钟年龄上限）。参数只接可序列化值（首页链 id、
 * 启用链 id 列表）；D1 启用清单由调用方（页内）每请求现查后传入。
 */
export async function getExplorerHomeData(
  homeChainId: string | null,
  enabledIds: string[],
): Promise<ExplorerHomeData> {
  // 三段并行取缓存条目（各段独立再验证，互不拖垮）；空价条目只重取报价段
  // （2026-12-07 流式修复）；最后过两段年龄护栏（高度在先——护栏只读
  // heightsAssembledAt，与报价段无关，顺序不影响结果）。
  const [heightsPart, blocksPart, pricesPart] = await Promise.all([
    getExplorerHeightsCached(homeChainId, enabledIds),
    getExplorerBlocksCached(homeChainId),
    getExplorerPricesCached(enabledIds),
  ]);
  const assembled: ExplorerHomeData = {
    heights: heightsPart.heights,
    heightsStale: heightsPart.heightsStale,
    heightsFetchedAt: heightsPart.heightsFetchedAt,
    heightsAssembledAt: heightsPart.assembledAt,
    blocks: blocksPart.blocks,
    blocksFailed: blocksPart.blocksFailed,
    prices: pricesPart.prices,
    market: pricesPart.market,
  };
  const served = await refetchPricesOnly(assembled, () => fetchExplorerPrices(enabledIds));
  return capStaleExplorerPrices(capStaleExplorerHeights(served));
}
