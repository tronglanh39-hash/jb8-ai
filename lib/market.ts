import { getPrices, getVolumes } from "@/lib/chains/price";
import type { D1Like } from "@/lib/d1";
import { getSetting } from "@/lib/site-config";

/**
 * 行情快照（B 组 2026-11-25 自 app/api/market/route.ts 抽出，与路由共用同一份逻辑，
 * 供首页 Server Component 首屏直出真实行情，见 app/[locale]/(home)/page.tsx）。
 *
 * 数据源：CoinGecko /coins/markets（含 sparkline 与 total_volume）首选；整体无价时
 * 走统一报价引擎 getPrices（CoinPaprika → Kraken → CoinLore → Binance，
 * 见 lib/chains/price.ts）；均无 Key。
 * 2026-11-25 线上实测：CoinGecko、Binance、CoinPaprika 在 Workers 出口均不可用
 * （/api/market 与 /api/blockchain/price 均返回 source:"none"），故引擎又加
 * Kraken 与 CoinLore 两道兜底。
 * TON 的 CoinGecko id 须为 the-open-network（旧代码误写 toncoin，CoinGecko 查不到，
 * 这就是 TON 长期无报价的原因之一），CoinPaprika 的 TON 条目错标为 GRAM 故不映射，
 * TON 只走 CoinGecko、Kraken（TONUSD）或 Binance（TONUSDT）。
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
 * CoinPaprika volume_24h、Kraken v[1]×p[1]、CoinLore volume24、Binance quoteVolume。
 * 价格已取到但成交量仍为 null 的币种，再用引擎单独补一次成交量（只取 volume24h，
 * 不覆盖已有价格/涨跌幅）；仍无任何源能提供时保持 null，前台隐藏该字段。
 * 第二批补（2026-11-25）：补量改走 getVolumes 而非 getPrices——getPrices 按价格
 * 先到先得，首个给价的源即使量为 null 也会挡住后面的源；getVolumes 对每个源
 * 只取量、逐源穷举，先有量者胜。
 * 口径提醒：Kraken/Binance 的量为单所成交额，不等同 CoinGecko 全市场 total_volume。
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
  /** 迷你走势线（抽稀后的价格序列）；备源无走势线时为空数组。 */
  sparkline: number[];
}

export type MarketSource = "coingecko" | "coinpaprika" | "kraken" | "coinlore" | "binance" | "mixed" | "none";

