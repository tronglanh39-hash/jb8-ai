import { getPrices, getVolumes, type PriceFetchFailure, type VolumeScope } from "@/lib/chains/price";
import type { D1Like } from "@/lib/d1";
import { edgeCacheGet, edgeCachePut } from "@/lib/edge-cache";
import {
  readGlobalMarketSnapshot,
  writeGlobalMarketSnapshot,
} from "@/lib/market-global-snapshot";
import { getSetting } from "@/lib/site-config";

/**
 * 行情快照（B 组 2026-11-25 自 app/api/market/route.ts 抽出，与路由共用同一份逻辑，
 * 供首页 Server Component 首屏直出真实行情，见 app/[locale]/(home)/page.tsx）。
 *
 * 数据源：CoinGecko /coins/markets（含 sparkline 与 total_volume）首选；整体无价时
 * 走统一报价引擎 getPrices（CoinPaprika → Kraken → Binance，
 * 见 lib/chains/price.ts）；均无 Key。
 * 2026-11-25 线上实测：CoinGecko、Binance、CoinPaprika 在 Workers 出口均不可用
 * （/api/market 与 /api/blockchain/price 均返回 source:"none"），故引擎又加
 * Kraken 一道兜底。
 * 2026-12-04 踢出 CoinLore（全币种冻结，见 lib/chains/price.ts 文件头）：此后
 * 引擎源为 CoinGecko → CoinPaprika → Kraken → Binance；中位数前剔离群值。
 * TON 的 CoinGecko id 须为 the-open-network（旧代码误写 toncoin，CoinGecko 查不到，
 * 这就是 TON 长期无报价的原因之一），CoinPaprika 的 TON 条目错标为 GRAM 故不映射，
 * TON 只走 CoinGecko、Kraken（TONUSD）或 Binance（TONUSDT）。
 * 2026-12-04 行情韧性（生产全站无价根因调查后）：① 快照加逐源失败明细
 * （failures：源/HTTP 状态/耗时）；② 空快照（source "none"）只返回不缓存，
 * 与 price.ts 同口径；③ 失败时返回 5 分钟内的上次好快照并标记 stale；
 * ④ CoinGecko 主路超时 8s→4s、引擎 fetchJson 8s→5s。stale 标记与原
 * updatedAt 一并返回，前台可据此提示旧价年龄；超 5 分钟的好快照不再复用。
 * 服务端缓存时长取后台刷新间隔（默认 30 秒，与前台刷新对齐），失败时返回 price:null 的条目，
 * 前台显示“暂无报价”，绝不编造价格。币种清单与刷新间隔后台可配（G3）：见本文件
 * getMarketConfig / system_settings market_coins_default、market_coins_expanded、
 * market_refresh_seconds。
 *
 * 24h 成交量 volume24h（B 组 2026-11-25 根因修复）：
 * 根因不是“各源都没有成交量”，而是报价引擎 PriceQuote 没有 volume24h 字段，
 * 四个备源解析时都丢弃了成交量——CoinGecko 是唯一映射 total_volume 的源，
 * 它在 Workers 出口不可用时，全站成交量恒为 null，前台只能显示“—”。
 * 现各备源均映射真实成交量（逐源实测见 lib/chains/price.ts 文件头）：
 * CoinPaprika volume_24h、Kraken v[1]×p[1]、Binance quoteVolume。
 * 价格已取到但成交量仍为 null 的币种，再用引擎单独补一次成交量（只取 volume24h，
 * 不覆盖已有价格/涨跌幅）；仍无任何源能提供时保持 null，前台隐藏该字段。
 * 第二批补（2026-11-25）：补量改走 getVolumes 而非 getPrices——getPrices 按价格
 * 先到先得，首个给价的源即使量为 null 也会挡住后面的源；getVolumes 对每个源
 * 只取量、逐源穷举，先有量者胜。
 * 口径提醒：Kraken/Binance 的量为单所成交额，不等同 CoinGecko 全市场 total_volume。
 * 2026-12-02 行情统一：本文件是全站唯一行情数据源——主页（/api/market +
 * 首页首屏直出）与浏览器页（lib/explorer-home-cache.ts）都走
 * getMarketSnapshotForCoins。浏览器页此前直调 getPrices lazy（不走
 * /coins/markets），成交量口径与主页不一致（同刻 BTC 主页 $267M、浏览器
 * $85B）；统一后两处同函数、同源优先级、同成交量口径（全市场优先，
 * 见 lib/chains/price.ts），同刻数值一致。浏览器页用 lazyEngine 选项
 * （引擎兜底仍走 lazyPerCoin，保住 50 次子请求预算；跳过单独补量，
 * 仅 CoinGecko simple/price 单独给价的币种会无量、前台隐藏该字段）。
 */

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  /** 美元价；无报价时为 null。 */
  price: number | null;
  /** 24h 涨跌幅（%）；无报价时为 null。 */
  change24h: number | null;
  /** 24h 成交额（USD）；无数据时为 null。 */
  volume24h: number | null;
  /**
   * 24h 成交额口径（2026-12-04 A2）：全市场 market（CoinGecko total_volume /
   * CoinPaprika）或单所 exchange（Kraken / Binance）；无成交量时为 null。
   * 前台单所量标“单所”。部署前旧快照无此字段时按 null 处理（无标注）。
   */
  volumeScope: VolumeScope | null;
  /** 市值（USD）；仅 CoinGecko /coins/markets 主路提供，引擎兜底时为 null。 */
  marketCap: number | null;
  /** 流通量（原生币个数）；仅 CoinGecko /coins/markets 主路提供，引擎兜底时为 null。 */
  circulatingSupply: number | null;
  /** 迷你走势线（抽稀后的价格序列）；备源无走势线时为空数组。 */
  sparkline: number[];
}

export type MarketSource = "coingecko" | "coinpaprika" | "kraken" | "binance" | "mixed" | "none";

export interface MarketSnapshot {
  items: MarketCoin[];
  source: MarketSource;
  updatedAt: string;
  /** 后台配置的刷新间隔（秒）；前台 PriceBoard 按此值轮询。 */
  refreshSeconds: number;
  /** 每币种实际命中的源（id → 源标识，与 lib/chains/price.ts 的 sources 同口径）。
   * 浏览器页用它显示逐链报价来源；缺省时调用方以前台 aggregate source 为准。 */
  sources?: Record<string, string>;
  /**
   * 上次好快照的过期复用标记（2026-12-04 行情韧性 stale 回退）：为真时价格
   * 是旧值（updatedAt 为原快照时间），前台可据此提示“行情更新延迟”。
   */
  stale?: boolean;
  /**
   * 本次取数逐源失败明细（2026-12-04 行情韧性观测）：源/HTTP 状态/耗时，
   * 无 URL、无敏感信息；成功取数时缺省。
   */
  failures?: PriceFetchFailure[];
}

