/**
 * 浏览器页价格缺失修复定向测试（2026-12-05，修复 lane a1627569）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存串扰。
 * 覆盖：
 * ① refetchWhenPricesNull：缓存条目 prices 为 null 时直取一次（有价即用 /
 *    仍无价原样返回 / 直取抛错原样返回 / 已有价不直取）。
 * ② 引擎快照 updatedAt 取 PriceResult.fetchedAt 而非组装时刻（假时钟：
 *    引擎取数在 T0、组装在 T0+5s，快照 updatedAt 须为 T0）。
 * ③ PAPRIKA_IDS 含 the-open-network：CoinGecko 403、Kraken/Binance 全败时，
 *    TON 仍经 CoinPaprika 出价（非猜测 ID：2026-12-05 三源同分钟交叉核对，
 *    Kraken $0.7260 / CoinGecko $0.723612 / Paprika $0.724203）。
 */
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import {
  refetchWhenPricesNull,
  type ExplorerHomeData,
} from "@/lib/explorer-home-cache";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function explorerFixture(prices: ExplorerHomeData["prices"]): ExplorerHomeData {
  return {
    heights: { ethereum: 12345678, bitcoin: 870000 },
    blocks: [],
    blocksFailed: false,
    prices,
    market: { bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } },
  };
}

function pricedResult(fetchedAt: string): NonNullable<ExplorerHomeData["prices"]> {
  return {
    prices: { bitcoin: { usd: 45000, change24h: -1.1, volume24h: 1e9 } },
    volumeScopes: {},
    source: "kraken",
    sources: { bitcoin: "kraken" },
    fetchedAt,
  };
}

describe("① refetchWhenPricesNull（空价条目直取）", () => {
  it("缓存已有价 → 不直取，原样返回", async () => {
    const cached = explorerFixture(pricedResult("2026-12-05T10:00:00.000Z"));
    const refetch = vi.fn(async () => explorerFixture(null));
    const out = await refetchWhenPricesNull(cached, refetch);
    expect(out).toBe(cached);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("缓存空价、直取有价 → 用直取结果", async () => {
    const cached = explorerFixture(null);
    const fresh = explorerFixture(pricedResult("2026-12-05T10:00:30.000Z"));
    const out = await refetchWhenPricesNull(cached, async () => fresh);
    expect(out).toBe(fresh);
    expect(out.prices?.prices.bitcoin?.usd).toBe(45000);
  });

  it("缓存空价、直取仍无价 → 原样返回缓存条目", async () => {
    const cached = explorerFixture(null);
    const out = await refetchWhenPricesNull(cached, async () => explorerFixture(null));
    expect(out).toBe(cached);
    expect(out.prices).toBeNull();
  });

  it("直取抛错（全上游失败）→ 原样返回缓存条目，不抛错", async () => {
    const cached = explorerFixture(null);
    const out = await refetchWhenPricesNull(cached, async () => {
      throw new Error("explorer home: all upstreams failed (no heights and no prices)");
    });
    expect(out).toBe(cached);
    expect(out.prices).toBeNull();
  });
});

describe("② 引擎快照 updatedAt 取 PriceResult.fetchedAt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z"));
  });

  it("CoinGecko 主路失败、引擎出价时，updatedAt 为引擎取数时间 T0 而非组装时刻 T0+5s", async () => {
    const market = await import("@/lib/market");
    // 假时钟推进：第一次命中 Paprika 取数时把时钟拨到 T0+5s，模拟“引擎取数
    // 在 T0、组装完成在 T0+5s”。只拨 5 秒，不触发 10 秒总超时竞速。
    let advanced = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          throw new Error("coingecko down");
        }
        if (url.includes("api.coinpaprika.com/v1/tickers/")) {
          if (!advanced) {
            advanced = true;
            vi.advanceTimersByTime(5000);
          }
          const id = url.split("/").pop() ?? "";
          return jsonResponse({
            id,
            quotes: { USD: { price: 100, percent_change_24h: 1, volume_24h: 1000 } },
          });
        }
        throw new Error("upstream down");
      }),
    );
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS);
    expect(snap.source).toBe("coinpaprika");
    expect(snap.items.every((c) => c.price !== null)).toBe(true);
    // 未修复时 updatedAt 为组装时刻 T0+5s；修复后为引擎取数时间 T0。
    expect(snap.updatedAt).toBe("2026-12-05T10:00:00.000Z");
    expect(advanced).toBe(true);
  }, 30000);
});

describe("③ TON 经 CoinPaprika 出价（PAPRIKA_IDS 含 the-open-network）", () => {
  it("CoinGecko/Kraken/Binance 全败时，TON 仍由 Paprika 出价 $0.7242", async () => {
    const price = await import("@/lib/chains/price");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "https://api.coinpaprika.com/v1/tickers/toncoin-the-open-network") {
          return jsonResponse({
            id: "toncoin-the-open-network",
            quotes: { USD: { price: 0.7242, percent_change_24h: -1.5, volume_24h: 70000000 } },
          });
        }
        throw new Error("upstream down");
      }),
    );
    const res = await price.getPrices(["the-open-network"]);
    expect(res.prices["the-open-network"]?.usd).toBe(0.7242);
    expect(res.sources["the-open-network"]).toBe("coinpaprika");
    expect(res.source).toBe("coinpaprika");
  });

  it("TON 与 BTC 同批取价时，TON 走 Paprika、BTC 走 Paprika，中位数口径不变", async () => {
    const price = await import("@/lib/chains/price");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("api.coinpaprika.com/v1/tickers/")) {
          const paprikaId = url.split("/").pop() ?? "";
          const quotes: Record<string, number> = {
            "btc-bitcoin": 45000,
            "toncoin-the-open-network": 0.7242,
          };
          return jsonResponse({
            id: paprikaId,
            quotes: { USD: { price: quotes[paprikaId] ?? 0, percent_change_24h: 1, volume_24h: 1000 } },
          });
        }
        throw new Error("upstream down");
      }),
    );
    const res = await price.getPrices(["bitcoin", "the-open-network"]);
    expect(res.prices.bitcoin?.usd).toBe(45000);
    expect(res.prices["the-open-network"]?.usd).toBe(0.7242);
  });
});
