/**
 * 行情报价（V3.8 P0-4；P1 E-6 改为多源取中位数；2026-12-04 踢出 CoinLore
 * 并加离群剔除）：CoinGecko、CoinPaprika、Kraken、Binance 四源并行问价，
 * 每币种取各源报价的中位数（偶数个取中间两值均值）；任一源故障只跳过该源，
 * 价格仍由其余源返回。中位数前先剔离群值：≥3 源应答时，偏离共识中位数
 * >3% 的价格（24h 涨跌幅为 >3 个百分点）不计入，防止冻结源污染中位数。
 * CoinMarketCap 不在默认方案内（付费 key 方案，“先用免费”决定）。
 * 短时内存缓存 60 秒（仅缓存成功结果）；失败不缓存、不阻塞页面。
 *
 * 2026-12-04 行情韧性：① fetchJson 逐源记失败（源/HTTP 状态/耗时，
 *    无 URL、无敏感信息），getPrices 把本次失败挂到 PriceResult.failures；
 *    ② 单源超时 8s→5s，出口劣化时少等恒超时。
 * - CoinGecko 免费接口无需 key：/simple/price?ids=...&vs_currencies=usd&include_24hr_change=true
 * - CoinPaprika（2026-11-25 质量审计新增）：免费、无 key，逐币 /v1/tickers/{id}。
 * - Kraken（2026-11-25 质量审计新增）：免费、无 key，批量
 *   /0/public/Ticker?pair=XBTUSD,ETHUSD,...（2026-12-04 Explorer 预算修复前
 *   为逐币问价；返回键名与请求 pair 不完全相同，见 KRAKEN_RESULT_KEYS）。
 * - Binance 备用：ticker/24hr（先 api.binance.com，失败再试 data-api.binance.vision，
 *   后者不受地域限制；2026-11-25 实测 api.binance.com 在本机出口返回 451）。
 * 2026-11-25 线上实测：CoinGecko、Binance、CoinPaprika 在 Workers 出口均不可用
 * （/api/blockchain/price 与 /api/market 均返回 source:"none"），故又加 Kraken
 * 一道兜底。顺序：CoinGecko → CoinPaprika → Kraken → Binance。
 * 2026-12-04 行情口径修复（A1+A2，骑部署 #11）：Kraken change24h 口径
 * 错误（Ticker 的 o 字段是当日 UTC 午夜开盘价，非 24h 前价，真 24h 涨跌
 * 约 -12.2% 时 Kraken 单源却显示 -1.1%）+ 2 源时中位数退化为均值
 * （把真 24h 与自午夜涨跌平均成谁都没报过的数）。A1：fromKraken 改走
 * Kraken OHLC 小时线（interval=60，取收盘时间最接近 24 小时前的那根
 * 线的收盘价为基准）；注意日线 OHLC 上一根收盘价恒等于当日开盘价 o
 * （2026-12-04 实测 XBTUSD：上一日线收盘 52760.7 = o 52760.7，差 0.000%，
 * 用它算出的涨跌 -1.71% 与旧 bug 逐位相同，故日线 interval=1440 不能用）；
 * 小时线实测：24h 前基准 59236.6 → 涨跌 -12.45%，与 CoinGecko -12.40%
 * 相差 0.05 个百分点。OHLC 取不到或无 2 小时内的线时 change24h 置 null
 * （前台显示“暂无”），绝不拿自午夜涨跌冒充 24h。
 * 2026-12-04 Explorer 预算修复：A1 的“42 次 Kraken + 批量 2 次 = 44 次
 * < 50”只算了价格段，漏了高度 + 区块——浏览器页冷渲染高度（约 25）
 * + 区块（6）+ 报价（44）远超 Workers 50 上限，报价排最后只剩残预算，
 * #11 实测仅 4/18 币有价且缺失集合每次随机。修法：① Kraken Ticker 一次
 * 批量问全部交易对（?pair=… 单次子请求出全部币价）；② OHLC 只取
 * Live Prices 6 币（仅 lazyPerCoin 路径，见 KRAKEN_OHLC_COIN_IDS），其余
 * 币种 Kraken 只补价、change24h 置 null（仍是 A1 既定设计，不拿开盘价
 * 冒充；涨跌幅由 CoinGecko 批量源提供，批量源不可用时为 null）。修后
 * 价格段最坏约 1（Ticker 批量）+ 6（OHLC）+ 批量 2 次 = 9 次，冷渲染
 * 总量回到 50 上限内。非 lazy 路径（主页）预算充足，OHLC 不限流，
 * A1 行为不变。
 * A2：medianOf 对涨跌幅加 2 源分歧保护——两源涨跌幅分歧 >3 个百分点时
 * 不取均值，取真 24h 口径源（CoinGecko / CoinPaprika / Binance）的值，
 * 两源均为真 24h 口径（无法判定谁冻结）时置 null；价格仍取均值
 * （价格口径各源一致）。成交量加口径标注 volumeScopes（全市场 market /
 * 单所 exchange），与 volume24h 同源同优先级取首个可用值。
 * 注意 TON 已映射 CoinPaprika（2026-12-05 浏览器页价格缺失修复 ③）：
 * 旧注释称其 TON 条目错标 GRAM、价格不可靠；2026-12-05 复核证伪——
 * id toncoin-the-open-network 当日三源同分钟价：Kraken TONUSD $0.7260、
 * CoinGecko the-open-network $0.723612、Paprika $0.724203（价差 <0.4%），
 * 总供给 5.24B 与 TON 一致。仅名称/符号栏显示 Gram（prev. Toncoin），
 * 引擎只取数值价，不受影响。TON 现走 CoinGecko、CoinPaprika、Kraken
 * 或 Binance 四源，CoinGecko 403 时仍有 Paprika + Kraken 两源。
 * - 任一币种无报价时该币种返回 null，前端显示“暂无报价”，绝不编造。
 * - 缓存 60 秒（仅缓存成功结果）；失败不缓存、不阻塞页面。
 *
 * 24h 成交量 volume24h（B 组 2026-11-25 根因修复；2026-12-02 行情统一 lane 改口径优先级）：
 * 旧代码的 PriceQuote 只有 usd/change24h，四个备源解析时都丢弃了成交量字段，
 * 导致 CoinGecko（唯一映射 total_volume 的源）在 Workers 出口不可用时，
 * 全站成交量恒为 null，前台只能显示“—”。逐源实测（2026-11-25，本机出口）：
 *  - CoinGecko /simple/price：无成交量字段 → null（/coins/markets 的 total_volume
 *    由 /api/market 的 /coins/markets 主路映射，不走本引擎）；
 *  - CoinPaprika quotes.USD.volume_24h：全市场 USD 成交额，如 BTC ≈ 2.22e10；
 *  - Kraken Ticker：v[1] 为 24h 基础币成交量，p[1] 为 24h VWAP，
 *    USD 成交额 = v[1] × p[1]（仅 Kraken 单所，如 BTC ≈ 3.5e8；p 缺失时退化为 v[1] × 最新价）；
 *  - Binance ticker/24hr quoteVolume：Binance 单所 USDT 成交额（交易对均为 *USDT，
 *    故数值 ≈ USD 成交额，如 BTC ≈ 1.37e9）。
 * 口径统一（2026-12-02）：成交量一律优先全市场口径——CoinPaprika（全市场）
 * 先于 Kraken/Binance（单所）。此前顺序是 Paprika → Kraken → CoinLore → Binance，
 * Kraken 单所量会挡住 CoinLore 全市场量，导致同一时刻主页（CoinGecko total_volume
 * 全市场，BTC ≈ $85B）与浏览器页（Kraken 单所，BTC ≈ $267M）差约 300 倍。
 * 单所量只在无任何全市场源时作最后兜底。
 * 仅补成交量用 getVolumes（B 组 2026-11-25 第二批补）：
 * getPrices 按“先到先得补价格”工作，首个返回价格的源即使量字段为 null，
 * 后面的源也不会再被问成交量；getVolumes 对每个源只取 volume24h，
 * 逐源穷举（CoinPaprika → Kraken → Binance），先有量者胜，
 * CoinGecko simple/price 本无成交量字段故不参与。
 */