/* ------------------------------------------------------------------ */
/* 币种清单后台可配（G3，2026-11-26）：币种清单与刷新间隔不再写死，     */
/* 改读 system_settings 三个键（无迁移，键即行；后台在系统设置页编辑）： */
/*   market_coins_default   默认清单 JSON（[{id,symbol,name}, …]）      */
/*   market_coins_expanded  展开清单 JSON（同上）                       */
/*   market_refresh_seconds 刷新间隔秒数（10–300）                      */
/* 无键/损坏/校验失败时一律回内置默认（DEFAULT_COINS / EXPANDED_COINS /  */
/* 30 秒），前台永不因配置缺失而空白。币种 id 须为 CoinGecko id（如      */
/* bitcoin、the-open-network）；未知 id 只会无报价（显示“暂无报价”），   */
/* 不会编造价格。                                                       */
/* ------------------------------------------------------------------ */

export type MarketCoinDef = { id: string; symbol: string; name: string };

export interface MarketConfig {
  defaultCoins: MarketCoinDef[];
  expandedCoins: MarketCoinDef[];
  /** 刷新间隔（秒，10–300）。 */
  refreshSeconds: number;
}

/** 币种清单上限（防后台误填超大清单拖垮上游请求）。 */
export const MAX_MARKET_COINS = 50;

/** 刷新间隔上下限（秒）。 */
export const MIN_REFRESH_SECONDS = 10;
export const MAX_REFRESH_SECONDS = 300;
export const DEFAULT_REFRESH_SECONDS = 30;

/** 清洗一条币种定义：三字段须为非空字符串，id 小写去空格；非法返回 null。 */
export function parseMarketCoinDef(value: unknown): MarketCoinDef | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || typeof v.symbol !== "string" || typeof v.name !== "string") return null;
  const id = v.id.trim().toLowerCase();
  const symbol = v.symbol.trim().toUpperCase();
  const name = v.name.trim();
  if (id === "" || symbol === "" || name === "") return null;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return null;
  return { id, symbol, name };
}

/**
 * 解析币种清单（JSON 字符串或已解析数组）：逐条清洗、按 id 去重、
 * 超过上限截断；结果为空时返回 fallback（不返回空清单）。
 */
export function parseMarketCoins(value: unknown, fallback: MarketCoinDef[]): MarketCoinDef[] {
  let arr: unknown = value;
  if (typeof value === "string") {
    try {
      arr = JSON.parse(value);
    } catch {
      return [...fallback];
    }
  }
  if (!Array.isArray(arr)) return [...fallback];
  const seen = new Set<string>();
  const out: MarketCoinDef[] = [];
  for (const item of arr) {
    const coin = parseMarketCoinDef(item);
    if (!coin || seen.has(coin.id)) continue;
    seen.add(coin.id);
    out.push(coin);
    if (out.length >= MAX_MARKET_COINS) break;
  }
  return out.length > 0 ? out : [...fallback];
}

/**
 * 解析后台编辑框的币种清单（每行 `id,symbol,name`，如 `bitcoin,BTC,Bitcoin`）：
 * 返回清洗后的清单与非法行号（1 起，行内无 3 段或字段非法时计入），
 * 供后台编辑页逐行报错；空行跳过。清单为空时返回空数组（由调用方决定
 * 是否回默认——保存时空清单视为“恢复默认”，不存空 JSON）。
 */
export function parseMarketCoinLines(text: string): { coins: MarketCoinDef[]; invalidLines: number[] } {
  const coins: MarketCoinDef[] = [];
  const invalidLines: number[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t === "") return;
    const parts = t.split(",").map((p) => p.trim());
    const coin = parts.length === 3 ? parseMarketCoinDef({ id: parts[0], symbol: parts[1], name: parts[2] }) : null;
    if (!coin || seen.has(coin.id)) {
      invalidLines.push(i + 1);
      return;
    }
    seen.add(coin.id);
    coins.push(coin);
  });
  return { coins: coins.slice(0, MAX_MARKET_COINS), invalidLines };
}

/** 解析刷新间隔：数字或数字字符串，夹在 10–300 秒之间；非法回 fallback。 */
export function parseRefreshSeconds(value: unknown, fallback = DEFAULT_REFRESH_SECONDS): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_REFRESH_SECONDS, Math.max(MIN_REFRESH_SECONDS, Math.round(n)));
}

/** 读后台市场配置（system_settings 三键）：无 D1/无键/损坏时回内置默认。 */
export async function getMarketConfig(db: D1Like | null): Promise<MarketConfig> {
  const [defRaw, expRaw, refRaw] = await Promise.all([
    getSetting(db, "market_coins_default"),
    getSetting(db, "market_coins_expanded"),
    getSetting(db, "market_refresh_seconds"),
  ]);
  return {
    defaultCoins: parseMarketCoins(defRaw, DEFAULT_COINS),
    expandedCoins: parseMarketCoins(expRaw, EXPANDED_COINS),
    refreshSeconds: parseRefreshSeconds(refRaw),
  };
}

export const DEFAULT_COINS: { id: string; symbol: string; name: string }[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "tron", symbol: "TRX", name: "TRON" },
  { id: "binancecoin", symbol: "BNB", name: "BNB" },
  { id: "the-open-network", symbol: "TON", name: "Toncoin" },
];

