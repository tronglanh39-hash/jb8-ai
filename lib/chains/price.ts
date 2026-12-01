/**
 * 行情报价（V3.8 P0-4；P1 E-6 改为多源取中位数）：CoinGecko、CoinPaprika、
 * Kraken、CoinLore、Binance 五源并行问价，每币种取各源报价的中位数
 * （偶数个取中间两值均值）；任一源故障只跳过该源，价格仍由其余源返回。
 * CoinMarketCap 不在默认方案内（付费 key 方案，“先用免费”决定）。
 * 短时内存缓存 60 秒（仅缓存成功结果）；失败不缓存、不阻塞页面。
 *
 * - CoinGecko 免费接口无需 key：/simple/price?ids=...&vs_currencies=usd&include_24hr_change=true
 * - CoinPaprika（2026-11-25 质量审计新增）：免费、无 key，逐币 /v1/tickers/{id}。
 * - Kraken（2026-11-25 质量审计新增）：免费、无 key，逐币 /0/public/Ticker?pair=…。
 * - CoinLore（2026-11-25 质量审计新增）：免费、无 key，/api/tickers/?start=0&limit=100
 *   一次取前 100 币按 symbol 匹配。
 * - Binance 备用：ticker/24hr（先 api.binance.com，失败再试 data-api.binance.vision，
 *   后者不受地域限制；2026-11-25 实测 api.binance.com 在本机出口返回 451）。
 * 2026-11-25 线上实测：CoinGecko、Binance、CoinPaprika 在 Workers 出口均不可用
 * （/api/blockchain/price 与 /api/market 均返回 source:"none"），故又加 Kraken 与
 * CoinLore 两道兜底。顺序：CoinGecko → CoinPaprika → Kraken → CoinLore → Binance。
 * 注意 TON 不映射 CoinPaprika：其 TON 条目错标为 GRAM，价格不可靠，
 * TON 只走 CoinGecko（id the-open-network）、Kraken（TONUSD）或 Binance（TONUSDT）。
 * - 任一币种无报价时该币种返回 null，前端显示“暂无报价”，绝不编造。
 * - 缓存 60 秒（仅缓存成功结果）；失败不缓存、不阻塞页面。
 *
 * 24h 成交量 volume24h（B 组 2026-11-25 根因修复）：
 * 旧代码的 PriceQuote 只有 usd/change24h，四个备源解析时都丢弃了成交量字段，
 * 导致 CoinGecko（唯一映射 total_volume 的源）在 Workers 出口不可用时，
 * 全站成交量恒为 null，前台只能显示“—”。逐源实测（2026-11-25，本机出口）：
 *  - CoinGecko /simple/price：无成交量字段 → null（/coins/markets 的 total_volume
 *    由 /api/market 主路直接映射，不走本引擎）；
 *  - CoinPaprika quotes.USD.volume_24h：全市场 USD 成交额，如 BTC ≈ 2.22e10；
 *  - Kraken Ticker：v[1] 为 24h 基础币成交量，p[1] 为 24h VWAP，
 *    USD 成交额 = v[1] × p[1]（仅 Kraken 单所，如 BTC ≈ 3.5e8；p 缺失时退化为 v[1] × 最新价）；
 *  - CoinLore volume24：全市场 USD 成交额（数值型，如 BTC ≈ 9.28e10）；
 *  - Binance ticker/24hr quoteVolume：Binance 单所 USDT 成交额（交易对均为 *USDT，
 *    故数值 ≈ USD 成交额，如 BTC ≈ 1.37e9）。
 * 备源成交量口径不完全等同 CoinGecko 全市场 total_volume（Kraken/Binance 为单所），
 * 但均为真实成交数据；无任何源能提供时保持 null，前台隐藏该字段，绝不编造。
 * 仅补成交量用 getVolumes（B 组 2026-11-25 第二批补）：
 * getPrices 按“先到先得补价格”工作，首个返回价格的源即使量字段为 null，
 * 后面的源也不会再被问成交量；getVolumes 对每个源只取 volume24h，
 * 逐源穷举（CoinPaprika → Kraken → CoinLore → Binance），先有量者胜，
 * CoinGecko simple/price 本无成交量字段故不参与。
 */