import { CHAIN_METAS, type ChainId20 } from "./types";
import { edgeCacheGet, edgeCachePut } from "../edge-cache";

export interface PriceQuote {
  usd: number;
  change24h: number | null;
  /**
   * 24h 成交额（USD）；该源无成交量字段时为 null。
   * 口径见文件头：CoinPaprika 为全市场，Kraken/Binance 为单所。
   */
  volume24h: number | null;
}

/**
 * 24h 成交额口径：全市场（CoinPaprika volume_24h、CoinGecko total_volume）
 * 或单所（Kraken v[1]×p[1]、Binance quoteVolume）。2026-12-04 A2：
 * 前台单所量须标“单所”，否则量随应答子集在 $1.18B（单所）与 $84B
 * （全市场）间翻转却无口径说明。
 */
export type VolumeScope = "market" | "exchange";

/** 成交量口径（按源）：全市场源先于单所源，与 volume24h 取值优先级一致。 */
const VOLUME_SCOPE_BY_SOURCE: Record<string, VolumeScope> = {
  coinpaprika: "market",
  kraken: "exchange",
  binance: "exchange",
};

export interface PriceResult {
  /** coingeckoId → 报价；无报价为 null。 */
  prices: Record<string, PriceQuote | null>;
  /** coingeckoId → 成交量口径（与 volume24h 同源）；无成交量时为 null。 */
  volumeScopes: Record<string, VolumeScope | null>;
  /** 实际命中的报价源：coingecko | coinpaprika | kraken | binance | mixed | none。 */
  source: string;
  /** 每个币种实际命中的源（id → coingecko | coinpaprika | kraken | binance）；无报价的 id 不在其中。 */
  sources: Record<string, string>;
  fetchedAt: string;
  /**
   * 数据真实时间（2026-12-05 首页冻结修复，修复 D 口径扩展到引擎四源）：
   * 各币种中位数出自的源响应里最旧的 Date/Age 头时间。取数动作新鲜但
   * 响应本身是旧的时，本字段比 fetchedAt 更旧；调用方据此标 stale、
   * updatedAt 取本字段而非取数时刻。无 Date/Age 头时缺省（按旧口径处理）。
   * 缓存/边缘命中时随结果原样返回（时间点而非时长，缓存后仍正确）。
   */
  dataDate?: string | null;
  /**
   * 本次取数逐源失败明细（2026-12-04 行情韧性观测）：源/HTTP 状态/耗时，
   * 无 URL、无敏感信息。缓存/边缘命中时无新取数，本字段缺省。
   */
  failures?: PriceFetchFailure[];
  /**
   * 旧价复用标记（2026-12-05 stale 提示接线）：为真时 prices 是旧价复用
   * （fetchedAt 为原快照时间，最旧 30 分钟，R2 全局兜底窗；内存回退为
   * 5 分钟内），前台据此提示“行情延迟”。
   * 新鲜快照与 getPrices 直出时缺省（按 false 处理）。
   */
  stale?: boolean;
}

/** 报价源标识 → 展示用品牌名（前端“报价来源”文案用实际命中源，绝不写死 CoinGecko / Binance）。 */
export const PRICE_SOURCE_NAMES: Record<string, string> = {
  coingecko: "CoinGecko",
  coinpaprika: "CoinPaprika",
  kraken: "Kraken",
  binance: "Binance",
};

/**
 * 报价源标识 → 本地化展示名。mixed 不再硬编码英文，改为取调用方传入的
 * 本地化文案（market.sourceMixed 词典值）；未传时沿用英文兜底。
 */
export function priceSourceLabel(source: string | null | undefined, mixedLabel = "Multiple sources"): string | null {
  if (!source) return null;
  if (source === "mixed") return mixedLabel;
  if (source === "none") return null;
  return PRICE_SOURCE_NAMES[source] ?? source;
}

const CACHE_TTL_MS = 60_000;
interface CacheEntry {
  expiresAt: number;
  result: PriceResult;
}
const cache = new Map<string, CacheEntry>();

/**
 * 逐源失败记录（2026-12-04 行情韧性观测）：只记源标识、HTTP 状态、
 * 失败种类、耗时——不记 URL、不记任何敏感信息。模块内环形日志，
 * 上限 50 条，getPrices 把本次调用新增的切片挂到 PriceResult.failures，
 * 供 lib/market.ts 快照与管理端诊断区分 429 限流 / 超时 / 拒连。
 */