export const EXPANDED_COINS: { id: string; symbol: string; name: string }[] = [
  ...DEFAULT_COINS,
  { id: "tether", symbol: "USDT", name: "Tether" },
  { id: "usd-coin", symbol: "USDC", name: "USD Coin" },
  { id: "ripple", symbol: "XRP", name: "XRP" },
  { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
  { id: "cardano", symbol: "ADA", name: "Cardano" },
  { id: "avalanche-2", symbol: "AVAX", name: "Avalanche" },
  { id: "chainlink", symbol: "LINK", name: "Chainlink" },
  { id: "polkadot", symbol: "DOT", name: "Polkadot" },
  { id: "litecoin", symbol: "LTC", name: "Litecoin" },
  { id: "near", symbol: "NEAR", name: "NEAR Protocol" },
  { id: "uniswap", symbol: "UNI", name: "Uniswap" },
  { id: "aptos", symbol: "APT", name: "Aptos" },
  { id: "sui", symbol: "SUI", name: "Sui" },
  { id: "arbitrum", symbol: "ARB", name: "Arbitrum" },
];

/* ------------------------------------------------------------------ */
/* 统一快照清单（2026-12-05 行情统一修复 A）：首页 Live Prices 与浏览  */
/* 器页读同一份快照、同一缓存键，一次成功取数暖两路。清单 = 21 链原生币 */
/* （CHAIN_METAS.coingeckoId 去重，见 lib/chains/types.ts）+ 展开清单  */
/* 独有的 5 个币。首页默认 6 币、展开 21 币、浏览器页链原生币均为其子集。*/
/* 注意：此处是手写静态表，不在 lib/market.ts 里 import CHAIN_METAS，   */
/* 避免把 chains 适配器图谱拉进行情热路径；新增链时同步更新此处，        */
/* tests/market-unify.test.ts 断言统一清单覆盖全部 CHAIN_METAS 原生币。 */
/* ------------------------------------------------------------------ */

/** 21 链原生币（CHAIN_METAS 顺序去重；symbol/name 与注册表同口径）。 */
export const CHAIN_NATIVE_COINS: MarketCoinDef[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "tron", symbol: "TRX", name: "TRON" },
  { id: "binancecoin", symbol: "BNB", name: "BNB" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "the-open-network", symbol: "TON", name: "Toncoin" },
  { id: "polygon-ecosystem-token", symbol: "POL", name: "Polygon" },
  { id: "avalanche-2", symbol: "AVAX", name: "Avalanche" },
  { id: "cosmos", symbol: "ATOM", name: "Cosmos" },
  { id: "sui", symbol: "SUI", name: "Sui" },
  { id: "aptos", symbol: "APT", name: "Aptos" },
  { id: "near", symbol: "NEAR", name: "NEAR Protocol" },
  { id: "polkadot", symbol: "DOT", name: "Polkadot" },
  { id: "litecoin", symbol: "LTC", name: "Litecoin" },
  { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
  { id: "ripple", symbol: "XRP", name: "XRP" },
  { id: "cardano", symbol: "ADA", name: "Cardano" },
  { id: "stellar", symbol: "XLM", name: "Stellar" },
];

/** 统一快照清单：链原生币 + 展开清单独有的币（去重，链原生币顺序优先）。 */
export const UNIFIED_COINS: MarketCoinDef[] = [
  ...CHAIN_NATIVE_COINS,
  ...EXPANDED_COINS.filter((c) => !CHAIN_NATIVE_COINS.some((n) => n.id === c.id)),
];

const UNIFIED_COIN_IDS = new Set(UNIFIED_COINS.map((c) => c.id));

/** 请求清单是否全部落在统一清单内（是则可走统一快照投影，见 getMarketSnapshot）。 */
export function isUnifiedSubset(coins: MarketCoinDef[]): boolean {
  return coins.length > 0 && coins.every((c) => UNIFIED_COIN_IDS.has(c.id));
}

/**
 * 请求清单是否恰为统一清单（同 23 币，顺序不限；全局 R2 兜底只认它——
 * 其他清单走各自缓存，不进全局键）。
 */
export function isUnifiedCoins(coins: MarketCoinDef[]): boolean {
  if (coins.length !== UNIFIED_COINS.length) return false;
  return coins.every((c) => UNIFIED_COIN_IDS.has(c.id));
}

/**
 * 统一快照是否“够好”到值得写进全局 R2（2026-12-05 全局兜底跟进）：
 * 首页/API 兜底最需要 6 个默认币种。2026-12-05 兜底第二轮（CTO 裁决 2）
 * 门限由 6/6 放宽为 ≥5/6——抖动市况下 6/6 极少达成（上一轮 18 轮仅
 * 4 次 6/6，修复部署后最接近的 r16 5/6 被门限拦住；浏览器页 r13/r15/r18
 * 再验证组装分别为 4/6、5/6、4/6，TON 三轮皆缺价）。退化组装（1/23）
 * 仍不写。另须“不差于存量”（见 writeGlobalSnapshotIfNotWorse）。
 */
const GLOBAL_SNAPSHOT_MIN_DEFAULT_PRICED = 5;

function unifiedSnapshotIsGood(payload: MarketSnapshot): boolean {
  const pricedDefault = DEFAULT_COINS.filter((d) =>
    payload.items.some((c) => c.id === d.id && c.price !== null),
  ).length;
  return pricedDefault >= GLOBAL_SNAPSHOT_MIN_DEFAULT_PRICED;
}

/** 快照有价币数（写 R2 前与存量比较用）。 */
function countPricedCoins(payload: MarketSnapshot): number {
  return payload.items.filter((c) => c.price !== null).length;
}

/**
 * 全局 R2 写（带“不差于存量”比较，2026-12-05 兜底第二轮，CTO 裁决 2）：
 * 写前读存量，新快照有价币数（23 币计）不少于存量才覆盖；存量不存在 /
 * 形状非法 / 读失败时直接写（best-effort，不阻塞本次返回）。存量超 30 分钟
 * 复用窗时不再挡写——它已不会被复用（见 globalSnapshotFallback），再拿
 * 它拦新鲜快照只会让 R2 一直攥着一份死快照。
 * 2026-12-05 快照兜底年龄修复：除币数外再比数据时间——新快照的数据时间
 * （snapshotAtMs，冻结修复后即数据真实时间）早于存量时不覆盖。只比币数
 * 时，陈旧组装（6/6 有价、数据旧）可覆盖较新鲜的存量，致 R2 快照的数据
 * 时间倒退、兜底读回的旧价配着更旧的时间戳；数据时间单调不退，兜底年龄
 * 才诚实。存量超窗时仍不挡写（见上）。
 * 2026-12-05 价格同一性守卫：再比价格向量——存量窗内、有价币数相等、
 * 且有价币价格逐项完全相等时不覆盖。Date 头新鲜/缺失但响应体陈旧时，
 * 数据时间本身即取数时刻（被毒化），年龄比较拦不住“声称新鲜时间”的
 * 毒化组装；价格逐项相同即同一组装，拦住它 R2 时间戳不再被旧价反复刷新。
 * 只比价格：change24h / volume24h 有源依赖口径（volumeScope 分
 * market/exchange、各源涨跌幅算法不同、引擎另有 getVolumes 单独补量），
 * 纳入会让守卫在存量与新组装来自不同源时漏拦；价格是各源同一口径的美元价。
 */
async function writeGlobalSnapshotIfNotWorse(payload: MarketSnapshot): Promise<void> {
  let stored: MarketSnapshot | null = null;
  try {
    stored = await readGlobalMarketSnapshot();
  } catch {
    stored = null;
  }
  if (
    stored &&
    Date.now() - snapshotAtMs(stored) < GLOBAL_SNAPSHOT_MAX_AGE_MS &&
    (countPricedCoins(payload) < countPricedCoins(stored) ||
      snapshotAtMs(payload) < snapshotAtMs(stored) ||
      (countPricedCoins(payload) === countPricedCoins(stored) &&
        pricedCoinPricesAreIdentical(payload, stored)))
  ) {
    return;
  }
  await writeGlobalMarketSnapshot(payload);
}

/**
 * 有价币价格向量是否逐项完全相等（2026-12-05 价格同一性守卫）：
 * 按 id 建表，只比 price（null 不计入）；币种集合不同或任一币价不同即不等。
 * 供 writeGlobalSnapshotIfNotWorse 在币数相等时再拦一刀。
 */
function pricedCoinPricesAreIdentical(a: MarketSnapshot, b: MarketSnapshot): boolean {
  const pricedA = new Map(
    a.items.filter((c) => c.price !== null).map((c) => [c.id, c.price as number]),
  );
  const pricedB = new Map(
    b.items.filter((c) => c.price !== null).map((c) => [c.id, c.price as number]),
  );
  if (pricedA.size !== pricedB.size) return false;
  for (const [id, price] of pricedA) {
    if (pricedB.get(id) !== price) return false;
  }
  return true;
}

interface CacheEntry {
  at: number;
  payload: MarketSnapshot;
}

const cache = new Map<string, CacheEntry>();

/**
 * stale 回退的最长复用年龄（2026-12-04 行情韧性）：上次好快照超过 5 分钟
 * 不再复用，改返回空快照——价格太旧时“暂无报价”比藏旧价诚实；
 * 与 Explorer 修法 A 的 5 分钟年龄上限同口径。
 */
const STALE_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * 全局 R2 兜底快照的复用窗（2026-12-05 兜底第二轮，CTO 裁决 1）：
 * 由 5 分钟放宽到 30 分钟——R2 是长效安全网，与内存回退（5 分钟）不同口径；
 * 上一轮 9 分钟持续坏相位里 5 分钟窗中途即过期、兜底随即失效。仍强制标 stale。
 * R2 读（globalSnapshotFallback）与浏览器页已标 stale 兜底价的保留窗
 * （capStaleExplorerPrices，见 lib/explorer-home-cache.ts）共用此口径，
 * 导出供后者引用、单源不漂移（2026-12-05 兜底第三轮）；内存 stale 回退
 * 仍为 5 分钟；浏览器页未标 stale 条目的 5 分钟上限不动。
 */
export const GLOBAL_SNAPSHOT_MAX_AGE_MS = 30 * 60 * 1000;

/**
 * 好快照的边缘缓存 TTL（2026-12-05 行情统一修复 B）：由刷新间隔
 * （30 秒）放宽到与 5 分钟 stale 窗口同口径的 300 秒。坏相位里首页不再
 * 因 30 秒过期而全空，改为显示上次好价 + stale 标记。
 */
const EDGE_GOOD_SNAPSHOT_TTL_SECONDS = 300;

/**
 * 快照的数据时间（毫秒）：取 payload.updatedAt（D 修后为上游数据真实时间，
 * 否则为组装时间）；解析失败回 Date.now()。内存缓存的 `at` 与年龄护栏
 * 都按此值算，使 TTL 与 5 分钟回退窗口都按数据真实年龄算，而非组装时间。
 */
function snapshotAtMs(payload: MarketSnapshot): number {
  const t = Date.parse(payload.updatedAt);
  return Number.isNaN(t) ? Date.now() : t;
}

/** 快照是否至少一币有价。 */
function snapshotHasPrice(payload: MarketSnapshot): boolean {
  return payload.items.some((c) => c.price !== null);
}

/**
 * 内存里上次好快照的 stale 复用（2026-12-04 行情韧性）：5 分钟内返回它
 * 并标记 stale（保留原 updatedAt 供前台显示旧价年龄）；无好快照或超
 * 5 分钟时返回 null，由调用方继续实时取数或返回空快照。
 */
function staleFallback(cacheKey: string, failures: PriceFetchFailure[]): MarketSnapshot | null {
  const prev = cache.get(cacheKey);
  if (!prev || !snapshotHasPrice(prev.payload)) return null;
  if (Date.now() - prev.at >= STALE_MAX_AGE_MS) return null;
  return {
    ...prev.payload,
    stale: true,
    ...(failures.length > 0 ? { failures } : {}),
  };
}

/**
 * 全局 R2 兜底读（2026-12-05 全局兜底跟进）：上次好快照在 R2 里跨
 * isolate/colo 全局可读；30 分钟内的才复用并强制标 stale（坏相位里出旧价
 * +“行情延迟”，不再全空；2026-12-05 兜底第二轮复用窗由 5 分钟放宽到
 * 30 分钟，见 GLOBAL_SNAPSHOT_MAX_AGE_MS）。请求清单须落在统一清单内
 * （否则投影无意义）；其他清单不读全局键。R2 无命中/超龄/形状非法时返回 null。
 */
async function globalSnapshotFallback(
  coins: MarketCoinDef[],
  failures: PriceFetchFailure[],
): Promise<MarketSnapshot | null> {
  if (!isUnifiedSubset(coins)) return null;
  const global = await readGlobalMarketSnapshot();
  if (!global || !snapshotHasPrice(global)) return null;
  if (Date.now() - snapshotAtMs(global) >= GLOBAL_SNAPSHOT_MAX_AGE_MS) return null;
  const projected = projectMarketSnapshot(global, coins);
  return {
    ...projected,
    stale: true,
    ...(failures.length > 0 ? { failures } : {}),
  };
}

function emptyItems(coins: { id: string; symbol: string; name: string }[]): MarketCoin[] {
  return coins.map((c) => ({
    id: c.id,
    symbol: c.symbol,
    name: c.name,
    price: null,
    change24h: null,
    volume24h: null,
    volumeScope: null,
    marketCap: null,
    circulatingSupply: null,
    sparkline: [],
  }));
}

function downsample(values: number[], target = 24): number[] {
  if (values.length <= target) return values;
  const step = values.length / target;
  const out: number[] = [];
  for (let i = 0; i < target; i++) out.push(values[Math.floor(i * step)]);
  return out;
}

interface GeckoMarket {
  id: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  total_volume: number | null;
  market_cap: number | null;
  circulating_supply: number | null;
  sparkline_in_7d?: { price?: number[] };
}

/**
 * CoinGecko /coins/markets 主路（2026-12-04 行情韧性：超时 8s→4s——出口
 * 劣化时主路几乎恒超时，4 秒拿不到就让给引擎，串行链路最坏 4s + 引擎
 * ~5s < 10s 总竞速；不做与引擎的投机并行，避免烧 Workers 50 次子请求预算）。
 * 失败时返回 failure 明细（HTTP 状态/超时/网络 + 耗时），不抛错；
 * 响应体解析异常仍抛错，由调用方按主路失败处理。
 * 2026-12-05 行情统一修复 D：成功时同时返回数据的真实年龄
 * （dataAgeSeconds，取响应 Date 头与 Age 头的最大值）与数据时间
 * （dataDate，Date 头的 ISO 形式）——Next Data Cache 再验证失败时会
 * 继续供应旧响应，响应体是旧价但组装时间是新的；调用方据此标 stale，
 * 旧价不再冒充现价。
 */
async function fetchCoinGecko(
  coins: { id: string; symbol: string; name: string }[],
): Promise<{
  items: MarketCoin[] | null;
  failure: PriceFetchFailure | null;
  dataAgeSeconds: number | null;
  dataDate: string | null;
}> {
  const ids = coins.map((c) => c.id).join(",");
  const url =
    `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd` +
    `&ids=${encodeURIComponent(ids)}&sparkline=true&price_change_percentage=24h`;
  // E1 跟进（2026-12-03）：无缓存选项的 fetch 在 Next 15+ 默认 no-store，
  // 会把整条路由拖成动态渲染——首页即使加了 generateStaticParams 也仍为 ƒ，
  // 前进导航继续骨架屏。30 秒与本文件已有的市场快照缓存口径一致
  // （/api/market 同款 30 秒缓存），预渲染与运行时均按 30 秒刷新。
  const startedAt = Date.now();
  // 手动 AbortController + setTimeout（不用 AbortSignal.timeout：后者走
  // Node 内部定时器，vitest 假时钟控不住，定向测试无法推进超时路径；
  // 生产行为与 AbortSignal.timeout 相同）。
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      next: { revalidate: 30 },
    });
  } catch (err) {
    const aborted =
      (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) ||
      (err instanceof Error && err.name === "TimeoutError") ||
      controller.signal.aborted;
    return {
      items: null,
      failure: { source: "coingecko", status: null, kind: aborted ? "timeout" : "network", ms: Date.now() - startedAt, at: new Date().toISOString() },
      dataAgeSeconds: null,
      dataDate: null,
    };
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    return {
      items: null,
      failure: { source: "coingecko", status: res.status, kind: "http", ms: Date.now() - startedAt, at: new Date().toISOString() },
      dataAgeSeconds: null,
      dataDate: null,
    };
  }
  // D：读响应 Date / Age 头算数据年龄（见函数头注释）。Date 为源站生成
  // 时间；Age 为缓存层已持有的秒数（Data Cache 供应旧响应时）；取最大者。
  // 无 Date 头时无法判断年龄，返回 null（调用方按组装时间处理，不误标）。
  let dataAgeSeconds: number | null = null;
  let dataDate: string | null = null;
  const dateHeader = res.headers.get("date");
  if (dateHeader) {
    const t = Date.parse(dateHeader);
    if (!Number.isNaN(t)) {
      dataDate = new Date(t).toISOString();
      dataAgeSeconds = Math.max(0, (Date.now() - t) / 1000);
    }
  }
  const ageHeader = res.headers.get("age");
  if (ageHeader !== null) {
    const a = Number(ageHeader);
    if (Number.isFinite(a) && a >= 0) {
      dataAgeSeconds = Math.max(dataAgeSeconds ?? 0, a);
    }
  }
  const data = (await res.json()) as GeckoMarket[];
  const byId = new Map(data.map((d) => [d.id, d]));
  return {
    items: coins.map((c) => {
      const d = byId.get(c.id);
      return {
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        price: typeof d?.current_price === "number" ? d.current_price : null,
        change24h:
          typeof d?.price_change_percentage_24h === "number"
            ? d.price_change_percentage_24h
            : null,
        volume24h: typeof d?.total_volume === "number" ? d.total_volume : null,
        // total_volume 为全市场口径（2026-12-04 A2）。
        volumeScope: typeof d?.total_volume === "number" ? "market" : null,
        // 市值/流通量：/coins/markets 原生返回，零新增调用；备源无此字段时保持 null。
        marketCap: typeof d?.market_cap === "number" ? d.market_cap : null,
        circulatingSupply:
          typeof d?.circulating_supply === "number" ? d.circulating_supply : null,
        sparkline: d?.sparkline_in_7d?.price
          ? downsample(d.sparkline_in_7d.price.filter((v) => typeof v === "number"))
          : [],
      };
    }),
    failure: null,
    dataAgeSeconds,
    dataDate,
  };
}