import { CHAIN_METAS, type ChainId20 } from "./types";

export interface PriceQuote {
  usd: number;
  change24h: number | null;
  /**
   * 24h 成交额（USD）；该源无成交量字段时为 null。
   * 口径见文件头：CoinPaprika/CoinLore 为全市场，Kraken/Binance 为单所。
   */
  volume24h: number | null;
}

export interface PriceResult {
  /** coingeckoId → 报价；无报价为 null。 */
  prices: Record<string, PriceQuote | null>;
  /** 实际命中的报价源：coingecko | coinpaprika | kraken | coinlore | binance | mixed | none。 */
  source: string;
  /** 每个币种实际命中的源（id → coingecko | coinpaprika | kraken | coinlore | binance）；无报价的 id 不在其中。 */
  sources: Record<string, string>;
  fetchedAt: string;
}

/** 报价源标识 → 展示用品牌名（前端“报价来源”文案用实际命中源，绝不写死 CoinGecko / Binance）。 */
export const PRICE_SOURCE_NAMES: Record<string, string> = {
  coingecko: "CoinGecko",
  coinpaprika: "CoinPaprika",
  kraken: "Kraken",
  coinlore: "CoinLore",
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

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

/** 有限数 → 数值，否则 null（成交量/涨跌幅等字段共用）。 */
function finiteNum(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

async function fromCoinGecko(ids: string[]): Promise<Record<string, PriceQuote | null>> {
  const url =
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(","))}` +
    `&vs_currencies=usd&include_24hr_change=true`;
  const json = (await fetchJson(url)) as Record<string, { usd?: number; usd_24h_change?: number }>;
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) {
    const row = json[id];
    // simple/price 不返回成交量 → volume24h 恒为 null（成交量由 /api/market 的
    // /coins/markets 主路映射 total_volume，或由备源补）。
    out[id] =
      row && typeof row.usd === "number"
        ? { usd: row.usd, change24h: typeof row.usd_24h_change === "number" ? row.usd_24h_change : null, volume24h: null }
        : null;
  }
  return out;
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
  "matic-network": "matic-polygon",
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

async function fromCoinPaprika(ids: string[]): Promise<Record<string, PriceQuote | null>> {
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  const wanted = ids.filter((id) => PAPRIKA_IDS[id]);
  if (wanted.length === 0) return out;
  const settled = await Promise.allSettled(
    wanted.map(async (id) => {
      const json = (await fetchJson(`https://api.coinpaprika.com/v1/tickers/${PAPRIKA_IDS[id]}`)) as {
        quotes?: { USD?: { price?: number; percent_change_24h?: number; volume_24h?: number } };
      };
      const usd = json?.quotes?.USD;
      return { id, quote: usd && typeof usd.price === "number" ? { usd: usd.price, change24h: typeof usd.percent_change_24h === "number" ? usd.percent_change_24h : null, volume24h: finiteNum(usd.volume_24h) } : null };
    }),
  );
  for (const s of settled) {
    if (s.status === "fulfilled" && s.value.quote) out[s.value.id] = s.value.quote;
  }
  return out;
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
  "matic-network": "MATICUSD",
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

async function fromKraken(ids: string[]): Promise<Record<string, PriceQuote | null>> {
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  const wanted = ids.filter((id) => KRAKEN_PAIRS[id]);
  if (wanted.length === 0) return out;
  const settled = await Promise.allSettled(
    wanted.map(async (id) => {
      const json = (await fetchJson(`https://api.kraken.com/0/public/Ticker?pair=${KRAKEN_PAIRS[id]}`)) as {
        error?: string[];
        result?: Record<string, { c?: [string, string]; o?: string; v?: [string, string]; p?: [string, string] }>;
      };
      const row = json?.result ? Object.values(json.result)[0] : undefined;
      const last = row?.c ? Number(row.c[0]) : Number.NaN;
      const open = row?.o ? Number(row.o) : Number.NaN;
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
      return {
        id,
        quote:
          Number.isFinite(last)
            ? { usd: last, change24h: Number.isFinite(open) && open > 0 ? ((last - open) / open) * 100 : null, volume24h }
            : null,
      };
    }),
  );
  for (const s of settled) {
    if (s.status === "fulfilled" && s.value.quote) out[s.value.id] = s.value.quote;
  }
  return out;
}