export interface PriceFetchFailure {
  /** 报价源标识：coingecko | coinpaprika | kraken | binance | unknown。 */
  source: string;
  /** HTTP 状态；网络/超时失败时为 null。 */
  status: number | null;
  kind: "http" | "timeout" | "network";
  /** 本次请求耗时（毫秒）。 */
  ms: number;
  at: string;
}

const fetchFailures: PriceFetchFailure[] = [];
const MAX_FETCH_FAILURES = 50;

function sourceOf(url: string): string {
  if (url.includes("api.coingecko.com")) return "coingecko";
  if (url.includes("api.coinpaprika.com")) return "coinpaprika";
  if (url.includes("api.kraken.com")) return "kraken";
  if (url.includes("binance")) return "binance";
  return "unknown";
}

function recordFetchFailure(source: string, status: number | null, kind: PriceFetchFailure["kind"], ms: number): void {
  fetchFailures.push({ source, status, kind, ms, at: new Date().toISOString() });
  if (fetchFailures.length > MAX_FETCH_FAILURES) {
    fetchFailures.splice(0, fetchFailures.length - MAX_FETCH_FAILURES);
  }
}

/** 测试/诊断用：返回失败日志的副本。 */
export function getPriceFetchFailures(): PriceFetchFailure[] {
  return [...fetchFailures];
}

/** 测试用：清空失败日志（每个用例 vi.resetModules 后模块状态已重置，本函数供同一模块内多次调用时隔离）。 */
export function clearPriceFetchFailures(): void {
  fetchFailures.length = 0;
}

/**
 * 响应数据年龄（2026-12-05 首页冻结修复，修复 D 口径扩展到引擎四源）：
 * 读响应 Date / Age 头算数据年龄。Date 为源站生成时间；Age 为缓存层已
 * 持有的秒数（中间缓存供应旧响应时，Date 是原生成时间、Age 累计）。
 * 年龄取两者最大值（RFC 9111 corrected_age 口径）；数据时间取
 * now - 年龄，与年龄恒一致。无 Date 且无 Age 时无法判断年龄，返回
 * null（调用方按取数时间处理，不误标）。
 */
function responseDataAge(res: Response): { dataAgeSeconds: number | null; dataDate: string | null } {
  const now = Date.now();
  let age: number | null = null;
  const dateHeader = res.headers.get("date");
  if (dateHeader) {
    const t = Date.parse(dateHeader);
    if (!Number.isNaN(t)) age = Math.max(0, (now - t) / 1000);
  }
  const ageHeader = res.headers.get("age");
  if (ageHeader !== null) {
    const a = Number(ageHeader);
    if (Number.isFinite(a) && a >= 0) age = Math.max(age ?? 0, a);
  }
  if (age === null) return { dataAgeSeconds: null, dataDate: null };
  return { dataAgeSeconds: age, dataDate: new Date(now - age * 1000).toISOString() };
}

/**
 * 取 JSON 并附带响应数据年龄（见 responseDataAge）。失败语义与 fetchJson
 * 相同（HTTP 非 2xx / 超时 / 网络失败均抛错并记失败日志）。
 */
async function fetchJsonWithAge(
  url: string,
  timeoutMs = 5000,
): Promise<{ json: unknown; dataAgeSeconds: number | null; dataDate: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  const source = sourceOf(url);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      recordFetchFailure(source, res.status, "http", Date.now() - startedAt);
      throw new Error(`HTTP ${res.status}`);
    }
    const { dataAgeSeconds, dataDate } = responseDataAge(res);
    return { json: (await res.json()) as unknown, dataAgeSeconds, dataDate };
  } catch (err) {
    // 超时（AbortSignal 超时触发 AbortError/TimeoutError）与网络失败分开记；
    // 上面 !res.ok 已记过一次的 HTTP 失败不再重复记。
    if (err instanceof Error && err.message.startsWith("HTTP ")) throw err;
    const aborted =
      (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) ||
      controller.signal.aborted;
    recordFetchFailure(source, null, aborted ? "timeout" : "network", Date.now() - startedAt);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url: string, timeoutMs = 5000): Promise<unknown> {
  return (await fetchJsonWithAge(url, timeoutMs)).json;
}

