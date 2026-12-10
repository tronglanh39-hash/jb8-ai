/**
 * Explorer 高度单调性校验定向测试（2026-12-10 高度陈旧修复 lane）。
 *
 * 背景：2026-12-10 诊断（只读 lane 30ba9775）证实服务端缓存把旧高度发给
 * 浏览器——BTC 三源 Promise.any 竞速先胜者为准，上游返回一年前的数字也会
 * 被原样接受并写入缓存；两次浏览器读数 ETH 甚至从 24,050,512 降到
 * 24,032,123。修复：新高度低于该链上次确认高度即判脏，置 null 显示“暂无”。
 *
 * 覆盖：
 * ① rejectRegressedHeights（纯函数）：低于判脏 / 等于放行 / 高于放行 /
 *    取不到（null）不判脏 / 无 lastKnown 不判脏 / 多链只判脏倒退链。
 * ② applyStaleHeights skipFallback：判脏链不参与回退（仍为 null），
 *    未判脏的失败链照常回退。
 * ③ fetchExplorerHeights 接线（fetch 全 mock，不访问真实网络；每个用例
 *    vi.resetModules 后动态 import，避免模块级 lastKnownHeights 串扰）：
 *    第二次取到更低高度 → 该链 null + 记 regressed warn，且 lastKnown
 *    不被旧值污染（随后取数失败仍回退到上次好值）；等于上次高度放行。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  applyStaleHeights,
  rejectRegressedHeights,
} from "@/lib/explorer-home-cache";

const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
vi.spyOn(console, "info").mockImplementation(() => {});

afterEach(() => {
  warnSpy.mockClear();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

type Known = Map<string, { height: number; fetchedAt: string }>;

function known(entries: Array<[string, number, number]>): Known {
  return new Map(entries.map(([id, height, fetchedMs]) => [id, { height, fetchedAt: iso(fetchedMs) }]));
}

describe("① rejectRegressedHeights：高度单调性校验", () => {
  it("新高度低于上次确认高度 → 判脏置 null，rejected 记下该链", () => {
    const out = rejectRegressedHeights(
      { eth: 24032123, btc: 979546 },
      known([
        ["eth", 26599793, NOW - 60 * 1000],
        ["btc", 979545, NOW - 60 * 1000],
      ]),
    );
    expect(out.heights).toEqual({ eth: null, btc: 979546 });
    expect(out.rejected).toEqual(["eth"]);
  });

  it("等于上次高度 → 放行（慢链两次取样间可能不出块）", () => {
    const out = rejectRegressedHeights(
      { eth: 26599793 },
      known([["eth", 26599793, NOW - 60 * 1000]]),
    );
    expect(out.heights).toEqual({ eth: 26599793 });
    expect(out.rejected).toEqual([]);
  });

  it("高于上次高度 → 放行", () => {
    const out = rejectRegressedHeights(
      { eth: 26599794 },
      known([["eth", 26599793, NOW - 60 * 1000]]),
    );
    expect(out.heights).toEqual({ eth: 26599794 });
    expect(out.rejected).toEqual([]);
  });

  it("取不到（null）→ 不判脏，交给 stale 回退处理", () => {
    const out = rejectRegressedHeights(
      { eth: null },
      known([["eth", 26599793, NOW - 60 * 1000]]),
    );
    expect(out.heights).toEqual({ eth: null });
    expect(out.rejected).toEqual([]);
  });

  it("无 lastKnown 记录（冷 isolate）→ 不判脏（校验不生效是已知边界）", () => {
    const out = rejectRegressedHeights({ eth: 24032123 }, new Map());
    expect(out.heights).toEqual({ eth: 24032123 });
    expect(out.rejected).toEqual([]);
  });

  it("多链只判脏倒退链，其余原样", () => {
    const out = rejectRegressedHeights(
      { eth: 24032123, btc: 979546, solana: 479799383 },
      known([
        ["eth", 26599793, NOW - 60 * 1000],
        ["btc", 979545, NOW - 60 * 1000],
        ["solana", 479798681, NOW - 60 * 1000],
      ]),
    );
    expect(out.heights).toEqual({ eth: null, btc: 979546, solana: 479799383 });
    expect(out.rejected).toEqual(["eth"]);
  });
});

describe("② applyStaleHeights skipFallback：判脏链不参与回退", () => {
  it("判脏链即使有 ≤5 分钟旧值也仍为 null；未判脏的失败链照常回退", () => {
    const out = applyStaleHeights(
      { eth: null, solana: null },
      known([
        ["eth", 26599793, NOW - 60 * 1000],
        ["solana", 479798681, NOW - 60 * 1000],
      ]),
      NOW,
      new Set(["eth"]),
    );
    expect(out.heights).toEqual({ eth: null, solana: 479798681 });
    expect(out.heightsStale).toBe(true);
    expect(out.heightsFetchedAt).toBe(iso(NOW - 60 * 1000));
  });

  it("不传 skipFallback 时旧行为不变（单链失败回退）", () => {
    const out = applyStaleHeights(
      { eth: null },
      known([["eth", 26599793, NOW - 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 26599793 });
    expect(out.heightsStale).toBe(true);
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
      timestamp: "2026-12-10T00:00:00.000Z",
      txCount: 10,
      extra: { miner: "miner1" },
      fetchedAt: "2026-12-10T00:00:00.000Z",
    }),
  }));
}

function mockMarket() {
  vi.doMock("@/lib/market", () => ({
    DEFAULT_REFRESH_SECONDS: 30,
    GLOBAL_SNAPSHOT_MAX_AGE_MS: 30 * 60 * 1000,
    getUnifiedMarketSnapshot: async () => ({
      items: [],
      source: "coingecko",
      updatedAt: "2026-12-10T00:00:00.000Z",
      refreshSeconds: 30,
    }),
    projectMarketSnapshot: (snap: unknown) => snap,
  }));
}

describe("③ fetchExplorerHeights 接线：倒退高度不进缓存、不污染 lastKnown", () => {
  it("第二次取到更低高度 → 该链 null + 记 regressed warn；随后取数失败仍回退到上次好值", async () => {
    vi.resetModules();
    const state = { heights: { eth: 26599793, btc: 979546 } as Record<string, number | null> };
    mockChains(state);
    mockMarket();
    const mod = await import("@/lib/explorer-home-cache");
    const first = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(first.heights).toEqual({ eth: 26599793, btc: 979546 });
    // 第二次：eth 倒退到一年前的值（诊断实测的 24,032,123），btc 正常推进。
    state.heights = { eth: 24032123, btc: 979547 };
    const second = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(second.heights).toEqual({ eth: null, btc: 979547 });
    expect(second.heightsStale).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("regressed heights rejected"));
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("eth=24032123<26599793"));
    // 第三次：eth 取数失败——lastKnown 仍是第一次的好值 26599793（未被旧值污染），回退补上。
    state.heights = { eth: null, btc: 979548 };
    const third = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(third.heights).toEqual({ eth: 26599793, btc: 979548 });
    expect(third.heightsStale).toBe(true);
  }, 30000);

  it("等于上次高度 → 放行，不记 regressed warn", async () => {
    vi.resetModules();
    const state = { heights: { eth: 26599793, btc: 979546 } as Record<string, number | null> };
    mockChains(state);
    mockMarket();
    const mod = await import("@/lib/explorer-home-cache");
    await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    warnSpy.mockClear();
    const second = await mod.fetchExplorerHeights("eth", ["eth", "btc"]);
    expect(second.heights).toEqual({ eth: 26599793, btc: 979546 });
    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("regressed heights rejected"));
  }, 30000);
});
