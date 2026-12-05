/**
 * 2026-12-04 Explorer 报价预算修复回归测试：Kraken Ticker 一次批量问全部
 * 交易对（?pair=XBTUSD,ETHUSD,... 单次子请求出全部币价），OHLC 只取
 * Live Prices 6 币（仅 lazyPerCoin 路径）。根因见
 * ~/workspace/data-files/explorer-gaps-20261204/PROGRESS.md §①：
 * A1 的“42 次 Kraken + 批量 2 次 = 44 次 < 50”漏算了高度 + 区块，
 * 浏览器页冷渲染报价排最后只剩残预算，#11 实测仅 4/18 币有价且缺失
 * 集合每次随机。修后价格段最坏 1（Ticker 批量）+ 6（OHLC）+ 批量 2 次
 * = 9 次子请求。全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal
 * 模拟，不访问真实网络。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getPrices, KRAKEN_OHLC_COIN_IDS } from "@/lib/chains/price";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Kraken OHLC 小时线 mock：两根线——收盘时间恰为 24h 前的那根收盘价为
 * refClose，当刻收盘价为 lastClose（与 tests/chains.test.ts 的
 * krakenOhlcResponse 同口径）。
 */
function krakenOhlcResponse(refClose: number, lastClose: number): unknown {
  const nowSec = Math.floor(Date.now() / 1000);
  const target = nowSec - 24 * 3600;
  const candleAt = (closeTime: number, close: number): [number, string, string, string, string, string, string, number] => [
    closeTime - 3600,
    String(close),
    String(close),
    String(close),
    String(close),
    "0",
    "0",
    0,
  ];
  return {
    error: [],
    result: {
      XXBTZUSD: [candleAt(target, refClose), candleAt(nowSec, lastClose)],
      last: nowSec,
    },
  };
}

/** 浏览器页 18 个唯一原生币（21 链去重：ETH 与 ARB/OP/Base 共用 ethereum）。 */
const EXPLORER_18_IDS = [
  "bitcoin",
  "ethereum",
  "tron",
  "binancecoin",
  "solana",
  "the-open-network",
  "polygon-ecosystem-token",
  "avalanche-2",
  "cosmos",
  "sui",
  "aptos",
  "near",
  "polkadot",
  "litecoin",
  "dogecoin",
  "ripple",
  "cardano",
  "stellar",
];

/** CoinGecko id → 请求 pair → Kraken 批量响应实际键名（2026-12-04 实测）。 */
const BATCH_KEYS: Record<string, { pair: string; key: string }> = {
  bitcoin: { pair: "XBTUSD", key: "XXBTZUSD" },
  ethereum: { pair: "ETHUSD", key: "XETHZUSD" },
  tron: { pair: "TRXUSD", key: "TRXUSD" },
  binancecoin: { pair: "BNBUSD", key: "BNBUSD" },
  solana: { pair: "SOLUSD", key: "SOLUSD" },
  "the-open-network": { pair: "TONUSD", key: "TONUSD" },
  "polygon-ecosystem-token": { pair: "POLUSD", key: "POLUSD" },
  "avalanche-2": { pair: "AVAXUSD", key: "AVAXUSD" },
  cosmos: { pair: "ATOMUSD", key: "ATOMUSD" },
  sui: { pair: "SUIUSD", key: "SUIUSD" },
  aptos: { pair: "APTUSD", key: "APTUSD" },
  near: { pair: "NEARUSD", key: "NEARUSD" },
  polkadot: { pair: "DOTUSD", key: "DOTUSD" },
  litecoin: { pair: "LTCUSD", key: "XLTCZUSD" },
  dogecoin: { pair: "DOGEUSD", key: "XDGUSD" },
  ripple: { pair: "XRPUSD", key: "XXRPZUSD" },
  cardano: { pair: "ADAUSD", key: "ADAUSD" },
  stellar: { pair: "XLMUSD", key: "XXLMZUSD" },
};