/** getMarketSnapshotForCoins 的选项（见下）。 */
export interface MarketSnapshotOptions {
  /** 刷新间隔（秒），进缓存 TTL 与返回的 refreshSeconds；默认 30。 */
  refreshSeconds?: number;
  /**
   * 惰性引擎（浏览器页专用）：引擎兜底时用 getPrices lazyPerCoin
   * （批量源先行、逐币源只补缺价币种），把上游子请求压到 3–4 次，
   * 保住浏览器页 50 次子请求预算；同时跳过单独补量（lazy 引擎已从
   * 问到的源带回成交量，逐币补量会再烧子请求——仅 CoinGecko simple/price
   * 单独给价的币种会无量，前台按既有规则隐藏该字段）。
   */
  lazyEngine?: boolean;
}

/**
 * 取任意币种清单的行情快照——内部实现：走上游取数（全站唯一行情数据源，
 * 2026-12-02 行情统一：主页与浏览器页共用同一份逻辑）。
 * 配置由调用方传入（主页用 getMarketConfig 的后台配置；浏览器页传链原生币
 * 清单 + 默认 30 秒）。服务端缓存键含币种指纹（配置改动后旧缓存不再命中，
 * 不会用旧清单 serving 新请求），TTL 取刷新间隔。
 * 首页首屏直出与客户端首刷命中同一缓存，首屏不再为等行情多一次上游往返。
 * 对外只经下方 getMarketSnapshotForCoins（带 10 秒总超时竞速）调用。
 */