/** 有限数 → 数值，否则 null（成交量/涨跌幅等字段共用）。 */
function finiteNum(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * 单源取数结果（2026-12-05 首页冻结修复）：报价 + 本次响应的数据年龄。
 * dataAgeSeconds 取各次响应年龄的最大值（CoinPaprika 逐币取数时跨币取
 * 最旧者），dataDate 为对应的最旧数据时间；无 Date/Age 头时两者均为 null。
 */
interface SourceQuotes {
  quotes: Record<string, PriceQuote | null>;
  dataAgeSeconds: number | null;
  dataDate: string | null;
}

/** 取两个数据年龄中更旧者（年龄取大、时间取早；任一未知时取已知者）。 */
function olderDataAge(
  a: { dataAgeSeconds: number | null; dataDate: string | null },
  b: { dataAgeSeconds: number | null; dataDate: string | null },
): { dataAgeSeconds: number | null; dataDate: string | null } {
  if (a.dataAgeSeconds === null) return b;
  if (b.dataAgeSeconds === null) return a;
  return b.dataAgeSeconds > a.dataAgeSeconds ? b : a;
}

async function fromCoinGecko(ids: string[]): Promise<SourceQuotes> {
  const url =
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(","))}` +
    `&vs_currencies=usd&include_24hr_change=true`;
  const { json, dataAgeSeconds, dataDate } = await fetchJsonWithAge(url);
  const data = json as Record<string, { usd?: number; usd_24h_change?: number }>;
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) {
    const row = data[id];
    // simple/price 不返回成交量 → volume24h 恒为 null（成交量由 /api/market 的
    // /coins/markets 主路映射 total_volume，或由备源补）。
    out[id] =
      row && typeof row.usd === "number"
        ? { usd: row.usd, change24h: typeof row.usd_24h_change === "number" ? row.usd_24h_change : null, volume24h: null }
        : null;
  }
  return { quotes: out, dataAgeSeconds, dataDate };
}

/** CoinGecko id → CoinPaprika id（2026-11-25 逐个实测通过；TON 故意不映射，见文件头注释）。
 * 2026-11-25 D 组补：tether / usd-coin（稳定币必须有备用报价，否则 TRON
 * 地址一有 USDT/USDC，总估值就因“全部资产须有报价”规则整体落空；
 * 实测 usdt-tether、usdc-usd-coin 均返回真实价）。 */
const PAPRIKA_IDS: Record<string, string> = {
  bitcoin: "btc-bitcoin",
  ethereum: "eth-ethereum",
  tron: "trx-tron",
  binancecoin: "bnb-binance-coin",
  solana: "sol-solana",
  // 2026-12-05 浏览器页价格缺失修复 ③：TON 加 Paprika 第二源（此前只有
  // CoinGecko + Kraken，CoinGecko 403 时 Kraken 单源冻结）。id 已三源
  // 交叉核对确为 Toncoin（见文件头注释），非猜测。
  "the-open-network": "toncoin-the-open-network",
  "polygon-ecosystem-token": "matic-polygon",
  "avalanche-2": "avax-avalanche",
  cosmos: "atom-cosmos",
  sui: "sui-sui",
  aptos: "apt-aptos",
  near: "near-near-protocol",
  polkadot: "dot-polkadot",
  litecoin: "ltc-litecoin",
  dogecoin: "doge-dogecoin",
  ripple: "xrp-xrp",
  cardano: "ada-cardano",
  stellar: "xlm-stellar",
  optimism: "op-optimism",
  arbitrum: "arb-arbitrum",
  tether: "usdt-tether",
  "usd-coin": "usdc-usd-coin",
};

async function fromCoinPaprika(ids: string[]): Promise<SourceQuotes> {
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  const wanted = ids.filter((id) => PAPRIKA_IDS[id]);
  if (wanted.length === 0) return { quotes: out, dataAgeSeconds: null, dataDate: null };
  const settled = await Promise.allSettled(
    wanted.map(async (id) => {
      const { json, dataAgeSeconds, dataDate } = await fetchJsonWithAge(
        `https://api.coinpaprika.com/v1/tickers/${PAPRIKA_IDS[id]}`,
      );
      const data = json as {
        quotes?: { USD?: { price?: number; percent_change_24h?: number; volume_24h?: number } };
      };
      const usd = data?.quotes?.USD;
      return {
        id,
        quote: usd && typeof usd.price === "number" ? { usd: usd.price, change24h: typeof usd.percent_change_24h === "number" ? usd.percent_change_24h : null, volume24h: finiteNum(usd.volume_24h) } : null,
        dataAgeSeconds,
        dataDate,
      };
    }),
  );
  let age: { dataAgeSeconds: number | null; dataDate: string | null } = { dataAgeSeconds: null, dataDate: null };
  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    // 逐币取数跨币取最旧者（同一批经同一出口路径，年龄本应相近；取最旧是
    // 诚实方向：快照只与其最旧的价格一样新鲜）。
    age = olderDataAge(age, s.value);
    if (s.value.quote) out[s.value.id] = s.value.quote;
  }
  return { quotes: out, ...age };
}

/** CoinGecko id → Kraken 交易对（2026-11-25 实测：XBTUSD、TONUSD 等均返回真实价）。
 * 2026-11-25 D 组补：tether → USDTUSD（Kraken 返回键名为 USDTZUSD，
 * 解析时取 result 的第一个值，不依赖键名）、usd-coin → USDCUSD（实测均返回真实价）。 */
const KRAKEN_PAIRS: Record<string, string> = {
  bitcoin: "XBTUSD",
  ethereum: "ETHUSD",
  tron: "TRXUSD",
  binancecoin: "BNBUSD",
  solana: "SOLUSD",
  "the-open-network": "TONUSD",
  "polygon-ecosystem-token": "POLUSD",
  "avalanche-2": "AVAXUSD",
  cosmos: "ATOMUSD",
  sui: "SUIUSD",
  aptos: "APTUSD",
  near: "NEARUSD",
  polkadot: "DOTUSD",
  litecoin: "LTCUSD",
  dogecoin: "DOGEUSD",
  ripple: "XRPUSD",
  cardano: "ADAUSD",
  stellar: "XLMUSD",
  optimism: "OPUSD",
  arbitrum: "ARBUSD",
  tether: "USDTUSD",
  "usd-coin": "USDCUSD",
};

/**
 * Kraken 24h 前基准价（2026-12-04 A1）：取 OHLC 小时线（interval=60）
 * 中收盘时间最接近 24 小时前的那根线的收盘价。Ticker 的 o 字段是当日
 * UTC 午夜开盘价，用它算出的“涨跌幅”根本不是 24h 涨跌（且日线 OHLC
 * 上一根收盘价恒等于 o，见文件头，故日线不能用）。取不到（接口失败、
 * 无蜡烛、最近的线离 24h 前超过 ±2 小时）时返回 null——调用方把
 * change24h 置 null，前台显示“暂无”，绝不拿自午夜涨跌冒充 24h。
 * 本函数永不抛错（失败即 null），供 fromKraken 并行调用。
 */
async function kraken24hAgoPrice(pair: string): Promise<number | null> {
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const json = (await fetchJson(
      `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=60&since=${nowSec - 26 * 3600}`,
    )) as {
      error?: string[];
      result?: Record<string, [number, string, string, string, string, string, string, number][] | number>;
    };
    const key = json?.result ? Object.keys(json.result).find((k) => k !== "last") : undefined;
    const candles = key ? json!.result![key] : undefined;
    if (!Array.isArray(candles) || candles.length === 0) return null;
    const target = nowSec - 24 * 3600;
    let best: { closeTime: number; close: number } | null = null;
    for (const c of candles) {
      const openTime = c[0];
      const close = Number(c[4]);
      if (!Number.isFinite(openTime) || !Number.isFinite(close) || close <= 0) continue;
      const closeTime = openTime + 3600;
      if (!best || Math.abs(closeTime - target) < Math.abs(best.closeTime - target)) {
        best = { closeTime, close };
      }
    }
    if (!best || Math.abs(best.closeTime - target) > 2 * 3600) return null;
    return best.close;
  } catch {
    return null;
  }
}

/**
 * Kraken Ticker 批量响应键名（2026-12-04 实测 22 对全量）：请求 pair 与返回
 * 键名不完全相同——XBT→XXBTZUSD、ETH→XETHZUSD、LTC→XLTCZUSD、
 * DOGE→XDGUSD、XRP→XXRPZUSD、XLM→XXLMZUSD、USDT→USDTZUSD，其余与请求
 * pair 同名。未列出的 pair 查表回退到请求 pair 本身作键。
 */
