/**
 * 行情全局兜底跟进定向测试（2026-12-05，残留缺口 ①② + 裸路径推广）。
 * fetch 全 mock，不访问真实网络；R2 用内存桶注入（__setMarketSnapshotBucketForTest）；
 * 每个用例 vi.resetModules 后动态 import，避免服务端内存缓存串扰。
 * 覆盖：① 好快照新鲜组装时写 R2（仅统一清单），失败路径读 R2 出旧价 + stale；
 * ② capStaleExplorerPrices 服务时重标（见 tests/explorer-home-cache.test.ts）；
 * ③ 裸路径推广（见 tests/market-unify.test.ts E 节）。
 */
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import type { MarketSnapshotBucket } from "@/lib/market-global-snapshot";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...extraHeaders },
  });
}

/** 内存 R2 桶：put/get + 记录写入的键。 */
function memoryBucket() {
  const store = new Map<string, string>();
  const puts: string[] = [];
  const bucket: MarketSnapshotBucket = {
    put: async (key, value) => {
      puts.push(key);
      store.set(
        key,
        typeof value === "string" ? value : new TextDecoder().decode(value as ArrayBuffer),
      );
    },
    get: async (key) => {
      const v = store.get(key);
      if (v === undefined) return null;
      return {
        arrayBuffer: async () => new TextEncoder().encode(v).buffer as ArrayBuffer,
        text: async () => v,
      };
    },
  };
  return { store, puts, bucket };
}

/** 统一清单 23 币的 CoinGecko 行：每个 id 一个 distinct 价格。 */
function geckoRowsFor(ids: string[]) {
  return ids.map((id, i) => ({
    id,
    current_price: 1000 + i,
    price_change_percentage_24h: 1,
    total_volume: 100 + i,
    market_cap: 1000000 + i,
    circulating_supply: 1000 + i,
    sparkline_in_7d: { price: [1, 2] },
  }));
}

/** 按统一清单造一份好快照 JSON（可改 updatedAt / 价格）。 */
function unifiedSnapshotJson(updatedAt: string, priceBase = 1000) {
  return JSON.stringify({
    items: [
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: priceBase, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      { id: "ethereum", symbol: "ETH", name: "Ethereum", price: priceBase + 1, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      { id: "solana", symbol: "SOL", name: "Solana", price: priceBase + 2, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      { id: "tron", symbol: "TRX", name: "TRON", price: priceBase + 3, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      { id: "binancecoin", symbol: "BNB", name: "BNB", price: priceBase + 4, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      { id: "the-open-network", symbol: "TON", name: "Toncoin", price: priceBase + 5, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
    ],
    source: "coingecko",
    updatedAt,
    refreshSeconds: 30,
    sources: { bitcoin: "coingecko" },
  });
}

async function loadModules() {
  const globalSnap = await import("@/lib/market-global-snapshot");
  const market = await import("@/lib/market");
  return { globalSnap, market };
}

describe("R2 全局兜底写（2026-12-05）", () => {
  // 首个用例承担本文件首次动态 import 重行情模块图的耗时（负载高时可超
  // 默认 5 秒），放宽超时；不是产品慢（后续用例均在 1 秒内）。
  it("统一快照新鲜组装成功时写 R2（键为 jb8-app/market-snapshot/latest.json）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(market.UNIFIED_COINS.map((c) => c.id)));
        }
        throw new Error("network down");
      }),
    );
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.every((c) => c.price !== null)).toBe(true);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    expect(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY).toBe("jb8-app/market-snapshot/latest.json");
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
  }, 30000);

  it("非统一清单新鲜组装成功时不写 R2", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse([
            { id: "pepe", current_price: 0.001, price_change_percentage_24h: 1, total_volume: 1 },
          ]);
        }
        throw new Error("network down");
      }),
    );
    const snap = await market.getMarketSnapshotForCoins([
      { id: "pepe", symbol: "PEPE", name: "Pepe" },
    ]);
    expect(snap.items[0].price).toBe(0.001);
    expect(puts).toEqual([]);
  });

  it("边缘/内存命中时不写 R2（只在新鲜组装时写）", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal("caches", {
      default: {
        match: async () =>
          new Response(unifiedSnapshotJson(new Date().toISOString()), {
            headers: { "content-type": "application/json" },
          }),
        put: async () => {},
      },
    });
    const fetchFn = vi.fn(async () => {
      throw new Error("must not fetch");
    });
    vi.stubGlobal("fetch", fetchFn);
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(snap.items[0].price).toBe(1000);
    expect(puts).toEqual([]);
  });

  it("R2 写失败不影响本次返回（best-effort）", async () => {
    const { globalSnap, market } = await loadModules();
    const failingBucket: MarketSnapshotBucket = {
      put: async () => {
        throw new Error("r2 down");
      },
      get: async () => null,
    };
    globalSnap.__setMarketSnapshotBucketForTest(failingBucket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(market.UNIFIED_COINS.map((c) => c.id)));
        }
        throw new Error("network down");
      }),
    );
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items[0].price).toBe(1000);
  });

  it("退化统一组装（仅 BTC 有价）不写 R2，不覆盖上次好快照", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(["bitcoin"]));
        }
        throw new Error("network down");
      }),
    );
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(snap.items.filter((c) => c.price !== null).length).toBe(1);
    expect(puts).toEqual([]);
  });

  it("默认 6 币全有价、其余缺价时仍写 R2（首页兜底够用）", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(market.DEFAULT_COINS.map((c) => c.id)));
        }
        throw new Error("network down");
      }),
    );
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(6);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
  });
});