async function getMarketSnapshotLiveForCoins(
  coins: MarketCoinDef[],
  opts?: MarketSnapshotOptions,
): Promise<MarketSnapshot> {
  const refreshSeconds = opts?.refreshSeconds ?? DEFAULT_REFRESH_SECONDS;
  // 币种指纹进缓存键：后台改清单后立即走新缓存，旧条目自然过期。
  const cacheKey = `coins:${coins.map((c) => c.id).join(",")}`;
  const ttlMs = refreshSeconds * 1000;
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && now - cached.at < ttlMs) {
    return cached.payload;
  }
  // 跨 isolate 边缘缓存（2026-12-02 后端审计 P1）：冷 isolate 不再直连
  // CoinGecko（10 秒竞速），命中即返回；同时回填内存缓存供本 isolate 用。
  // 键含刷新间隔：同一币种清单、不同刷新间隔的配置不共用条目。
  const edgeKey = `market:${cacheKey}:${refreshSeconds}`;
  const edgeHit = await edgeCacheGet<MarketSnapshot>(edgeKey);
  if (edgeHit && Array.isArray(edgeHit.items) && edgeHit.items.length === coins.length) {
    if (snapshotHasPrice(edgeHit)) {
      // B：边缘命中时按数据真实年龄判断——超刷新间隔即标 stale（updatedAt
      // 保持原快照时间，前台据此显示“行情延迟 · 数据截至 HH:MM”），坏相位
      // 显示上次好价而非全空；内存回填按数据时间记 at（见 snapshotAtMs）。
      const edgeAgeMs = Date.now() - snapshotAtMs(edgeHit);
      const hit = edgeAgeMs > ttlMs ? { ...edgeHit, stale: true } : edgeHit;
      cache.set(cacheKey, { at: snapshotAtMs(edgeHit), payload: hit });
      return hit;
    }
    // 边缘命中空快照（坏窗口写下的旧条目，2026-12-04 行情韧性）：不直接
    // 返回、不回填内存；内存有上次好快照时返回它并标记 stale，无则继续
    // 走实时取数（本次取数成功后会覆盖该空条目）。
    const staleHit = staleFallback(cacheKey, []);
    if (staleHit) return staleHit;
  }

  // 首选 CoinGecko（带 sparkline 与 total_volume）；整体无价时走统一报价引擎
  // getPrices（CoinPaprika → Kraken → Binance），缺价币种再由引擎逐个补位。
  // 旧逻辑缺陷（2026-11-25 质量审计修）：CoinGecko 返回“全部无价”的数组时，
  // 旧代码因 items 非空而跳过整批备源，导致全站价格长期为 null。
  const used = new Set<MarketSource>();
  // 每币种实际命中的源（与 getPrices 的 sources 同口径，供浏览器页逐链显示）。
  const coinSources: Record<string, string> = {};
  // CoinGecko 响应的数据年龄/时间（2026-12-05 行情统一修复 D）：主路成功时
  // 由 fetchCoinGecko 的 Date / Age 头算出，组装快照时据此标 stale。
  let geckoDataAgeSeconds: number | null = null;
  let geckoDataDate: string | null = null;
  // 引擎出价的取数时间（2026-12-05 浏览器页价格缺失修复 ②）：getPrices 返回
  // 的 PriceResult.fetchedAt（缓存命中时即原取数时间）；多次调用取最早者——
  // 快照只与其最旧的价格一样新鲜。组装 updatedAt 时引擎路径取它而非 new Date()。
  let engineFetchedAt: string | null = null;
  // 引擎出价的数据真实时间（2026-12-05 首页冻结修复，修复 D 口径扩展到
  // 引擎四源）：getPrices 返回的 PriceResult.dataDate（各源响应的最旧
  // Date/Age 头时间）。取数动作新鲜但响应本身是旧的时，本字段比
  // engineFetchedAt 更旧；组装时据此标 stale、updatedAt 取本字段。
  // 只在引擎确实补了价时记录（见 fillFromEngine 的计数守卫），未出价的
  // 调用其数据时间与快照无关。
  let engineDataDate: string | null = null;
  let engineContributed = false;
  // 本次取数逐源失败明细（2026-12-04 行情韧性观测）：主路失败 + 引擎
  // failures，按源去重（先记先得），挂到快照上供诊断。
  const failures: PriceFetchFailure[] = [];
  const recordFailures = (list: PriceFetchFailure[] | undefined): void => {
    if (!list) return;
    for (const f of list) {
      if (!failures.some((x) => x.source === f.source)) failures.push(f);
    }
  };
  let items: MarketCoin[] = emptyItems(coins);
  const hasPrice = () => items.some((c) => c.price !== null);
  // CoinGecko 主路是否已确认不可用（抛错/非 2xx）：是则引擎跳过 CoinGecko
  // simple/price，避免在已知不可用的源上再等一次最长 8 秒。
  let geckoFailed = false;
  const fillFromEngine = async (targets: { id: string; symbol: string; name: string }[]): Promise<void> => {
    if (targets.length === 0) return;
    try {
      const res = await getPrices(
        targets.map((c) => c.id),
        { skipCoinGecko: geckoFailed, lazyPerCoin: opts?.lazyEngine },
      );
      recordFailures(res.failures);
      // 引擎取数时间记最早者（见上方 engineFetchedAt 注释）。
      if (typeof res.fetchedAt === "string" && res.fetchedAt) {
        if (!engineFetchedAt || res.fetchedAt < engineFetchedAt) engineFetchedAt = res.fetchedAt;
      }
      const before = items.filter((c) => c.price !== null).length;
      items = items.map((c) => {
        const q = res.prices[c.id];
        // 引擎报价同时带回成交量与口径（见 lib/chains/price.ts），一并填入。
        // volumeScopes 用 ?. 守卫：部署前旧边缘缓存的快照无此字段。
        if (c.price === null && q) {
          coinSources[c.id] = res.sources[c.id] ?? res.source;
          return { ...c, price: q.usd, change24h: q.change24h, volume24h: q.volume24h, volumeScope: res.volumeScopes?.[c.id] ?? null };
        }
        return c;
      });
      if (items.filter((c) => c.price !== null).length > before) {
        const src = res.source as MarketSource;
        if (src !== "none") used.add(src);
        // 引擎确实补了价：记下本次数据时间（取最旧者）与出价事实。
        engineContributed = true;
        if (typeof res.dataDate === "string" && res.dataDate) {
          if (!engineDataDate || res.dataDate < engineDataDate) engineDataDate = res.dataDate;
        }
      }
    } catch {
      // 引擎失败：缺价币种保持 null，前台显示“暂无报价”。
    }
  };
  // 仅补成交量：有价无量的币种向引擎要成交量，只取 volume24h，
  // 绝不覆盖 CoinGecko 已给的价格/涨跌幅。走 getVolumes（逐源穷举取量），
  // 不走 getPrices——后者按价格先到先得，首个给价的源量为 null 时会挡住后面的源。
  const fillVolumeOnly = async (targets: { id: string; symbol: string; name: string }[]): Promise<void> => {
    if (targets.length === 0) return;
    try {
      const volumes = await getVolumes(targets.map((c) => c.id));
      items = items.map((c) => {
        const v = volumes[c.id];
        return c.volume24h === null && v && typeof v.volume === "number"
          ? { ...c, volume24h: v.volume, volumeScope: v.scope }
          : c;
      });
    } catch {
      // 成交量补不到：保持 null，前台隐藏该字段。
    }
  };

  try {
    const gecko = await fetchCoinGecko(coins);
    if (gecko.failure) failures.push(gecko.failure);
    if (gecko.items) {
      if (typeof gecko.dataAgeSeconds === "number") geckoDataAgeSeconds = gecko.dataAgeSeconds;
      if (gecko.dataDate) geckoDataDate = gecko.dataDate;
      const before = items.filter((c) => c.price !== null).length;
      items = gecko.items;
      if (items.filter((c) => c.price !== null).length > before) {
        used.add("coingecko");
        for (const c of items) {
          if (c.price !== null) coinSources[c.id] = "coingecko";
        }
      }
    } else {
      geckoFailed = true;
    }
  } catch {
    // 主源失败，走引擎兜底（响应体解析异常等未进 failure 明细的情形）。
    geckoFailed = true;
  }
  if (!hasPrice()) await fillFromEngine(coins);
  if (hasPrice() && items.some((c) => c.price === null)) {
    await fillFromEngine(items.filter((c) => c.price === null));
  }
  // lazy 模式跳过单独补量（见 MarketSnapshotOptions.lazyEngine）。
  if (!opts?.lazyEngine && items.some((c) => c.price !== null && c.volume24h === null)) {
    await fillVolumeOnly(items.filter((c) => c.price !== null && c.volume24h === null));
  }
  const source: MarketSource =
    used.size === 0 ? "none" : used.size === 1 ? [...used][0] : "mixed";
  // 逐币补旧价（2026-12-05 兜底第二轮，CTO 裁决 5）：实时组装有价但部分币
  // 缺价时（1/6、5/6 等部分相位），从 R2 快照（窗内 30 分钟）补缺价币，
  // 不只全空才触发——部分相位也不再大面积空价。全空（source none）不走
  // 这里，全空路径已有 staleFallback → 全局兜底。补过的快照标 stale 且
  // updatedAt 取 R2 快照时间（快照只与其最旧的价格一样新鲜）；补过的
  // 快照不写回 R2（见下方 !backfilled 守卫，R2 只存纯新鲜组装）；R2 读
  // 失败/超龄/缺币时静默跳过，缺价币保持 null。按 id 查表补，请求清单
  // 不在统一清单内的币 R2 里没有，自然补不到，无须另加清单判定。
  let backfilledFrom: MarketSnapshot | null = null;
  if (source !== "none" && items.some((c) => c.price === null)) {
    try {
      const global = await readGlobalMarketSnapshot();
      if (global && snapshotHasPrice(global) && Date.now() - snapshotAtMs(global) < GLOBAL_SNAPSHOT_MAX_AGE_MS) {
        const byId = new Map(global.items.map((c) => [c.id, c]));
        let filled = false;
        items = items.map((c) => {
          if (c.price !== null) return c;
          const old = byId.get(c.id);
          if (!old || old.price === null) return c;
          coinSources[c.id] = global.sources?.[c.id] ?? global.source;
          filled = true;
          return old;
        });
        if (filled) backfilledFrom = global;
      }
    } catch {
      // R2 读失败：best-effort，缺价币保持 null，不阻塞本次返回。
    }
  }
  // D：CoinGecko 响应数据年龄超刷新间隔时，快照标 stale 且 updatedAt 取
  // 数据真实时间（Date 头）——旧响应不再拿新鲜组装时间冒充现价。
  // 2026-12-05 首页冻结修复：修复 D 口径扩展到引擎四源——引擎取数时间
  // （fetchedAt）只是取数时刻，响应本身可能是旧的（Worker 出口复用旧
  // 响应）；引擎数据年龄超刷新间隔时同样标 stale、updatedAt 取数据真实
  // 时间（getPrices 的 dataDate）。
  const engineDataAgeSeconds =
    engineDataDate !== null ? Math.max(0, (Date.now() - Date.parse(engineDataDate)) / 1000) : null;
  const dataStale =
    (used.has("coingecko") &&
      geckoDataAgeSeconds !== null &&
      geckoDataAgeSeconds > refreshSeconds) ||
    (engineContributed && engineDataAgeSeconds !== null && engineDataAgeSeconds > refreshSeconds);
  // 快照数据时间 = 各出价路径数据时间的最旧者（快照只与其最旧的价格一样
  // 新鲜）：CoinGecko 主路取 Date 头（修复 D），引擎取 getPrices 的
  // dataDate（修复 D 扩展）；两者都没有时取引擎取数时间（修复 ②），
  // 再没有时取组装时刻。
  const snapshotDataDates: string[] = [];
  if (used.has("coingecko") && geckoDataDate) snapshotDataDates.push(geckoDataDate);
  if (engineContributed && engineDataDate) snapshotDataDates.push(engineDataDate);
  const snapshotDataDate = snapshotDataDates.length > 0 ? snapshotDataDates.sort()[0] : null;
  const payload: MarketSnapshot = {
    items,
    source,
    // 2026-12-05 修复 ② + 首页冻结修复：引擎出价路径的 updatedAt 取数据
    // 真实时间（缓存命中时即原取数/原数据时间），不再恒取组装时刻——冻结
    // 报价不再配新鲜时间戳。口径顺序不变：R2 补价取 R2 时间、CoinGecko 取
    // Date 头、引擎取 dataDate（无则取 fetchedAt）；引擎未出价时仍取组装时刻。
    updatedAt: backfilledFrom
      ? backfilledFrom.updatedAt
      : snapshotDataDate ?? engineFetchedAt ?? new Date().toISOString(),
    refreshSeconds,
    sources: coinSources,
    ...(dataStale || backfilledFrom ? { stale: true } : {}),
    ...(failures.length > 0 ? { failures } : {}),
  };
  // 空快照不缓存（2026-12-04 行情韧性）：source "none" 的空结果只返回不落盘，
  // 与 price.ts 已有守卫同口径，避免坏窗口污染后续 30 秒。
  if (source !== "none") {
    cache.set(cacheKey, { at: snapshotAtMs(payload), payload });
    // 写边缘缓存（await：保证本次把快照落盘，冷 isolate 下次命中；写失败静默）。
    // B：好快照边缘 TTL 300 秒（与 5 分钟 stale 窗口同口径），不再是 30 秒。
    await edgeCachePut(edgeKey, payload, EDGE_GOOD_SNAPSHOT_TTL_SECONDS);
    // 全局兜底写（2026-12-05）：统一快照的好结果同时写 R2（全局、跨
    // isolate/colo），坏相位里首页/API 无内存与边缘命中时读它出旧价 + stale。
    // 只写统一清单（两路共用的同一份快照）；其他清单走各自缓存，不进全局键。
    // 门限 ≥5/6 默认币有价（兜底第二轮放宽，见 unifiedSnapshotIsGood）且
    // 不差于存量（见 writeGlobalSnapshotIfNotWorse）；补过的混合快照不写
    // （!backfilled：R2 只存纯新鲜组装）。不在边缘/内存命中路径写，避免每请求一写。
    if (isUnifiedCoins(coins) && unifiedSnapshotIsGood(payload) && !backfilledFrom) {
      await writeGlobalSnapshotIfNotWorse(payload);
    }
    return payload;
  }
  // 全空时返回上次好快照并标记 stale（5 分钟内）；无好快照或超 5 分钟时
  // 再读全局 R2 兜底（5 分钟内、强制标 stale）；都没有才返回本次空快照
  // （不缓存），前台显示“暂无报价”。
  return staleFallback(cacheKey, failures) ?? (await globalSnapshotFallback(coins, failures)) ?? payload;
}