const KRAKEN_RESULT_KEYS: Record<string, string> = {
  XBTUSD: "XXBTZUSD",
  ETHUSD: "XETHZUSD",
  LTCUSD: "XLTCZUSD",
  DOGEUSD: "XDGUSD",
  XRPUSD: "XXRPZUSD",
  XLMUSD: "XXLMZUSD",
  USDTUSD: "USDTZUSD",
};

/**
 * Kraken OHLC 只取这 6 个币（2026-12-04 Explorer 预算修复）：Live Prices
 * 默认 6 币（lib/market.ts DEFAULT_COINS 的 id 清单；此处不 import
 * market.ts，避免循环依赖）。仅 lazyPerCoin 路径（浏览器页）传 ohlcIds
 * 限流；非 lazy 路径不传，A1 行为不变（全部币种仍取 OHLC）。
 */
export const KRAKEN_OHLC_COIN_IDS: ReadonlySet<string> = new Set([
  "bitcoin",
  "ethereum",
  "solana",
  "tron",
  "binancecoin",
  "the-open-network",
]);

async function fromKraken(
  ids: string[],
  opts?: { skipOhlc?: boolean; ohlcIds?: ReadonlySet<string> },
): Promise<SourceQuotes> {
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  const wanted = ids.filter((id) => KRAKEN_PAIRS[id]);
  if (wanted.length === 0) return { quotes: out, dataAgeSeconds: null, dataDate: null };
  // 2026-12-04 Explorer 预算修复：Ticker 一次批量问全部交易对
  // （?pair=XBTUSD,ETHUSD,... 单次子请求出全部币价），替代逐币 1 次。
  // 旧写法 18 币 = 18 次 Ticker + 18 次 OHLC = 36 次子请求，浏览器页冷
  // 渲染高度（约 25）+ 区块（6）之后只剩残预算，价格随机缺失。
  const pairs = wanted.map((id) => KRAKEN_PAIRS[id]).join(",");
  // 价格出自 Ticker 响应：取其 Date/Age 头年龄（OHLC 只供 change24h，
  // 年龄可忽略，见下）。2026-12-05 首页冻结修复。
  const tickerPromise = fetchJsonWithAge(
    `https://api.kraken.com/0/public/Ticker?pair=${pairs}`,
  ).then((r) => ({
    data: r.json as {
      error?: string[];
      result?: Record<string, { c?: [string, string]; v?: [string, string]; p?: [string, string] }>;
    },
    dataAgeSeconds: r.dataAgeSeconds,
    dataDate: r.dataDate,
  }));
  // OHLC 限流（见 KRAKEN_OHLC_COIN_IDS）：skipOhlc（仅补成交量时）不取；
  // ohlcIds 传入时只取其中币种；不传时全部币种（非 lazy 路径 A1 行为不变）。
  // 与批量 Ticker 并行发起，不串行等它。
  const ohlcWanted = opts?.skipOhlc ? [] : wanted.filter((id) => !opts?.ohlcIds || opts.ohlcIds.has(id));
  const refPromise = Promise.all(
    ohlcWanted.map(async (id) => ({ id, ref: await kraken24hAgoPrice(KRAKEN_PAIRS[id]) })),
  );
  const [tickerSettled, refsSettled] = await Promise.allSettled([tickerPromise, refPromise]);
  const tickerResult = tickerSettled.status === "fulfilled" ? tickerSettled.value?.data?.result ?? null : null;
  const refById = new Map<string, number | null>();
  if (refsSettled.status === "fulfilled") {
    for (const r of refsSettled.value) refById.set(r.id, r.ref);
  }
  for (const id of wanted) {
    const pair = KRAKEN_PAIRS[id];
    // 批量响应按交易对键名取行：先取 Kraken 实际键名（见 KRAKEN_RESULT_KEYS），
    // 查不到时回退到请求 pair 本身（旧单币 mock 与部分交易对即如此）。
    const row = tickerResult
      ? tickerResult[KRAKEN_RESULT_KEYS[pair] ?? pair] ?? tickerResult[pair]
      : undefined;
    const last = row?.c ? Number(row.c[0]) : Number.NaN;
    // 24h 成交额（USD）= 24h 基础币成交量 v[1] × 24h VWAP p[1]；
    // p 缺失时退化为 v[1] × 最新价；v 缺失则无成交量。
    const vol24 = row?.v ? Number(row.v[1]) : Number.NaN;
    const vwap24 = row?.p ? Number(row.p[1]) : Number.NaN;
    const volume24h =
      Number.isFinite(vol24) && Number.isFinite(vwap24) && vwap24 > 0
        ? vol24 * vwap24
        : Number.isFinite(vol24) && Number.isFinite(last) && last > 0
          ? vol24 * last
          : null;
    // 24h 涨跌幅 =（最新价 - 24h 前基准价）/ 24h 前基准价；基准取不到
    // （OHLC 未取或失败）时置 null（绝不用当日开盘价 o 冒充——o 是当日 UTC 午夜开盘价）。
    const ref = refById.get(id) ?? null;
    out[id] =
      Number.isFinite(last)
        ? { usd: last, change24h: ref !== null && ref > 0 ? ((last - ref) / ref) * 100 : null, volume24h }
        : null;
  }
  // Ticker 失败时无价格、年龄未知；成功时取 Ticker 响应的数据年龄。
  return {
    quotes: out,
    dataAgeSeconds: tickerSettled.status === "fulfilled" ? tickerSettled.value.dataAgeSeconds : null,
    dataDate: tickerSettled.status === "fulfilled" ? tickerSettled.value.dataDate : null,
  };
}

/** CoinGecko id → Binance 交易对（稳定币不在 CHAIN_METAS 里，单独映射；2026-11-25 D 组补）。 */
const BINANCE_STABLE_SYMBOLS: Record<string, string> = {
  tether: "USDTUSDT",
  "usd-coin": "USDCUSDT",
};