/** CoinGecko id → 币种符号（CoinLore 按 symbol 匹配；2026-11-25 D 组补 tether/usd-coin，实测 USDT/USDC 均在前 100 名内）。 */
const LORE_SYMBOLS: Record<string, string> = {
  bitcoin: "BTC",
  ethereum: "ETH",
  tron: "TRX",
  binancecoin: "BNB",
  solana: "SOL",
  "the-open-network": "TON",
  "matic-network": "MATIC",
  "avalanche-2": "AVAX",
  cosmos: "ATOM",
  sui: "SUI",
  aptos: "APT",
  near: "NEAR",
  polkadot: "DOT",
  litecoin: "LTC",
  dogecoin: "DOGE",
  ripple: "XRP",
  cardano: "ADA",
  stellar: "XLM",
  optimism: "OP",
  arbitrum: "ARB",
  tether: "USDT",
  "usd-coin": "USDC",
};

async function fromCoinLore(ids: string[]): Promise<Record<string, PriceQuote | null>> {
  const out: Record<string, PriceQuote | null> = {};
  for (const id of ids) out[id] = null;
  const wanted = ids.filter((id) => LORE_SYMBOLS[id]);
  if (wanted.length === 0) return out;
  const json = (await fetchJson("https://api.coinlore.net/api/tickers/?start=0&limit=100")) as {
    data?: { symbol?: string; price_usd?: string; percent_change_24h?: string; volume24?: number | string }[];
  };
  const bySymbol = new Map<string, { usd: number; change24h: number | null; volume24h: number | null }>();
  for (const row of json?.data ?? []) {
    if (!row?.symbol) continue;
    const usd = Number(row.price_usd);
    const change = Number(row.percent_change_24h);
    if (Number.isFinite(usd)) {
      bySymbol.set(row.symbol, { usd, change24h: Number.isFinite(change) ? change : null, volume24h: finiteNum(row.volume24) });
    }
  }
  for (const id of wanted) {
    const q = bySymbol.get(LORE_SYMBOLS[id]);
    if (q) out[id] = q;
  }
  return out;
}

/** CoinGecko id → Binance 交易对（稳定币不在 CHAIN_METAS 里，单独映射；2026-11-25 D 组补）。 */
const BINANCE_STABLE_SYMBOLS: Record<string, string> = {
  tether: "USDTUSDT",
  "usd-coin": "USDCUSDT",
};

async function fromBinance(ids: string[]): Promise<Record<string, PriceQuote | null>> {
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
  if (wanted.length === 0) return out;
  const query = encodeURIComponent(JSON.stringify(wanted.map((w) => w.symbol)));
  const hosts = ["https://api.binance.com", "https://data-api.binance.vision"];
  let rows: { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume?: string }[] | null = null;
  for (const host of hosts) {
    try {
      const json = (await fetchJson(
        `${host}/api/v3/ticker/24hr?symbols=${query}`,
      )) as { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume?: string }[];
      if (Array.isArray(json)) {
        rows = json;
        break;
      }
    } catch {
      // 换下一个 host。
    }
  }
  if (!rows) return out;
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
  return out;
}