/** 行情快照总超时（P0-4）：上游全链路 10 秒内无结果即返回，避免首屏/接口无限等待。 */
const MARKET_SNAPSHOT_TIMEOUT_MS = 10_000;

/**
 * 取任意币种清单的行情快照（对外入口）：10 秒总超时竞速——超时时返回
 * 内存里上次好快照并标记 stale（5 分钟内，2026-12-04 行情韧性），无
 * 好快照或超 5 分钟时返回空快照（币种齐全、价格全 null，前台显示
 * “暂无报价” + 重试），绝不抛错、绝不编造价格。
 * 超时后后台取数仍在继续，成功后写入缓存供下次请求命中。
 * 全站唯一行情数据源（2026-12-02 行情统一）：主页与浏览器页共用。
 */
export async function getMarketSnapshotForCoins(
  coins: MarketCoinDef[],
  opts?: MarketSnapshotOptions,
): Promise<MarketSnapshot> {
  const refreshSeconds = opts?.refreshSeconds ?? DEFAULT_REFRESH_SECONDS;
  const live = getMarketSnapshotLiveForCoins(coins, opts).catch(() => null);
  const raced = await Promise.race([
    live,
    new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), MARKET_SNAPSHOT_TIMEOUT_MS),
    ),
  ]);
  if (raced) return raced;
  // 超时：10 秒内无结果——返回内存里上次好快照并标记 stale（5 分钟内，
  // 2026-12-04 行情韧性）；无好快照或超 5 分钟时再读全局 R2 兜底（5 分钟
  // 内、强制标 stale）；都没有才返回空快照，前台显示“暂无报价” + 重试，
  // 绝不抛错、绝不编造价格。
  const cacheKey = `coins:${coins.map((c) => c.id).join(",")}`;
  const cached = cache.get(cacheKey);
  if (cached && snapshotHasPrice(cached.payload) && Date.now() - cached.at < STALE_MAX_AGE_MS) {
    return { ...cached.payload, stale: true };
  }
  const global = await globalSnapshotFallback(coins, []);
  if (global) return global;
  return {
    items: emptyItems(coins),
    source: "none",
    updatedAt: new Date().toISOString(),
    refreshSeconds,
  };
}