async function fromBinance(ids: string[]): Promise<SourceQuotes> {
  // coingeckoId → Binance 交易对（先经 CHAIN_METAS 反查，稳定币走上表）。
  const symbols = ids.map((id) => {
    const meta = (Object.values(CHAIN_METAS) as { coingeckoId: string; binanceSymbol: string }[]).find(
      (m) => m.coingeckoId === id,
    );
    return { id, symbol: meta?.binanceSymbol ?? BINANCE_STABLE_SYMBOLS[id] ?? "" };
  });
  const wanted = symbols.filter((s) => s.symbol);
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  if (wanted.length === 0) return { quotes: out, dataAgeSeconds: null, dataDate: null };
  const query = encodeURIComponent(JSON.stringify(wanted.map((w) => w.symbol)));
  const hosts = ["https://api.binance.com", "https://data-api.binance.vision"];
  let rows: { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume?: string }[] | null = null;
  // 取数成功的 host 其响应的数据年龄（2026-12-05 首页冻结修复）。
  let age: { dataAgeSeconds: number | null; dataDate: string | null } = { dataAgeSeconds: null, dataDate: null };
  for (const host of hosts) {
    try {
      const r = await fetchJsonWithAge(`${host}/api/v3/ticker/24hr?symbols=${query}`);
      const json = r.json as { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume?: string }[];
      if (Array.isArray(json)) {
        rows = json;
        age = { dataAgeSeconds: r.dataAgeSeconds, dataDate: r.dataDate };
        break;
      }
    } catch {
      // 换下一个 host。
    }
  }
  if (!rows) return { quotes: out, dataAgeSeconds: null, dataDate: null };
  const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
  for (const w of wanted) {
    const row = bySymbol.get(w.symbol);
    if (!row) continue;
    const usd = Number(row.lastPrice);
    const change = Number(row.priceChangePercent);
    if (Number.isFinite(usd)) {
      // quoteVolume 为该交易对 24h 计价币成交额；交易对均为 *USDT，故 ≈ USD 成交额（Binance 单所口径）。
      out[w.id] = { usd, change24h: Number.isFinite(change) ? change : null, volume24h: finiteNum(row.quoteVolume) };
    }
  }
  return { quotes: out, ...age };
}

/**
 * 取一组 CoinGecko id 的报价。P1 E-6：多源取中位数——对每个币种并行问全部
 * 适用源（CoinGecko、CoinPaprika、Kraken、Binance；TON 不走
 * CoinPaprika 的旧规则由各源函数内部保留），取各源返回价的中位数
 * （偶数个取中间两值均值）；任一源故障只跳过该源，不阻塞其他源。
 * 2026-12-04 离群剔除：≥3 源应答时，先剔除偏离共识中位数 >3% 的价格
 * （24h 涨跌幅为偏离 >3 个百分点），再取剩余值的中位数；剔除后无剩余
 * 时回退到未剔除的中位数；<3 源时无法判定离群值，保持原行为。
 * - change24h 同样取中位数；volume24h 口径各源不同（全市场 vs 单所，
 *   见文件头），不取中位数，改按优先级取首个可用值。
 * - 每币种 sources[id] 记中位数实际出自的源：中位数恰为某源值时记该源，
 *   为两值均值时记 "mixed"；整体 source：仅一源命中记该源，多源记 "mixed"，
 *   全无记 "none"。单源场景行为与旧“先到先得”一致（旧测试仍通过）。
 * - CoinMarketCap 不在默认方案内：其免费档需 key 且为付费 key 方案，
 *   本项目“先用免费”决定下不采用（见 P1 任务 E-6 口径，与 15 项优化第 1 项一致）。
 * @param opts.skipCoinGecko 为真时跳过 CoinGecko simple/price。
 * @param opts.lazyPerCoin 为真时分层取价（首页批量取数专用）：先并行问
 *   批量源（CoinGecko、Binance，各 1 次），只对仍无报价的币种
 *   问逐币源 Kraken，再仍无的问 CoinPaprika。批量源健康时整批约 2-3 次
 *   子请求，替代并行 4 源约 40 次；Workers 单次调用子请求上限 50，
 *   旧写法是冷启动全链价格暂无的成因（2026-11-30 生产实拍）。
 *   2026-12-04：Kraken 改批量 Ticker（1 次出全部币价）+ OHLC 只取
 *   Live Prices 6 币，缺价 18 币时 Kraken 段由 36 次降到 7 次。
 *   中位数口径不变：每币种取实际问到源的中位数；逐币源只在需要时问，
 *   故首页单源报价是预期行为（仍为真实报价，绝不编造）。
 */