/**
 * 取一组 CoinGecko id 的报价。P1 E-6：多源取中位数——对每个币种并行问全部
 * 适用源（CoinGecko、CoinPaprika、Kraken、CoinLore、Binance；TON 不走
 * CoinPaprika 的旧规则由各源函数内部保留），取各源返回价的中位数
 * （偶数个取中间两值均值）；任一源故障只跳过该源，不阻塞其他源。
 * - change24h 同样取中位数；volume24h 口径各源不同（全市场 vs 单所，
 *   见文件头），不取中位数，改按优先级取首个可用值。
 * - 每币种 sources[id] 记中位数实际出自的源：中位数恰为某源值时记该源，
 *   为两值均值时记 "mixed"；整体 source：仅一源命中记该源，多源记 "mixed"，
 *   全无记 "none"。单源场景行为与旧“先到先得”一致（旧测试仍通过）。
 * - CoinMarketCap 不在默认方案内：其免费档需 key 且为付费 key 方案，
 *   本项目“先用免费”决定下不采用（见 P1 任务 E-6 口径，与 15 项优化第 1 项一致）。
 * @param opts.skipCoinGecko 为真时跳过 CoinGecko simple/price。
 * @param opts.lazyPerCoin 为真时分层取价（首页批量取数专用）：先并行问
 *   批量源（CoinGecko、CoinLore、Binance，各 1 次），只对仍无报价的币种
 *   问逐币源 Kraken，再仍无的问 CoinPaprika。批量源健康时整批约 3-4 次
 *   子请求，替代并行 5 源约 45 次；Workers 单次调用子请求上限 50，
 *   旧写法是冷启动全链价格暂无的成因（2026-11-30 生产实拍）。
 *   中位数口径不变：每币种取实际问到源的中位数；逐币源只在需要时问，
 *   故首页单源报价是预期行为（仍为真实报价，绝不编造）。
 */
