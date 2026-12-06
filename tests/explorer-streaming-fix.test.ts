/**
 * Explorer 流式渲染修复定向测试（2026-12-07，lane explorer-streaming-fix）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存串扰（explorer-price-fix.test.ts 同款做法）。
 * 覆盖：
 * ① refetchPricesOnly：空价时只重取报价段——已有价不重取 / 空价+重取有价
 *    合并回缓存条目（高度/区块沿用缓存值）/ 空价+重取仍无价返回缓存 /
 *    重取抛错返回缓存。
 * ② fetchExplorerPrices：报价段单取——CoinGecko markets 成功出价 /
 *    全上游失败时 prices null、market 全 null，不抛错。
 * ③ fetchExplorerHomeData 并行性：报价 fetch 在高度未完成前已启动
 *    （doMock chains/market + deferred 高度，断言调用顺序而非计时阈值）；
 *    高度到后高度/报价/区块俱全。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  refetchPricesOnly,
  type ExplorerHomeData,
} from "@/lib/explorer-home-cache";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function explorerFixture(prices: ExplorerHomeData["prices"]): ExplorerHomeData {
  return {
    heights: { eth: 12345678, btc: 870000 },
    blocks: [
      {
        height: 12345678,
        hash: "0xabc",
        timestamp: "2026-12-07T00:00:00.000Z",
        txCount: 100,
        producer: null,
        source: "etherscan",
        fetchedAt: "2026-12-07T00:00:00.000Z",
      },
    ],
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

describe("① refetchPricesOnly（空价只重取报价段）", () => {
  it("缓存已有价 → 不重取，原样返回", async () => {
    const cached = explorerFixture(pricedResult("2026-12-07T00:00:00.000Z"));
    const refetch = vi.fn(async () => ({
      prices: pricedResult("2026-12-07T00:00:30.000Z"),
      market: {},
    }));
    const out = await refetchPricesOnly(cached, refetch);
    expect(out).toBe(cached);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("缓存空价、重取有价 → 只合并 prices + market，高度/区块沿用缓存值", async () => {
    const cached = explorerFixture(null);
    const freshPrices = pricedResult("2026-12-07T00:00:30.000Z");
    const out = await refetchPricesOnly(cached, async () => ({
      prices: freshPrices,
      market: { bitcoin: { marketCap: 2e12, circulatingSupply: 19.5e6 } },
    }));
    expect(out.prices).toBe(freshPrices);
    expect(out.market).toEqual({ bitcoin: { marketCap: 2e12, circulatingSupply: 19.5e6 } });
    // 高度/区块不被重取覆盖：沿用缓存条目（完整直取会重做这两段，本函数不做）。
    expect(out.heights).toBe(cached.heights);
    expect(out.blocks).toBe(cached.blocks);
    expect(out.blocksFailed).toBe(false);
  });

  it("缓存空价、重取仍无价 → 原样返回缓存条目", async () => {
    const cached = explorerFixture(null);
    const out = await refetchPricesOnly(cached, async () => ({ prices: null, market: {} }));
    expect(out).toBe(cached);
    expect(out.prices).toBeNull();
  });

  it("重取抛错 → 原样返回缓存条目，不抛错", async () => {
    const cached = explorerFixture(null);
    const out = await refetchPricesOnly(cached, async () => {
      throw new Error("upstream down");
    });
    expect(out).toBe(cached);
    expect(out.prices).toBeNull();
  });
});

describe("② fetchExplorerPrices（报价段单取）", () => {
  function marketsStub(): (url: unknown) => Promise<Response> {
    return async (url: unknown) => {
      const u = String(url);
      if (u.includes("coins/markets")) {
        const ids = new URL(u).searchParams.get("ids")?.split(",") ?? [];
        const entries = ids.map((id, i) => ({
          id,
          current_price: 100 + i,
          price_change_percentage_24h: 1.5,
          total_volume: 1000 + i,
          market_cap: 100000 + i,
          circulating_supply: 1000 + i,
          sparkline_in_7d: { price: [100 + i, 101 + i] },
        }));
        return new Response(JSON.stringify(entries), {
          status: 200,
          headers: { "content-type": "application/json", date: new Date().toISOString() },
        });
      }
      throw new Error("upstream down");
    };
  }

  it("CoinGecko markets 成功 → prices 非空、market 有市值/流通量", async () => {
    vi.stubGlobal("fetch", vi.fn(marketsStub()));
    const mod = await import("@/lib/explorer-home-cache");
    const { prices, market } = await mod.fetchExplorerPrices(["eth", "btc"]);
    expect(prices).not.toBeNull();
    expect(prices?.prices.ethereum?.usd).toBeGreaterThan(0);
    expect(prices?.prices.bitcoin?.usd).toBeGreaterThan(0);
    expect(market.ethereum?.marketCap).toBeGreaterThan(0);
    expect(market.bitcoin?.circulatingSupply).toBeGreaterThan(0);
  }, 30000);

  it("全上游失败 → prices null、market 全 null，不抛错", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("upstream down");
      }),
    );
    const mod = await import("@/lib/explorer-home-cache");
    const { prices, market } = await mod.fetchExplorerPrices(["eth", "btc"]);
    expect(prices).toBeNull();
    expect(market.ethereum).toEqual({ marketCap: null, circulatingSupply: null });
    expect(market.bitcoin).toEqual({ marketCap: null, circulatingSupply: null });
  }, 30000);
});

describe("③ fetchExplorerHomeData 高度段与报价段并行", () => {
  it("报价 fetch 在高度未完成前已启动；高度到后高度/报价/区块俱全", async () => {
    vi.resetModules();
    const state = {
      heightsCalls: [] as string[],
      pricesCalls: 0,
      releaseHeights: null as ((h: Record<string, number>) => void) | null,
    };
    const heightsPromise = new Promise<Record<string, number>>((resolve) => {
      state.releaseHeights = resolve;
    });
    vi.doMock("@/lib/chains", () => ({
      CHAIN_METAS: {
        eth: { id: "eth", coingeckoId: "ethereum", symbol: "ETH", name: "Ethereum", source: "etherscan" },
        btc: { id: "btc", coingeckoId: "bitcoin", symbol: "BTC", name: "Bitcoin", source: "blockchair" },
      },
      getLatestHeight20: (chain: string) => {
        state.heightsCalls.push(chain);
        return heightsPromise.then((h) => h[chain] ?? null);
      },
      queryChain20: (_chain: string, _kind: string, height: string) => ({
        height: Number(height),
        hash: "0xabc",
        timestamp: "2026-12-07T00:00:00.000Z",
        txCount: 10,
        extra: { miner: "miner1" },
        fetchedAt: "2026-12-07T00:00:00.000Z",
      }),
    }));
    vi.doMock("@/lib/market", () => ({
      DEFAULT_REFRESH_SECONDS: 30,
      GLOBAL_SNAPSHOT_MAX_AGE_MS: 30 * 60 * 1000,
      getUnifiedMarketSnapshot: async () => {
        state.pricesCalls += 1;
        return {
          items: [
            { id: "ethereum", symbol: "ETH", name: "Ethereum", price: 3000, change24h: 1, volume24h: 1e9, volumeScope: "market", marketCap: 3e11, circulatingSupply: 1.2e8 },
            { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: 50000, change24h: -1, volume24h: 2e9, volumeScope: "market", marketCap: 1e12, circulatingSupply: 1.9e7 },
          ],
          source: "coingecko",
          updatedAt: "2026-12-07T00:00:00.000Z",
          refreshSeconds: 30,
        };
      },
      projectMarketSnapshot: (snap: unknown) => snap,
    }));
    const mod = await import("@/lib/explorer-home-cache");
    const p = mod.fetchExplorerHomeData("eth", ["eth", "btc"]);
    // 让微任务推进：高度仍挂起（未 release），报价段应已启动。
    await new Promise((r) => setTimeout(r, 50));
    expect(state.heightsCalls).toEqual(expect.arrayContaining(["eth", "btc"]));
    expect(state.pricesCalls).toBe(1);
    state.releaseHeights!({ eth: 12345678, btc: 870000 });
    const out = await p;
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.prices?.prices.ethereum?.usd).toBe(3000);
    expect(out.prices?.prices.bitcoin?.usd).toBe(50000);
    expect(out.blocks).toHaveLength(6);
    expect(out.blocksFailed).toBe(false);
  }, 30000);
});