export async function getPrices(ids: string[], opts?: { skipCoinGecko?: boolean; lazyPerCoin?: boolean }): Promise<PriceResult> {
  const unique = [...new Set(ids.filter(Boolean))];
  const fetchedAt = new Date().toISOString();
  if (unique.length === 0) return { prices: {}, volumeScopes: {}, source: "none", sources: {}, fetchedAt };
  const key = `${opts?.skipCoinGecko ? "nogecko:" : ""}${opts?.lazyPerCoin ? "lazy:" : ""}${unique.slice().sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.result;
  // 跨 isolate 边缘缓存（2026-12-02 后端审计 P1）：冷 isolate 不再逐源问价，
  // 命中即返回；同时回填内存缓存供本 isolate 用。键与内存缓存同口径。
  const edgeKey = `price:${key}`;
  const edgeHit = await edgeCacheGet<PriceResult>(edgeKey);
  if (edgeHit && edgeHit.prices && Object.keys(edgeHit.prices).length === unique.length) {
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result: edgeHit });
    return edgeHit;
  }
  // 观测（2026-12-04 行情韧性）：记下本次调用开始时的失败日志位置，
  // 结束时把新增的逐源失败挂到结果上；并发调用可能互相带入少量对方
  // 的失败条目——观测用途，不影响价格正确性。
  const failureMark = fetchFailures.length;

  type Settled = {
    label: string;
    quotes: Record<string, PriceQuote | null> | null;
    /** 本次源调用响应的数据年龄/时间（Date/Age 头口径；失败时为 null）。 */
    dataAgeSeconds: number | null;
    dataDate: string | null;
  };
  const runOne = async (
    label: string,
    fn: (ids: string[]) => Promise<SourceQuotes>,
    wanted: string[],
  ): Promise<Settled> => {
    try {
      const r = await fn(wanted);
      return { label, quotes: r.quotes, dataAgeSeconds: r.dataAgeSeconds, dataDate: r.dataDate };
    } catch {
      return { label, quotes: null, dataAgeSeconds: null, dataDate: null };
    }
  };
  const hasQuote = (settled: Settled[], id: string): boolean =>
    settled.some((s) => s.quotes?.[id] !== null && s.quotes?.[id] !== undefined);

  let settled: Settled[];
  if (opts?.lazyPerCoin) {
    // 分层取价：批量源先行，逐币源只补缺价币种（见函数头注释）。
    settled = [];
    const batched: { label: string; fn: (ids: string[]) => Promise<SourceQuotes> }[] = [];
    if (!opts?.skipCoinGecko) batched.push({ label: "coingecko", fn: fromCoinGecko });
    batched.push(
      { label: "binance", fn: fromBinance },
    );
    settled.push(...(await Promise.all(batched.map(({ label, fn }) => runOne(label, fn, unique)))));
    const missingAfterBatched = unique.filter((id) => !hasQuote(settled, id));
    if (missingAfterBatched.length > 0) {
      // 2026-12-04 预算修复：Kraken 只给缺价币种补价，且 OHLC 只取
      // Live Prices 6 币（KRAKEN_OHLC_COIN_IDS），其余币种 change24h 为 null。
      settled.push(
        await runOne("kraken", (missing) => fromKraken(missing, { ohlcIds: KRAKEN_OHLC_COIN_IDS }), missingAfterBatched),
      );
      const missingAfterKraken = unique.filter((id) => !hasQuote(settled, id));
      if (missingAfterKraken.length > 0) {
        settled.push(await runOne("coinpaprika", fromCoinPaprika, missingAfterKraken));
      }
    }
  } else {
    // 各源并行问价（单源失败只影响该源，见各 from* 的 tryFill 语义）；
    // 适用源由各函数内部按映射表自行跳过（如 TON 不走 CoinPaprika）。
    const sourceFns: { label: string; fn: (ids: string[]) => Promise<SourceQuotes> }[] = [];
    if (!opts?.skipCoinGecko) sourceFns.push({ label: "coingecko", fn: fromCoinGecko });
    sourceFns.push(
      { label: "coinpaprika", fn: fromCoinPaprika },
      { label: "kraken", fn: fromKraken },
      { label: "binance", fn: fromBinance },
    );
    settled = await Promise.all(sourceFns.map(({ label, fn }) => runOne(label, fn, unique)));
  }

  const prices: Record<string, PriceQuote | null> = {};
  const volumeScopes: Record<string, VolumeScope | null> = {};
  const sources: Record<string, string> = {};
  // 各源响应的数据时间（Date/Age 头口径）：中位数出自的源里最旧者即该币种
  // 的数据时间；全币种取最旧者为本次结果的 dataDate（2026-12-05 首页
  // 冻结修复）。无 Date/Age 头的源不参与（其数据时间未知，不误标）。
  const dataDateByLabel = new Map(settled.map((s) => [s.label, s.dataDate]));
  let dataDate: string | null = null;
  // 优先级仅用于 volume24h 取首个可用值（CoinGecko simple/price 无量字段，
  // 故实际顺序为 Paprika → Kraken → Binance；全市场先于单所，
  // 见文件头口径统一说明）。
  const volumePriority = ["coingecko", "coinpaprika", "kraken", "binance"];
  for (const id of unique) {
    const hits = settled
      .filter((s) => s.quotes?.[id] !== null && s.quotes?.[id] !== undefined)
      .map((s) => ({ label: s.label, quote: s.quotes![id]! }));
    if (hits.length === 0) {
      prices[id] = null;
      continue;
    }
    /**
     * 稳健中位数（2026-12-04 离群剔除）：≥3 个值时先剔除偏离共识的离群值
     * 再取中位数。共识 = 全部值的普通中位数；价格按相对偏离（>3% 剔除），
     * 24h 涨跌幅按绝对偏离（>3 个百分点剔除，百分比本身不宜再算相对偏离）。
     * <3 个值时无法判定谁是离群值，保持原行为；剔除后无剩余时回退到
     * 未剔除的中位数（极端分歧时不返回空）。
     */
    const medianOf = (
      pick: (q: PriceQuote) => number | null,
      filter?: { mode: "relative" | "absolute"; threshold: number },
      divergenceGuard?: { threshold: number; preferLabels: string[] },
    ): { value: number | null; labels: string[] } => {
      let vals = hits
        .map((h) => ({ label: h.label, value: pick(h.quote) }))
        .filter((v): v is { label: string; value: number } => typeof v.value === "number" && Number.isFinite(v.value))
        .sort((a, b) => a.value - b.value);
      if (vals.length === 0) return { value: null, labels: [] };
      const plainMedian = (xs: { value: number }[]): number => {
        const m = Math.floor(xs.length / 2);
        return xs.length % 2 === 1 ? xs[m].value : (xs[m - 1].value + xs[m].value) / 2;
      };
      if (filter && vals.length >= 3) {
        const consensus = plainMedian(vals);
        const isOutlier = (v: number): boolean => {
          if (filter.mode === "relative") {
            return consensus !== 0 && Math.abs(v - consensus) / Math.abs(consensus) > filter.threshold;
          }
          return Math.abs(v - consensus) > filter.threshold;
        };
        const kept = vals.filter((v) => !isOutlier(v.value));
        if (kept.length > 0) vals = kept;
      }
      /**
       * 2 源分歧保护（2026-12-04 A2）：仅 2 个值时无法判定离群值，旧行为
       * 取均值；但涨跌幅跨口径平均会造出谁都没报过的数（如真 24h -12.2%
       * 与 Kraken 自午夜 -1.1% 平均成 -6.6%）。两源分歧 >3 个百分点时
       * 不取均值：取真 24h 口径源（CoinGecko / CoinPaprika / Binance）
       * 的值；两源均为真 24h 口径（无法判定谁冻结）时置 null。
       * 价格不设此保护（价格口径各源一致，均值无害）。
       */
      if (divergenceGuard && vals.length === 2) {
        const [a, b] = vals;
        if (Math.abs(a.value - b.value) > divergenceGuard.threshold) {
          const preferred = vals.filter((v) => divergenceGuard.preferLabels.includes(v.label));
          if (preferred.length === 1) return { value: preferred[0].value, labels: [preferred[0].label] };
          return { value: null, labels: [] };
        }
      }
      const mid = Math.floor(vals.length / 2);
      if (vals.length % 2 === 1) return { value: vals[mid].value, labels: [vals[mid].label] };
      return { value: (vals[mid - 1].value + vals[mid].value) / 2, labels: [vals[mid - 1].label, vals[mid].label] };
    };
    const usd = medianOf((q) => q.usd, { mode: "relative", threshold: 0.03 });
    const change = medianOf((q) => q.change24h, { mode: "absolute", threshold: 3 }, { threshold: 3, preferLabels: ["coingecko", "coinpaprika", "binance"] });
    // volume24h：不取中位数（口径不同），按优先级取首个可用值。
    // 口径统一（2026-12-02 行情统一）：全市场源先于单所源——
    // CoinPaprika（全市场）→ Kraken / Binance（单所），
    // 与 /coins/markets total_volume（全市场）同口径；单所量只作最后兜底。
    // 口径随量同源记录（2026-12-04 A2）：前台单所量标“单所”。
    let volume24h: number | null = null;
    let volumeScope: VolumeScope | null = null;
    for (const label of volumePriority) {
      const h = hits.find((x) => x.label === label);
      if (h && typeof h.quote.volume24h === "number" && Number.isFinite(h.quote.volume24h)) {
        volume24h = h.quote.volume24h;
        volumeScope = VOLUME_SCOPE_BY_SOURCE[label] ?? null;
        break;
      }
    }
    volumeScopes[id] = volume24h === null ? null : volumeScope;
    prices[id] = { usd: usd.value!, change24h: change.value, volume24h };
    // 中位数出自单一源时记该源；为两源均值时记 mixed（前端显示“多源”）。
    sources[id] = usd.labels.length === 1 ? usd.labels[0] : "mixed";
    // 该币种数据时间 = 中位数出自的源（离群剔除后保留的值）里最旧者。
    for (const label of usd.labels) {
      const d = dataDateByLabel.get(label);
      if (d && (!dataDate || d < dataDate)) dataDate = d;
    }
  }
  // 2026-12-04 首页 24h 涨跌幅 Binance 补位：Kraken OHLC 取不到且无任何
  // 命中源提供有限 change24h 时，前台隐藏该字段。此时再批量问一次
  // Binance ticker/24hr（1 次子请求），只补 change24h，不碰价格 /
  // 成交量 / 来源口径；Binance 也失败时保持 null，不编数。分歧保护
  // 置 null 的情形已有有限值，不进入补位清单（不碰分歧保护）。
  const changeFallbackIds = unique.filter((id) => {
    const p = prices[id];
    if (p === null || p.change24h !== null) return false;
    const hitsForId = settled
      .filter((s) => s.quotes?.[id] !== null && s.quotes?.[id] !== undefined)
      .map((s) => s.quotes![id]!);
    return !hitsForId.some((q) => typeof q.change24h === "number" && Number.isFinite(q.change24h));
  });
  if (changeFallbackIds.length > 0) {
    try {
      const binanceQuotes = (await fromBinance(changeFallbackIds)).quotes;
      for (const id of changeFallbackIds) {
        const q = binanceQuotes[id];
        const p = prices[id];
        if (p !== null && q && typeof q.change24h === "number" && Number.isFinite(q.change24h)) {
          p.change24h = q.change24h;
        }
      }
    } catch {
      // Binance 补位失败时保持 null，不编数、不阻塞返回。
    }
  }
  const hitSources = [...new Set(Object.values(sources))];
  const source = hitSources.length === 0 ? "none" : hitSources.length === 1 ? hitSources[0] : "mixed";
  // 本次调用新增的逐源失败（2026-12-04 行情韧性观测）；无失败时为空数组。
  const result: PriceResult = { prices, volumeScopes, source, sources, fetchedAt, dataDate, failures: fetchFailures.slice(failureMark) };
  if (Object.values(prices).some((p) => p !== null)) {
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result });
    // 写边缘缓存（await：保证本次落盘；只缓存有价结果，与内存缓存同口径）。
    await edgeCachePut(edgeKey, result, CACHE_TTL_MS / 1000);
  }
  return result;
}

/**
 * 仅取 24h 成交额（USD），不取价格：对每个币种逐源穷举，先有量者胜。
 * 供 lib/market.ts 的 fillVolumeOnly 使用——价格已定、只缺量时调用。
 * 跳过 CoinGecko：simple/price 无成交量字段；/coins/markets 的 total_volume
 * 由 /api/market 主路直接映射。任一源抛错只跳过该源，不中断后续源；
 * 全源无量时该币种返回 null（前台隐藏该字段）。
 * 口径统一（2026-12-02 行情统一）：全市场源先于单所源（Paprika →
 * Kraken → Binance），与 total_volume 全市场口径一致。
 * 2026-12-04 A2：返回值带口径（{ volume, scope }），前台单所量标“单所”。
 * 仅补量时 Kraken 不取 OHLC（skipOhlc：change24h 用不到，省一次子请求）。
 */
export interface VolumeResult {
  volume: number | null;
  scope: VolumeScope | null;
}

export async function getVolumes(ids: string[]): Promise<Record<string, VolumeResult>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const out: Record<string, VolumeResult> = {};
  for (const id of unique) out[id] = { volume: null, scope: null };
  if (unique.length === 0) return out;
  const sources: { label: string; fn: (ids: string[], opts?: { skipOhlc?: boolean }) => Promise<SourceQuotes> }[] = [
    { label: "coinpaprika", fn: fromCoinPaprika },
    { label: "kraken", fn: (missing) => fromKraken(missing, { skipOhlc: true }) },
    { label: "binance", fn: fromBinance },
  ];
  for (const { label, fn } of sources) {
    const missing = unique.filter((id) => out[id].volume === null);
    if (missing.length === 0) break;
    try {
      const { quotes } = await fn(missing);
      for (const id of missing) {
        const v = quotes[id]?.volume24h;
        if (typeof v === "number" && Number.isFinite(v)) {
          out[id] = { volume: v, scope: VOLUME_SCOPE_BY_SOURCE[label] ?? null };
        }
      }
    } catch {
      // 本源失败：继续下一个源。
    }
  }
  return out;
}

/** 取单链原生币报价（美元）。无报价返回 null。 */
export async function getChainPrice(chain: ChainId20): Promise<{ quote: PriceQuote | null; source: string; fetchedAt: string }> {
  const id = CHAIN_METAS[chain].coingeckoId;
  const res = await getPrices([id]);
  return { quote: res.prices[id] ?? null, source: res.source, fetchedAt: res.fetchedAt };
}
