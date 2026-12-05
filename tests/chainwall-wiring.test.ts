/**
 * ChainWall 接线 lane（2026-12-02）：市值/流通量经唯一数据源
 * getMarketSnapshotForCoins（CoinGecko /coins/markets 原生 market_cap /
 * circulating_supply）进 ChainWall；引擎兜底无此字段时保持 null，绝不编造。
 * fetch 全 mock，不访问真实网络。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function loadMarket() {
  const m = await import("@/lib/market");
  return m.getMarketSnapshotForCoins;
}

const marketsRow = (overrides: Record<string, unknown> = {}) => ({
  id: "bitcoin",
  current_price: 97432.5,
  price_change_percentage_24h: 2.34,
  total_volume: 85000000000,
  market_cap: 1920000000000,
  circulating_supply: 19700000,
  sparkline_in_7d: { price: [1, 2, 3] },
  ...overrides,
});

describe("ChainWall 接线：市值/流通量映射", () => {
  it("主路 /coins/markets 的 market_cap / circulating_supply 直接映射", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) return jsonResponse([marketsRow()]);
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    ]);
    expect(snap.source).toBe("coingecko");
    expect(snap.items[0]?.marketCap).toBe(1920000000000);
    expect(snap.items[0]?.circulatingSupply).toBe(19700000);
    // 既有字段不受影响
    expect(snap.items[0]?.price).toBe(97432.5);
    expect(snap.items[0]?.volume24h).toBe(85000000000);
  });

  it("CoinGecko 行缺失市值/流通量字段时为 null（不编数）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets"))
          return jsonResponse([marketsRow({ market_cap: null, circulating_supply: null })]);
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    ]);
    expect(snap.items[0]?.marketCap).toBeNull();
    expect(snap.items[0]?.circulatingSupply).toBeNull();
    expect(snap.items[0]?.price).toBe(97432.5);
  });

  it("引擎兜底（CoinGecko 不可用）时市值/流通量为 null，价格仍可取", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("binance")) {
          return jsonResponse([{ symbol: "BTCUSDT", lastPrice: "97000", priceChangePercent: "2.0", quoteVolume: "1370000000" }]);
        }
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    ]);
    expect(snap.items[0]?.price).toBeCloseTo(97000);
    // 备源无市值/流通量字段：保持 null，前台按既有规则隐藏/显示“不支持”。
    expect(snap.items[0]?.marketCap).toBeNull();
    expect(snap.items[0]?.circulatingSupply).toBeNull();
  });
});