/**
 * 从统一快照投影出请求清单的子快照（2026-12-05 行情统一修复 A）：
 * 按请求顺序取币，未在统一快照内的币种补空条目；source 按投影后有价币种
 * 的实际来源重算（统一快照的 source 是 23 币整体的来源，子集可能不同，
 * 如统一为 mixed 而子集 6 币全出自 CoinGecko）；updatedAt / stale /
 * failures 随统一快照透传（旧价年龄与延迟标记与统一快照一致）；不另写
 * 缓存（统一快照本身已缓存，投影每次现算）。
 */
export function projectMarketSnapshot(
  unified: MarketSnapshot,
  coins: MarketCoinDef[],
): MarketSnapshot {
  const byId = new Map(unified.items.map((c) => [c.id, c]));
  const items = coins.map((c) => byId.get(c.id) ?? emptyItems([c])[0]);
  const pricedSources = new Set<string>();
  const sources: Record<string, string> = {};
  for (const c of items) {
    if (c.price === null) continue;
    const src = unified.sources?.[c.id] ?? unified.source;
    if (src !== "none") {
      pricedSources.add(src);
      sources[c.id] = src;
    }
  }
  const source: MarketSource =
    pricedSources.size === 0 ? "none" : pricedSources.size === 1 ? [...pricedSources][0] as MarketSource : "mixed";
  return {
    items,
    source,
    updatedAt: unified.updatedAt,
    refreshSeconds: unified.refreshSeconds,
    ...(Object.keys(sources).length > 0 ? { sources } : {}),
    ...(unified.stale ? { stale: true } : {}),
    ...(unified.failures?.length ? { failures: unified.failures } : {}),
  };
}

