/**
 * Explorer 高度冻结修复定向测试（2026-12-07，lane explorer-heights-fix）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存（lastKnownHeights）串扰（explorer-price-fix.test.ts
 * 同款做法）。
 * 覆盖：
 * ① capStaleExplorerHeights：新鲜保留 / 恰好 5 分钟保留 / 超 5 分钟置 null
 *    + 标 stale + fetchedAt 取组装时刻 / 有更旧回退时间时取回退时间 /
 *    无 assembledAt 按过期处理（高度置 null，2026-12-10 高度陈旧修复 ③）
 *    / 非法日期原样返回 / 区块与报价不动。
 * ② fetchExplorerHeights：成功取数带 assembledAt / 单链失败走 lastKnown
 *    回退并标 stale / 全灭不抛错、全 null（并记一行 warn）。
 * ③ fetchExplorerBlocks：首页链高度取 6 块 / 高度 null 时 blocksFailed /
 *    无首页链时空数组不失败。
 * ④ fetchExplorerHomeData 组装器：三段俱全 + heightsAssembledAt /
 *    高度全灭 + 无价时抛错（C-守卫）/ 原始高度全灭但回退补上时不抛错。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  capStaleExplorerHeights,
  EXPLORER_HEIGHTS_MAX_AGE_MS,
  type ExplorerHomeData,
} from "@/lib/explorer-home-cache";

const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

afterEach(() => {
  warnSpy.mockClear();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

const NOW = Date.parse("2026-12-07T05:00:00.000Z");
const FIVE_MIN = 5 * 60 * 1000;

function pricedResult(fetchedAt: string): NonNullable<ExplorerHomeData["prices"]> {
  return {
    prices: { bitcoin: { usd: 45000, change24h: -1.1, volume24h: 1e9 } },
    volumeScopes: {},
    source: "kraken",
    sources: { bitcoin: "kraken" },
    fetchedAt,
  };
}

function heightsFixture(assembledAt?: string, heightsFetchedAt?: string): ExplorerHomeData {
  return {
    heights: { eth: 12345678, btc: 870000 },
    heightsStale: false,
    heightsFetchedAt,
    heightsAssembledAt: assembledAt,
    blocks: [
      {
        height: 12345678,
        hash: "0xabc",
        timestamp: "2026-12-07T04:59:00.000Z",
        txCount: 100,
        producer: null,
        source: "etherscan",
        fetchedAt: "2026-12-07T04:59:30.000Z",
      },
    ],
    blocksFailed: false,
    prices: pricedResult("2026-12-07T04:59:00.000Z"),
    market: { bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } },
  };
}

describe("① capStaleExplorerHeights（Explorer 高度 5 分钟年龄上限）", () => {
  it("年龄上限常量为 5 分钟，与价格护栏同口径", () => {
    expect(EXPLORER_HEIGHTS_MAX_AGE_MS).toBe(FIVE_MIN);
  });

  it("新鲜（60 秒）→ 原样返回", () => {
    const data = heightsFixture(new Date(NOW - 60 * 1000).toISOString());
    expect(capStaleExplorerHeights(data, NOW)).toBe(data);
  });

  it("恰好 5 分钟 → 保留（边界含内）", () => {
    const data = heightsFixture(new Date(NOW - FIVE_MIN).toISOString());
    const out = capStaleExplorerHeights(data, NOW);
    expect(out).toBe(data);
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
  });

  it("超 5 分钟 1 毫秒 → 高度全 null + 标 stale + fetchedAt 取组装时刻", () => {
    const assembledAt = new Date(NOW - FIVE_MIN - 1).toISOString();
    const data = heightsFixture(assembledAt);
    const out = capStaleExplorerHeights(data, NOW);
    expect(out.heights).toEqual({ eth: null, btc: null });
    expect(out.heightsStale).toBe(true);
    expect(out.heightsFetchedAt).toBe(assembledAt);
    // 区块与报价不动（只动高度段）。
    expect(out.blocks).toBe(data.blocks);
    expect(out.prices).toBe(data.prices);
    expect(out.market).toBe(data.market);
    expect(out.blocksFailed).toBe(false);
  });

  it("超 5 分钟且已有更旧回退时间 → fetchedAt 取回退时间（更诚实）", () => {
    const assembledAt = new Date(NOW - 6 * 60 * 1000).toISOString();
    const fallbackAt = new Date(NOW - 10 * 60 * 1000).toISOString();
    const data = heightsFixture(assembledAt, fallbackAt);
    const out = capStaleExplorerHeights(data, NOW);
    expect(out.heights).toEqual({ eth: null, btc: null });
    expect(out.heightsStale).toBe(true);
    expect(out.heightsFetchedAt).toBe(fallbackAt);
  });

  it("无 heightsAssembledAt → 按过期处理：高度全 null + 标 stale（2026-12-10 高度陈旧修复 ③，收口旁路）", () => {
    const data = heightsFixture(undefined, new Date(NOW - 4 * 60 * 1000).toISOString());
    const out = capStaleExplorerHeights(data, NOW);
    expect(out.heights).toEqual({ eth: null, btc: null });
    expect(out.heightsStale).toBe(true);
    // 已有的回退时间保留（更诚实）；区块与报价不动（只动高度段）。
    expect(out.heightsFetchedAt).toBe(new Date(NOW - 4 * 60 * 1000).toISOString());
    expect(out.blocks).toBe(data.blocks);
    expect(out.prices).toBe(data.prices);
    expect(out.market).toBe(data.market);
  });

  it("非法日期 → 原样返回", () => {
    const data = heightsFixture("not-a-date");
    expect(capStaleExplorerHeights(data, NOW)).toBe(data);
  });

  it("已标 stale 但新鲜 → 原样返回（不重复处理）", () => {
    const data = heightsFixture(new Date(NOW - 60 * 1000).toISOString(), new Date(NOW - 4 * 60 * 1000).toISOString());
    data.heightsStale = true;
    expect(capStaleExplorerHeights(data, NOW)).toBe(data);
  });
});

function mockChains(state: { heights: Record<string, number | null> }) {
  vi.doMock("@/lib/chains", () => ({
    CHAIN_METAS: {
      eth: { id: "eth", coingeckoId: "ethereum", symbol: "ETH", name: "Ethereum", source: "etherscan" },
      btc: { id: "btc", coingeckoId: "bitcoin", symbol: "BTC", name: "Bitcoin", source: "blockchair" },
    },
    getLatestHeight20: async (chain: string) => state.heights[chain] ?? null,
    queryChain20: (_chain: string, _kind: string, height: string) => ({
      height: Number(height),
      hash: "0xabc",
      timestamp: "2026-12-07T00:00:00.000Z",
      txCount: 10,
      extra: { miner: "miner1" },
      fetchedAt: "2026-12-07T00:00:00.000Z",
    }),
  }));
}

function mockMarket(state: { prices: boolean }) {
  vi.doMock("@/lib/market", () => ({
    DEFAULT_REFRESH_SECONDS: 30,
    GLOBAL_SNAPSHOT_MAX_AGE_MS: 30 * 60 * 1000,
    getUnifiedMarketSnapshot: async () => ({
      items: [
        { id: "ethereum", symbol: "ETH", name: "Ethereum", price: state.prices ? 3000 : null, change24h: 1, volume24h: 1e9, volumeScope: "market", marketCap: 3e11, circulatingSupply: 1.2e8 },
        { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: state.prices ? 50000 : null, change24h: -1, volume24h: 2e9, volumeScope: "market", marketCap: 1e12, circulatingSupply: 1.9e7 },
      ],
      source: "coingecko",
      updatedAt: "2026-12-07T00:00:00.000Z",
      refreshSeconds: 30,
    }),
    projectMarketSnapshot: (snap: unknown) => snap,
  }));
}

describe("② fetchExplorerHeights（高度段单取）", () => {
  it("成功取数 → 高度俱全 + assembledAt 为刚组装的时刻 + 不标 stale", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: 12345678, btc: 870000 } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const before = Date.now();
    const out = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    const after = Date.now();
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.heightsStale).toBe(false);
    expect(out.heightsFetchedAt).toBeUndefined();
    const assembledMs = Date.parse(out.assembledAt);
    expect(assembledMs).toBeGreaterThanOrEqual(before);
    expect(assembledMs).toBeLessThanOrEqual(after);
    expect(warnSpy).not.toHaveBeenCalled();
  }, 30000);

  it("单链失败、模块内有 ≤5 分钟上次好高度 → 回退补值并标 stale", async () => {
    vi.resetModules();
    const state = { heights: { eth: 12345678, btc: 870000 } as Record<string, number | null> };
    mockChains(state);
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const first = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(first.heights).toEqual({ eth: 12345678, btc: 870000 });
    // 第二次 btc 取数失败：lastKnown 顶替，标 stale，fetchedAt 为第一次组装时刻。
    state.heights = { eth: 12345679, btc: null };
    const second = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(second.heights).toEqual({ eth: 12345679, btc: 870000 });
    expect(second.heightsStale).toBe(true);
    expect(second.heightsFetchedAt).toBe(first.assembledAt);
  }, 30000);

  it("全灭（无 lastKnown）→ 全 null、不抛错、记一行 warn", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: null, btc: null } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const out = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(out.heights).toEqual({ eth: null, btc: null });
    expect(out.heightsStale).toBe(false);
    expect(Date.parse(out.assembledAt)).not.toBeNaN();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("[explorer-heights] 2/2 heights null"));
  }, 30000);
});

describe("③ fetchExplorerBlocks（区块段单取）", () => {
  it("首页链高度可取 → 最新 6 块，高度递减", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: 12345678, btc: 870000 } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const out = await mod.fetchExplorerBlocks("eth");
    expect(out.blocks).toHaveLength(6);
    expect(out.blocks.map((b) => b.height)).toEqual([
      12345678, 12345677, 12345676, 12345675, 12345674, 12345673,
    ]);
    expect(out.blocksFailed).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
  }, 30000);

  it("首页链高度取不到 → blocks 空、blocksFailed 真、记一行 warn", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: null, btc: 870000 } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const out = await mod.fetchExplorerBlocks("eth");
    expect(out.blocks).toEqual([]);
    expect(out.blocksFailed).toBe(true);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("[explorer-blocks]"));
  }, 30000);

  it("无首页链 → 空数组、不失败", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: 12345678, btc: 870000 } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const out = await mod.fetchExplorerBlocks(null);
    expect(out.blocks).toEqual([]);
    expect(out.blocksFailed).toBe(false);
  }, 30000);
});

describe("④ fetchExplorerHomeData 组装器（三段并行 + C-守卫）", () => {
  it("三段俱全 → 高度/区块/报价俱全 + heightsAssembledAt 已记", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: 12345678, btc: 870000 } });
    mockMarket({ prices: true });
    const mod = await import("@/lib/explorer-home-cache");
    const out = await mod.fetchExplorerHomeData("eth", ["eth", "btc"]);
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.blocks).toHaveLength(6);
    expect(out.prices?.prices.ethereum?.usd).toBe(3000);
    expect(out.prices?.prices.bitcoin?.usd).toBe(50000);
    expect(Date.parse(out.heightsAssembledAt ?? "")).not.toBeNaN();
  }, 30000);

  it("高度全灭 + 无价 → 抛错（C-守卫，组装器口径不变）", async () => {
    vi.resetModules();
    mockChains({ heights: { eth: null, btc: null } });
    mockMarket({ prices: false });
    const mod = await import("@/lib/explorer-home-cache");
    await expect(mod.fetchExplorerHomeData("eth", ["eth", "btc"])).rejects.toThrow(
      "all upstreams failed",
    );
  }, 30000);

  it("原始高度全灭但回退补上 ≥1 链 + 无价 → 不抛错，返回回退高度", async () => {
    vi.resetModules();
    const chainState = { heights: { eth: 12345678, btc: 870000 } as Record<string, number | null> };
    const marketState = { prices: true };
    mockChains(chainState);
    mockMarket(marketState);
    const mod = await import("@/lib/explorer-home-cache");
    const first = await mod.fetchExplorerHomeData("eth", ["eth", "btc"]);
    expect(first.heights).toEqual({ eth: 12345678, btc: 870000 });
    // 第二次：高度全灭、报价全灭——回退补上两链高度，不走错误页。
    chainState.heights = { eth: null, btc: null };
    marketState.prices = false;
    const second = await mod.fetchExplorerHomeData("eth", ["eth", "btc"]);
    expect(second.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(second.heightsStale).toBe(true);
    expect(second.prices).toBeNull();
  }, 30000);
});