export async function getPrices(ids: string[], opts?: { skipCoinGecko?: boolean; lazyPerCoin?: boolean }): Promise<PriceResult> {
  const unique = [...new Set(ids.filter(Boolean))];
  const fetchedAt = new Date().toISOString();
  if (unique.length === 0) return { prices: {}, source: "none", sources: {}, fetchedAt };
  const key = `${opts?.skipCoinGecko ? "nogecko:" : ""}${opts?.lazyPerCoin ? "lazy:" : ""}${unique.slice().sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.result;

  type Settled = { label: string; quotes: Record<string, PriceQuote | null> | null };
  const runOne = async (
    label: string,
    fn: (ids: string[]) => Promise<Record<string, PriceQuote | null>>,
    wanted: string[],
  ): Promise<Settled> => {
    try {
      return { label, quotes: await fn(wanted) };
    } catch {
      return { label, quotes: null };
    }
  };
  const hasQuote = (settled: Settled[], id: string): boolean =>
    settled.some((s) => s.quotes?.[id] !== null && s.quotes?.[id] !== undefined);

  let settled: Settled[];
  if (opts?.lazyPerCoin) {
    // 分层取价：批量源先行，逐币源只补缺价币种（见函数头注释）。
    settled = [];
    const batched: { label: string; fn: (ids: string[]) => Promise<Record<string, PriceQuote | null>> }[] = [];
    if (!opts?.skipCoinGecko) batched.push({ label: "coingecko", fn: fromCoinGecko });
    batched.push(
      { label: "coinlore", fn: fromCoinLore },
      { label: "binance", fn: fromBinance },
    );
    settled.push(...(await Promise.all(batched.map(({ label, fn }) => runOne(label, fn, unique)))));
    const missingAfterBatched = unique.filter((id) => !hasQuote(settled, id));
    if (missingAfterBatched.length > 0) {
      settled.push(await runOne("kraken", fromKraken, missingAfterBatched));
      const missingAfterKraken = unique.filter((id) => !hasQuote(settled, id));
      if (missingAfterKraken.length > 0) {
        settled.push(await runOne("coinpaprika", fromCoinPaprika, missingAfterKraken));
      }
    }
  } else {
    // 各源并行问价（单源失败只影响该源，见各 from* 的 tryFill 语义）；
    // 适用源由各函数内部按映射表自行跳过（如 TON 不走 CoinPaprika）。
    const sourceFns: { label: string; fn: (ids: string[]) => Promise<Record<string, PriceQuote | null>> }[] = [];
    if (!opts?.skipCoinGecko) sourceFns.push({ label: "coingecko", fn: fromCoinGecko });
    sourceFns.push(
      { label: "coinpaprika", fn: fromCoinPaprika },
      { label: "kraken", fn: fromKraken },
      { label: "coinlore", fn: fromCoinLore },
      { label: "binance", fn: fromBinance },
    );
    settled = await Promise.all(sourceFns.map(({ label, fn }) => runOne(label, fn, unique)));
  }

  const prices: Record<string, PriceQuote | null> = {};
  const sources: Record<string, string> = {};
  // 优先级仅用于 volume24h 取首个可用值（CoinGecko simple/price 无量字段，
  // 故实际顺序为 Paprika → Kraken → CoinLore → Binance）。
  const volumePriority = ["coingecko", "coinpaprika", "kraken", "coinlore", "binance"];
  for (const id of unique) {
    const hits = settled
      .filter((s) => s.quotes?.[id] !== null && s.quotes?.[id] !== undefined)
      .map((s) => ({ label: s.label, quote: s.quotes![id]! }));
    if (hits.length === 0) {
      prices[id] = null;
      continue;
    }
    const medianOf = (pick: (q: PriceQuote) => number | null): { value: number | null; labels: string[] } => {
      const vals = hits
        .map((h) => ({ label: h.label, value: pick(h.quote) }))
        .filter((v): v is { label: string; value: number } => typeof v.value === "number" && Number.isFinite(v.value))
        .sort((a, b) => a.value - b.value);
      if (vals.length === 0) return { value: null, labels: [] };
      const mid = Math.floor(vals.length / 2);
      if (vals.length % 2 === 1) return { value: vals[mid].value, labels: [vals[mid].label] };
      return { value: (vals[mid - 1].value + vals[mid].value) / 2, labels: [vals[mid - 1].label, vals[mid].label] };
    };
    const usd = medianOf((q) => q.usd);
    const change = medianOf((q) => q.change24h);
    // volume24h：不取中位数（口径不同），按优先级取首个可用值。
    let volume24h: number | null = null;
    for (const label of volumePriority) {
      const h = hits.find((x) => x.label === label);
      if (h && typeof h.quote.volume24h === "number" && Number.isFinite(h.quote.volume24h)) {
        volume24h = h.quote.volume24h;
        break;
      }
    }
    prices[id] = { usd: usd.value!, change24h: change.value, volume24h };
    // 中位数出自单一源时记该源；为两源均值时记 mixed（前端显示“多源”）。
    sources[id] = usd.labels.length === 1 ? usd.labels[0] : "mixed";
  }
  const hitSources = [...new Set(Object.values(sources))];
  const source = hitSources.length === 0 ? "none" : hitSources.length === 1 ? hitSources[0] : "mixed";
  const result: PriceResult = { prices, source, sources, fetchedAt };
  if (Object.values(prices).some((p) => p !== null)) {
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result });
  }
  return result;
}

/**
 * 仅取 24h 成交额（USD），不取价格：对每个币种逐源穷举，先有量者胜。
 * 供 lib/market.ts 的 fillVolumeOnly 使用——价格已定、只缺量时调用。
 * 跳过 CoinGecko：simple/price 无成交量字段；/coins/markets 的 total_volume
 * 由 /api/market 主路直接映射。任一源抛错只跳过该源，不中断后续源；
 * 全源无量时该币种返回 null（前台隐藏该字段）。
 */
export async function getVolumes(ids: string[]): Promise<Record<string, number | null>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const out: Record<string, number | null> = {};
  for (const id of unique) out[id] = null;
  if (unique.length === 0) return out;
  const sources: ((ids: string[]) => Promise<Record<string, PriceQuote | null>>)[] = [
    fromCoinPaprika,
    fromKraken,
    fromCoinLore,
    fromBinance,
  ];
  for (const fn of sources) {
    const missing = unique.filter((id) => out[id] === null);
    if (missing.length === 0) break;
    try {
      const quotes = await fn(missing);
      for (const id of missing) {
        const v = quotes[id]?.volume24h;
        if (typeof v === "number" && Number.isFinite(v)) out[id] = v;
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
