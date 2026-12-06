/**
 * 区块链浏览器首页上游数据跨请求缓存（页面缓存 2026-12-01，page-cache lane）。
 *
 * 背景：浏览器首页是 force-dynamic（最新区块为实时链上数据），冷渲染要发
 * 约 29–47 次上游子请求（21 链高度 + 首页链 6 区块 + 批量报价），线上实测
 * TTFB 约 9–10.6 秒。把这三路取数包进 unstable_cache（60 秒），命中时
 * 不再发上游请求，TTFB 回到正常水平；页壳仍每请求渲染（force-dynamic
 * 不变），链选择器 / 搜索框等交互不受影响。
 *
 * 缓存键 = (homeChainId, enabledIds)：?chain= 各选链一份缓存条目；默认
 * （无 ?chain=，首页链 ETH）是最热的一份。无标签——上游链上数据不是后台
 * 可编辑内容，60 秒陈旧是数据本身固有的（区块/价格每秒都在变，页内对
 * 取不到的值本就显示“暂无”）；后台停用某链时，页内按当次 listEnabledChains20()
 * 的启用清单过滤，缓存里多余的链不显示、新启用的链最迟 60 秒内补齐高度。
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
 * 高度段 stale 回退（纯函数，便于单元测试）：单链取数失败（null）时，
 * 若 lastKnown 有 ≤5 分钟的旧值则返回旧值并记 stale；超 5 分钟置 null。
 * heightsFetchedAt 取最旧回退值的取数时间（与价格 fetchedAt 即原快照时间
 * 同口径）；无回退时 heightsStale=false、heightsFetchedAt=null。
 * 边界含内（恰好 5 分钟保留），与价格 capStaleExplorerPrices 同口径。
 */
export function applyStaleHeights(
  heights: Record<string, number | null>,
  known: Map<string, { height: number; fetchedAt: string }>,
  nowMs = Date.now(),
): { heights: Record<string, number | null>; heightsStale: boolean; heightsFetchedAt: string | null } {
  let heightsStale = false;
  let oldestMs: number | null = null;
  const out: Record<string, number | null> = {};
  for (const [id, h] of Object.entries(heights)) {
    if (h !== null) {
      out[id] = h;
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

export async function fetchExplorerHomeData(
  homeChainId: string | null,
  enabledIds: string[],
): Promise<ExplorerHomeData> {
  // 2026-12-07 流式修复：三段取数由串行改并行——报价不依赖高度，先启动
  // 报价 promise；高度到后，区块（只依赖首页链高度）与报价并行等。
  // 冷渲染首字节前耗时由三段串行之和降为 max(高度+区块, 报价)；子请求
  // 总量与预算不变（仍按原上限计，见文件头注释）。
  const pricesPromise = fetchExplorerPrices(enabledIds);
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

  // 高度 stale 回退（2026-12-05）：成功取到的高度记入模块级 lastKnown，
  // 供下次单链失败时顶替；取数时间取本次组装完成时刻（各链取数在数秒内
  // 完成，5 分钟窗口下误差可忽略）。
  const heightsAssembledAt = new Date().toISOString();
  for (const [id, h] of Object.entries(heights)) {
    if (h !== null) lastKnownHeights.set(id, { height: h, fetchedAt: heightsAssembledAt });
  }

  const homeHeight = homeChainId ? (heights[homeChainId] ?? null) : null;
  const [{ blocks, blocksFailed }, { prices, market }] = await Promise.all([
    fetchHomeBlocks(homeChainId, homeHeight),
    pricesPromise,
  ]);

  // C：全上游失败时抛错而不是返回空数据——unstable_cache 再验证抛错时
  // 保留旧条目，好价不被空结果顶掉。冷缓存首请求遇此条件会走 Next 默认
  // 错误页而非“暂无”空态；条件极窄（21 链高度全灭 + 行情全灭同时发生），
  // 接受该取舍（见检查点）。
  if (isTotalUpstreamFailure(heights, prices, enabledIds.length)) {
    throw new Error("explorer home: all upstreams failed (no heights and no prices)");
  }

  // 高度 stale 回退（2026-12-05）：在 C-守卫之后应用——守卫看原始高度
  // （全灭 + 无价时仍抛错保旧条目）；回退只影响返回的 heights 记录
  // （ChainWall 最新块 + 概览卡 latestBlock）。区块栏仍用原始高度。
  const staleHeights = applyStaleHeights(heights, lastKnownHeights);
  return {
    heights: staleHeights.heights,
    blocks,
    blocksFailed,
    prices,
    market,
    heightsStale: staleHeights.heightsStale,
    heightsFetchedAt: staleHeights.heightsFetchedAt ?? undefined,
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

const getExplorerHomeDataCached = unstable_cache(fetchExplorerHomeData, ["explorer-home"], {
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
 * 浏览器首页上游数据（60 秒缓存 + 价格段 5 分钟年龄上限）。参数只接可序列化值（首页链 id、
 * 启用链 id 列表）；D1 启用清单由调用方（页内）每请求现查后传入。
 */
export async function getExplorerHomeData(
  homeChainId: string | null,
  enabledIds: string[],
): Promise<ExplorerHomeData> {
  const data = await getExplorerHomeDataCached(homeChainId, enabledIds);
  // 空价条目只重取报价段（2026-12-07 流式修复）：缓存条目 prices 为
  // null 时不直接服务空价——先只重取报价段，有价即用；重取结果同样过
  // 年龄护栏。原完整直取（refetchWhenPricesNull）会重做高度 + 区块 +
  // 报价，冷 + 空价时工作量翻倍，已停用。
  const served = await refetchPricesOnly(data, () => fetchExplorerPrices(enabledIds));
  return capStaleExplorerPrices(served);
}