/**
 * 统一行情快照（2026-12-05 行情统一修复 A）：23 币统一清单一次取数，
 * 首页与浏览器页共用同一份快照、同一缓存键。引擎模式由调用方定：
 * 浏览器页传 lazyEngine（子请求预算 50 次，引擎兜底须走 lazyPerCoin）；
 * 首页不传（非 lazy，保留有价无量时的单独补量行为，见 market.test.ts）。
 * 两路共用同一缓存键（键里不含引擎模式），先取的一方定本次快照的引擎
 * 口径；价格本身同源同值，差异只在引擎兜底币种的成交量是否单独补量
 * （CoinGecko 主路有量时无差异），前台按既有规则隐藏无量字段。
 */
export async function getUnifiedMarketSnapshot(
  opts?: MarketSnapshotOptions,
): Promise<MarketSnapshot> {
  return getMarketSnapshotForCoins(UNIFIED_COINS, opts);
}

/**
 * 取行情快照（默认清单，expanded 时展开清单；对外入口）：与
 * getMarketSnapshotForCoins 同口径（10 秒总超时竞速、缓存、空快照），
 * 配置由调用方从后台读出后传入（getMarketConfig）；未传时用内置默认，
 * 兼容旧调用与测试。/api/market 与首页首屏直出共用。
 * 2026-12-05 行情统一修复 A：请求清单落在统一清单内时走统一快照投影
 * （与浏览器页同一份快照、同一缓存键）；后台自定义清单含统一清单外
 * 币种时走旧的按清单取数路径。
 */
export async function getMarketSnapshot(
  expanded = false,
  config?: MarketConfig,
): Promise<MarketSnapshot> {
  const cfg: MarketConfig = config ?? {
    defaultCoins: DEFAULT_COINS,
    expandedCoins: EXPANDED_COINS,
    refreshSeconds: DEFAULT_REFRESH_SECONDS,
  };
  const requested = expanded ? cfg.expandedCoins : cfg.defaultCoins;
  if (isUnifiedSubset(requested)) {
    const unified = await getUnifiedMarketSnapshot({ refreshSeconds: cfg.refreshSeconds });
    return projectMarketSnapshot(unified, requested);
  }
  return getMarketSnapshotForCoins(requested, {
    refreshSeconds: cfg.refreshSeconds,
  });
}
