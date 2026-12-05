/**
 * 2026-12-04 首页 24h 涨跌幅 Binance 补位回归测试：Kraken OHLC 取不到时，
 * 对 Live Prices 6 币用 Binance ticker/24hr 的 priceChangePercent 补
 * change24h（Binance 为真 24h 口径，A2 已认其为可信源）。根因见
 * ~/workspace/data-files/display-gaps-verify-20261204/PROGRESS.md §1：
 * 生产 /api/market 实测 6 币 change24h 全 null、源 Kraken（CoinGecko
 * 主路 + Kraken OHLC 双路在 Workers 出口不通）。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 补位规则：仅当没有任何命中源提供有限 change24h 时才补一次（分歧保护
 * 置 null 的情形下已有有限值，不推翻保护）；仅 Binance 当次问价成功
 * 才补，不编数；绝不回退 Ticker o 字段（A1 已证伪）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getPrices } from "@/lib/chains/price";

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
 * Kraken OHLC 小时线 mock（与 tests/chains.test.ts 的 krakenOhlcResponse
 * 同口径，pair 由调用方指定）：收盘时间恰为 24h 前的那根收盘价为 refClose。
 */
function krakenOhlcResponse(pair: string, refClose: number): unknown {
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
      [pair]: [candleAt(target, refClose), candleAt(nowSec, refClose)],
      last: nowSec,
    },
  };
}

/** Kraken OHLC 失败 mock：error 非空、result 为空对象 → kraken24hAgoPrice 返回 null。 */
function krakenOhlcFailure(): unknown {
  return { error: ["EGeneral:Internal error"], result: {} };
}

describe("首页 24h 涨跌幅 Binance 补位", () => {
  it("Kraken OHLC 失败 + Binance 首次失败、补位重试成功 → change24h 为 Binance 真 24h 值", async () => {
    let binanceFetches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) throw new Error("paprika down");
        if (url.includes("kraken")) {
          if (url.includes("OHLC")) return jsonResponse(krakenOhlcFailure());
          // Kraken Ticker：BTC 有价，v/p 带成交量。
          return jsonResponse({
            error: [],
            result: { XXBTZUSD: { c: ["52000", "1"], v: ["100", "200"], p: ["51000", "51000"] } },
          });
        }
        if (url.includes("binance")) {
          binanceFetches += 1;
          // 前两次为 getPrices 并行问价时的 Binance 调用（api + vision 均失败）；
          // 第三次为补位重试，成功返回 priceChangePercent。
          if (binanceFetches <= 2) throw new Error("binance down");
          return jsonResponse([
            { symbol: "BTCUSDT", lastPrice: "52000", priceChangePercent: "-2.50", quoteVolume: "1000000" },
          ]);
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["bitcoin"]);
    // 价格仍来自 Kraken（单源），来源口径不变。
    expect(res.prices.bitcoin?.usd).toBe(52000);
    expect(res.sources.bitcoin).toBe("kraken");
    // 涨跌幅由 Binance 补位填入（真 24h 口径）。
    expect(res.prices.bitcoin?.change24h).toBe(-2.5);
    // Binance 共问 3 次：首次并行 2 次（api + vision）失败 + 补位 1 次成功。
    expect(binanceFetches).toBe(3);
  });

  it("Binance 补位也失败 → change24h 仍 null，不编数；价格不受影响", async () => {
    let binanceFetches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) throw new Error("paprika down");
        if (url.includes("kraken")) {
          if (url.includes("OHLC")) return jsonResponse(krakenOhlcFailure());
          return jsonResponse({
            error: [],
            result: { XETHZUSD: { c: ["3000", "1"], v: ["100", "200"], p: ["2900", "2900"] } },
          });
        }
        if (url.includes("binance")) {
          binanceFetches += 1;
          throw new Error("binance down");
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["ethereum"]);
    expect(res.prices.ethereum?.usd).toBe(3000);
    // Binance 两次（并行 + 补位）均失败，涨跌幅保持 null，前台按既有规则隐藏。
    expect(res.prices.ethereum?.change24h).toBeNull();
    expect(binanceFetches).toBe(4);
  });

  it("Kraken OHLC 成功 → 涨跌幅走 Kraken，不额外调 Binance 补位", async () => {
    let binanceFetches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) throw new Error("paprika down");
        if (url.includes("kraken")) {
          if (url.includes("OHLC")) return jsonResponse(krakenOhlcResponse("SOLUSD", 160));
          return jsonResponse({
            error: [],
            result: { SOLUSD: { c: ["150", "1"], v: ["100", "200"], p: ["148", "148"] } },
          });
        }
        if (url.includes("binance")) {
          binanceFetches += 1;
          return jsonResponse([
            { symbol: "SOLUSDT", lastPrice: "150", priceChangePercent: "-6.00", quoteVolume: "500000" },
          ]);
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["solana"]);
    expect(res.prices.solana?.usd).toBe(150);
    // Kraken OHLC 基准 160、最新价 150 → (150-160)/160 = -6.25%；
    // Binance -6.00%，两源分歧 0.25 < 3 个百分点，取均值 -6.125%。
    expect(res.prices.solana?.change24h).toBeCloseTo(-6.125, 4);
    // Binance 只在并行问价时调 1 次（api 首选 host 即成功），无补位重试。
    expect(binanceFetches).toBe(1);
  });
});