export interface MarketSnapshot {
  items: MarketCoin[];
  source: MarketSource;
  updatedAt: string;
  /** 后台配置的刷新间隔（秒）；前台 PriceBoard 按此值轮询。 */
  refreshSeconds: number;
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

interface CacheEntry {
  at: number;
  payload: MarketSnapshot;
}

const cache = new Map<string, CacheEntry>();

function emptyItems(coins: { id: string; symbol: string; name: string }[]): MarketCoin[] {
  return coins.map((c) => ({
    id: c.id,
    symbol: c.symbol,
    name: c.name,
    price: null,
    change24h: null,
    volume24h: null,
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
  sparkline_in_7d?: { price?: number[] };
}

async function fetchCoinGecko(
  coins: { id: string; symbol: string; name: string }[],
): Promise<MarketCoin[] | null> {
  const ids = coins.map((c) => c.id).join(",");
  const url =
    `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd` +
    `&ids=${encodeURIComponent(ids)}&sparkline=true&price_change_percentage=24h`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as GeckoMarket[];
  const byId = new Map(data.map((d) => [d.id, d]));
  return coins.map((c) => {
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
      sparkline: d?.sparkline_in_7d?.price
        ? downsample(d.sparkline_in_7d.price.filter((v) => typeof v === "number"))
        : [],
    };
  });
}

/**
 * 取行情快照（默认清单，expanded 时展开清单）——内部实现：走上游取数。
 * 配置由调用方从后台读出后传入（getMarketConfig）；未传时用内置默认，
 * 兼容旧调用与测试。服务端缓存键含币种指纹（配置改动后旧缓存不再命中，
 * 不会用旧清单 serving 新请求），TTL 取后台刷新间隔。
 * 首页首屏直出与客户端首刷命中同一缓存，首屏不再为等行情多一次上游往返。
 * 对外只经下方 getMarketSnapshot（带 10 秒总超时竞速）调用。
 */
async function getMarketSnapshotLive(
  expanded = false,
  config?: MarketConfig,
): Promise<MarketSnapshot> {
  const cfg: MarketConfig = config ?? {
    defaultCoins: DEFAULT_COINS,
    expandedCoins: EXPANDED_COINS,
    refreshSeconds: DEFAULT_REFRESH_SECONDS,
  };
  const coins = expanded ? cfg.expandedCoins : cfg.defaultCoins;
  // 币种指纹进缓存键：后台改清单后立即走新缓存，旧条目自然过期。
  const cacheKey = `${expanded ? "all" : "default"}:${coins.map((c) => c.id).join(",")}`;
  const ttlMs = cfg.refreshSeconds * 1000;
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && now - cached.at < ttlMs) {
    return cached.payload;
  }

  // 首选 CoinGecko（带 sparkline 与 total_volume）；整体无价时走统一报价引擎
  // getPrices（CoinPaprika → Kraken → CoinLore → Binance），缺价币种再由引擎逐个补位。
  // 旧逻辑缺陷（2026-11-25 质量审计修）：CoinGecko 返回“全部无价”的数组时，
  // 旧代码因 items 非空而跳过整批备源，导致全站价格长期为 null。
  const used = new Set<MarketSource>();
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
        { skipCoinGecko: geckoFailed },
      );
      const before = items.filter((c) => c.price !== null).length;
      items = items.map((c) => {
        const q = res.prices[c.id];
        // 引擎报价同时带回成交量（见 lib/chains/price.ts），一并填入。
        return c.price === null && q
          ? { ...c, price: q.usd, change24h: q.change24h, volume24h: q.volume24h }
          : c;
      });
      if (items.filter((c) => c.price !== null).length > before) {
        const src = res.source as MarketSource;
        if (src !== "none") used.add(src);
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
        return c.volume24h === null && typeof v === "number" ? { ...c, volume24h: v } : c;
      });
    } catch {
      // 成交量补不到：保持 null，前台隐藏该字段。
    }
  };

  try {
    const gecko = await fetchCoinGecko(coins);
    if (gecko) {
      const before = items.filter((c) => c.price !== null).length;
      items = gecko;
      if (items.filter((c) => c.price !== null).length > before) used.add("coingecko");
    } else {
      geckoFailed = true;
    }
  } catch {
    // 主源失败，走引擎兜底。
    geckoFailed = true;
  }
  if (!hasPrice()) await fillFromEngine(coins);
  if (hasPrice() && items.some((c) => c.price === null)) {
    await fillFromEngine(items.filter((c) => c.price === null));
  }
  if (items.some((c) => c.price !== null && c.volume24h === null)) {
    await fillVolumeOnly(items.filter((c) => c.price !== null && c.volume24h === null));
  }
  const source: MarketSource =
    used.size === 0 ? "none" : used.size === 1 ? [...used][0] : "mixed";
  const payload: MarketSnapshot = {
    items,
    source,
    updatedAt: new Date().toISOString(),
    refreshSeconds: cfg.refreshSeconds,
  };
  cache.set(cacheKey, { at: Date.now(), payload });
  return payload;
}

/** 行情快照总超时（P0-4）：上游全链路 10 秒内无结果即返回，避免首屏/接口无限等待。 */
const MARKET_SNAPSHOT_TIMEOUT_MS = 10_000;

/**
 * 取行情快照（对外入口）：10 秒总超时竞速——超时时返回当前缓存快照
 * （有则用，币种与价格为上次成功值），无缓存时返回空快照（币种齐全、
 * 价格全 null，前台显示“暂无报价” + 重试），绝不抛错、绝不编造价格。
 * 超时后后台取数仍在继续，成功后写入缓存供下次请求命中。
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
  const coins = expanded ? cfg.expandedCoins : cfg.defaultCoins;
  const live = getMarketSnapshotLive(expanded, config).catch(() => null);
  const raced = await Promise.race([
    live,
    new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), MARKET_SNAPSHOT_TIMEOUT_MS),
    ),
  ]);
  if (raced) return raced;
  const cacheKey = `${expanded ? "all" : "default"}:${coins.map((c) => c.id).join(",")}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached.payload;
  return {
    items: emptyItems(coins),
    source: "none",
    updatedAt: new Date().toISOString(),
    refreshSeconds: cfg.refreshSeconds,
  };
}