describe("Explorer 预算修复：Kraken 批量 Ticker + OHLC 只取 6 币", () => {
  it("lazy：18 币全缺价时 Kraken 只发 1 次批量 Ticker + 6 次 OHLC，18 币全有价", async () => {
    const krakenUrls: string[] = [];
    const seen: string[] = [];
    // 每币 distinct 价格（100 + 序号），错配即能发现。
    const batchResult: Record<string, { c: [string, string]; o: string; v: [string, string]; p: [string, string] }> = {};
    EXPLORER_18_IDS.forEach((id, i) => {
      const price = 100 + i;
      batchResult[BATCH_KEYS[id].key] = {
        c: [String(price), "1"],
        o: String(price),
        v: ["10", "20"],
        p: [String(price), String(price)],
      };
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        // Workers 出口：CoinGecko / Binance 均不可用（2026-11-25 实测）。
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("binance")) throw new Error("binance down");
        if (url.includes("kraken")) {
          krakenUrls.push(url);
          if (url.includes("OHLC")) return jsonResponse(krakenOhlcResponse(90, 100));
          return jsonResponse({ error: [], result: batchResult });
        }
        if (url.includes("coinpaprika")) throw new Error("paprika must not be asked when kraken covers all");
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(EXPLORER_18_IDS, { lazyPerCoin: true });
    // 18 币全有价，无一缺失（旧写法 36 次子请求会被预算截断、随机缺失）。
    for (const id of EXPLORER_18_IDS) {
      expect(res.prices[id]).not.toBeNull();
      expect(res.sources[id]).toBe("kraken");
    }
    expect(res.source).toBe("kraken");
    // 每币价各归其行（键名映射正确，未张冠李戴）。
    expect(res.prices.bitcoin?.usd).toBe(100);
    expect(res.prices.ripple?.usd).toBe(100 + EXPLORER_18_IDS.indexOf("ripple"));
    expect(res.prices.dogecoin?.usd).toBe(100 + EXPLORER_18_IDS.indexOf("dogecoin"));
    expect(res.prices.stellar?.usd).toBe(100 + EXPLORER_18_IDS.indexOf("stellar"));
    // 成交量 = v[1] × p[1]（BTC：20 × 100），单所口径。
    expect(res.prices.bitcoin?.volume24h).toBe(2000);
    expect(res.volumeScopes.bitcoin).toBe("exchange");
    // Kraken 段共 7 次子请求：1 次批量 Ticker + 6 次 OHLC（旧写法 36 次）。
    expect(krakenUrls).toHaveLength(7);
    const tickerUrls = krakenUrls.filter((u) => u.includes("Ticker"));
    expect(tickerUrls).toHaveLength(1);
    for (const id of EXPLORER_18_IDS) {
      expect(tickerUrls[0]).toContain(BATCH_KEYS[id].pair);
    }
    const ohlcUrls = krakenUrls.filter((u) => u.includes("OHLC"));
    expect(ohlcUrls).toHaveLength(6);
    // OHLC 只问 Live Prices 6 币。
    const ohlcPairs = ohlcUrls.map((u) => new URL(u).searchParams.get("pair"));
    expect(new Set(ohlcPairs)).toEqual(
      new Set(["XBTUSD", "ETHUSD", "SOLUSD", "TRXUSD", "BNBUSD", "TONUSD"]),
    );
    // 6 币有涨跌幅（OHLC 基准 90、各币最新价 100+序号）；其余 12 币
    // change24h 为 null（A1 既定设计，不拿开盘价冒充）。
    for (const id of EXPLORER_18_IDS) {
      if (KRAKEN_OHLC_COIN_IDS.has(id)) {
        const last = 100 + EXPLORER_18_IDS.indexOf(id);
        expect(res.prices[id]?.change24h).toBeCloseTo(((last - 90) / 90) * 100, 4);
      } else {
        expect(res.prices[id]?.change24h).toBeNull();
      }
    }
    expect(seen.some((u) => u.includes("coinpaprika"))).toBe(false);
  });

  it("lazy：非 6 币不取 OHLC，批量键名各归其币（XXRPZUSD/XDGUSD/XXLMZUSD/XLTCZUSD）", async () => {
    const krakenUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("binance")) throw new Error("binance down");
        if (url.includes("kraken")) {
          krakenUrls.push(url);
          if (url.includes("OHLC")) throw new Error("OHLC must not be asked for non-6 coins in lazy mode");
          return jsonResponse({
            error: [],
            result: {
              XXRPZUSD: { c: ["0.85", "1"], o: "0.8" },
              XDGUSD: { c: ["0.055", "1"], o: "0.05" },
              XXLMZUSD: { c: ["0.11", "1"], o: "0.1" },
              XLTCZUSD: { c: ["40", "1"], o: "39" },
              ADAUSD: { c: ["0.14", "1"], o: "0.13" },
            },
          });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["ripple", "dogecoin", "stellar", "litecoin", "cardano"], { lazyPerCoin: true });
    expect(res.prices.ripple?.usd).toBeCloseTo(0.85);
    expect(res.prices.dogecoin?.usd).toBeCloseTo(0.055);
    expect(res.prices.stellar?.usd).toBeCloseTo(0.11);
    expect(res.prices.litecoin?.usd).toBeCloseTo(40);
    expect(res.prices.cardano?.usd).toBeCloseTo(0.14);
    // 非 6 币：有价、无涨跌幅（OHLC 未取即 null，不拿 o 冒充）。
    for (const id of ["ripple", "dogecoin", "stellar", "litecoin", "cardano"]) {
      expect(res.prices[id]?.change24h).toBeNull();
    }
    expect(krakenUrls.filter((u) => u.includes("OHLC"))).toHaveLength(0);
    expect(krakenUrls.filter((u) => u.includes("Ticker"))).toHaveLength(1);
  });

  it("非 lazy 路径 OHLC 不限流：litecoin/ripple 仍取 OHLC（A1 行为不变）", async () => {
    const krakenUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          krakenUrls.push(url);
          // 按 pair 分流：LTC 基准 90/最新 100，XRP 基准 0.85/最新 0.9。
          return jsonResponse(
            url.includes("XRPUSD") ? krakenOhlcResponse(0.85, 0.9) : krakenOhlcResponse(90, 100),
          );
        }
        if (url.includes("kraken")) {
          krakenUrls.push(url);
          return jsonResponse({
            error: [],
            result: {
              LTCUSD: { c: ["100", "1"], o: "95", v: ["1000", "2000"], p: ["99", "99"] },
              XRPUSD: { c: ["0.9", "1"], o: "0.85" },
            },
          });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["litecoin", "ripple"]);
    expect(res.prices.litecoin?.usd).toBeCloseTo(100);
    // 非 lazy：LTC 与 XRP 均取 OHLC，涨跌幅走小时线基准（最新/基准），不用当日开盘价 o。
    expect(res.prices.litecoin?.change24h).toBeCloseTo((10 / 90) * 100, 4);
    expect(res.prices.ripple?.change24h).toBeCloseTo(((0.9 - 0.85) / 0.85) * 100, 4);
    expect(krakenUrls.filter((u) => u.includes("OHLC"))).toHaveLength(2);
  });

  it("lazy：批量 Ticker 整体失败时缺价币种仍走 CoinPaprika，不阻塞", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("binance")) throw new Error("binance down");
        if (url.includes("kraken")) throw new Error("kraken down");
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 67.5, percent_change_24h: 2.5, volume_24h: 1000 } } });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["solana", "dogecoin"], { lazyPerCoin: true });
    expect(res.prices.solana?.usd).toBeCloseTo(67.5);
    expect(res.prices.dogecoin?.usd).toBeCloseTo(67.5);
    expect(res.source).toBe("coinpaprika");
  });
});