describe("R2 全局兜底读（2026-12-05）", () => {
  beforeEach(() => {
    // 上游全灭：CoinGecko 403、引擎各源抛错。
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
  });

  it("上游全灭且内存无好快照时，读 R2 出旧价 + stale，updatedAt 保持原快照时间", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const at = new Date(Date.now() - 120_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, unifiedSnapshotJson(at));
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items).toHaveLength(6);
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(snap.stale).toBe(true);
    expect(snap.updatedAt).toBe(at);
  });

  it("R2 快照超 30 分钟不复用，返回空快照（兜底第二轮复用窗 5 分钟 → 30 分钟）", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const at = new Date(Date.now() - 31 * 60_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, unifiedSnapshotJson(at));
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items.every((c) => c.price === null)).toBe(true);
    expect(snap.source).toBe("none");
  });

  it("R2 快照 6 分钟旧仍复用（30 分钟窗内）", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const at = new Date(Date.now() - 6 * 60_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, unifiedSnapshotJson(at));
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(snap.stale).toBe(true);
    expect(snap.updatedAt).toBe(at);
  });

  it("R2 快照全无价不复用，返回空快照", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const empty = JSON.parse(unifiedSnapshotJson(new Date().toISOString())) as {
      items: { price: number | null }[];
    };
    for (const item of empty.items) item.price = null;
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, JSON.stringify(empty));
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items.every((c) => c.price === null)).toBe(true);
    expect(snap.source).toBe("none");
  });

  it("R2 存的形状非法（垃圾 JSON / 缺字段）时忽略，不抛错，返回空快照", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, "not json at all");
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items.every((c) => c.price === null)).toBe(true);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      JSON.stringify({ items: "nope", updatedAt: new Date().toISOString() }),
    );
    const snap2 = await market.getMarketSnapshot(false);
    expect(snap2.items.every((c) => c.price === null)).toBe(true);
  });

  it("非统一子集清单不读 R2（投影无意义）", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      unifiedSnapshotJson(new Date().toISOString()),
    );
    const snap = await market.getMarketSnapshotForCoins([
      { id: "pepe", symbol: "PEPE", name: "Pepe" },
    ]);
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0].price).toBeNull();
    expect(snap.source).toBe("none");
  });

  it("R2 读失败（get 抛错）不影响本次返回", async () => {
    const { globalSnap, market } = await loadModules();
    const failingBucket: MarketSnapshotBucket = {
      put: async () => {},
      get: async () => {
        throw new Error("r2 down");
      },
    };
    globalSnap.__setMarketSnapshotBucketForTest(failingBucket);
    const snap = await market.getMarketSnapshot(false);
    expect(snap.items.every((c) => c.price === null)).toBe(true);
    expect(snap.source).toBe("none");
  });

  it("10 秒竞速超时时同样读 R2 兜底（边缘缓存挂起、内存无好快照）", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const at = new Date(Date.now() - 60_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, unifiedSnapshotJson(at));
    // 边缘缓存 match 永不 resolve：live 函数挂起，10 秒竞速超时走兜底。
    vi.stubGlobal("caches", {
      default: {
        match: async () => new Promise<Response>(() => {}),
        put: async () => {},
      },
    });
    vi.useFakeTimers();
    try {
      const pending = market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
      await vi.advanceTimersByTimeAsync(10_000);
      const snap = await pending;
      expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
      expect(snap.stale).toBe(true);
      expect(snap.updatedAt).toBe(at);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("isUnifiedCoins（2026-12-05）", () => {
  it("恰为统一清单（顺序打乱）→ 真；少一币 / 多一币 / 空 → 假", async () => {
    const { market } = await loadModules();
    const shuffled = [...market.UNIFIED_COINS].reverse();
    expect(market.isUnifiedCoins(shuffled)).toBe(true);
    expect(market.isUnifiedCoins(market.UNIFIED_COINS.slice(1))).toBe(false);
    expect(
      market.isUnifiedCoins([...market.UNIFIED_COINS, { id: "pepe", symbol: "PEPE", name: "Pepe" }]),
    ).toBe(false);
    expect(market.isUnifiedCoins([])).toBe(false);
    expect(market.isUnifiedCoins(market.DEFAULT_COINS)).toBe(false);
  });
});
