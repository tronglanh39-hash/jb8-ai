/**
 * 行情兜底第二轮跟进定向测试（2026-12-05，CTO 五项裁决）。
 * fetch 全 mock，不访问真实网络；R2 用内存桶注入（__setMarketSnapshotBucketForTest）；
 * 每个用例 vi.resetModules 后动态 import，避免服务端内存缓存串扰。
 * 覆盖：① R2 复用窗 30 分钟（6 分钟旧复用、31 分钟旧拒绝——窗用例另见
 * tests/market-fallback.test.ts 已更新的同名用例）；② 写门限 ≥5/6 默认币 +
 * 不差于存量才覆盖（2026-12-05 价格同一性守卫：同数且价格逐项相同时不覆盖，见 tests/market-identity-guard.test.ts）；③ 逐币补旧价（部分相位补缺价币、标 stale、updatedAt
 * 取 R2 时间、补过的快照不写回 R2）；④ PriceBoard stale 标记渲染见
 * tests/market-board.test.ts。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import type { MarketSnapshotBucket } from "@/lib/market-global-snapshot";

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

/** 内存 R2 桶：put/get + 记录写入的键与内容。 */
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

/** 按统一清单造一份 R2 快照 JSON（6 默认币，可改 updatedAt / 价格 / 缺价币）。 */
function storedSnapshotJson(
  updatedAt: string,
  opts: { priceBase?: number; missing?: string[] } = {},
) {
  const priceBase = opts.priceBase ?? 1000;
  const missing = new Set(opts.missing ?? []);
  const defs = [
    { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    { id: "ethereum", symbol: "ETH", name: "Ethereum" },
    { id: "solana", symbol: "SOL", name: "Solana" },
    { id: "tron", symbol: "TRX", name: "TRON" },
    { id: "binancecoin", symbol: "BNB", name: "BNB" },
    { id: "the-open-network", symbol: "TON", name: "Toncoin" },
  ];
  return JSON.stringify({
    items: defs.map((d, i) => ({
      ...d,
      price: missing.has(d.id) ? null : priceBase + i,
      change24h: 1,
      volume24h: 100,
      volumeScope: "market",
      marketCap: 1,
      circulatingSupply: 1,
      sparkline: [],
    })),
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

/** CoinGecko 只回指定默认币种的行、其余源全灭的 fetch mock。 */
function fetchWithGeckoDefaults(ids: string[]) {
  return vi.fn(async (url: string) => {
    if (url.includes("coins/markets")) {
      return jsonResponse(geckoRowsFor(ids));
    }
    throw new Error("network down");
  });
}

const FIVE_DEFAULT = ["bitcoin", "ethereum", "solana", "tron", "binancecoin"];
const FOUR_DEFAULT = ["bitcoin", "ethereum", "solana", "tron"];

describe("写门限 ≥5/6 默认币 + 不差于存量（2026-12-05 兜底第二轮裁决 2）", () => {
  // 首个用例承担本文件首次动态 import 重行情模块图的耗时，放宽超时；不是产品慢。
  it("5/6 默认币有价时写 R2（门限由 6/6 放宽）", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(5);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
  }, 30000);

  it("4/6 默认币有价时不写 R2", async () => {
    const { puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FOUR_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(4);
    expect(puts).toEqual([]);
  });

  it("新快照 5/6 不覆盖存量 6/6（不差于存量）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(new Date().toISOString()));
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    // 新鲜组装 5/6，缺价的 TON 被逐币补旧价从 R2 补回（裁决 5），故返回 6/6
    // 且标 stale；但补过的混合快照不写回 R2（!backfilled 守卫），存量不动。
    expect(snap.items.filter((c) => c.price !== null).length).toBe(6);
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBe(1005);
    expect(snap.stale).toBe(true);
    expect(puts).toEqual([]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
  });

  it("新快照 6/6 覆盖存量 5/6", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedSnapshotJson(new Date().toISOString(), { missing: ["the-open-network"] }),
    );
    vi.stubGlobal(
      "fetch",
      fetchWithGeckoDefaults(["bitcoin", "ethereum", "solana", "tron", "binancecoin", "the-open-network"]),
    );
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(6);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "the-open-network")?.price).toBe(1005);
  });

  it("存量超 30 分钟复用窗时不挡写（死快照不再拦新鲜快照）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const oldAt = new Date(Date.now() - 31 * 60_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(oldAt));
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(5);
    // 存量超龄不参与逐币补（TON 保持 null）也不挡写。
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBeNull();
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
  });

  it("新快照与存量同数有价、且价格不同时覆盖（不差于含等于），且存量不存在时直接写", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedSnapshotJson(new Date().toISOString(), { priceBase: 2000, missing: ["the-open-network"] }),
    );
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(5);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    // 同为 5 币有价、价格不同，新快照覆盖旧快照（价格取新值）。
    expect(stored.items.filter((c) => c.price !== null).length).toBe(5);
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
  });

  it("新快照与存量同数有价、且价格逐项相同时不覆盖（2026-12-05 价格同一性守卫）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedSnapshotJson(new Date().toISOString(), { priceBase: 1000, missing: ["the-open-network"] }),
    );
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(5);
    // 同数同价即同一组装：不写 R2，存量时间戳不被刷新（毒化组装不自我延续）。
    expect(puts).toEqual([]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
  });
});

describe("逐币补旧价（2026-12-05 兜底第二轮裁决 5）", () => {
  it("实时组装 5/6、R2 有 TON 旧价时，TON 从 R2 补、标 stale、updatedAt 取 R2 时间，且补过的快照不写回 R2", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const r2At = new Date(Date.now() - 10 * 60_000).toISOString();
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedSnapshotJson(r2At, { priceBase: 9000 }),
    );
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(6);
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBe(9005);
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(snap.stale).toBe(true);
    expect(snap.updatedAt).toBe(r2At);
    expect(puts).toEqual([]);
    // R2 存量未被混合快照覆盖，仍为旧值。
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "the-open-network")?.price).toBe(9005);
  }, 30000);

  it("R2 快照超 30 分钟时不补旧价，缺价币保持 null 且不标 stale", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const r2At = new Date(Date.now() - 31 * 60_000).toISOString();
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(r2At, { priceBase: 9000 }));
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBeNull();
    expect(snap.stale).not.toBe(true);
  });

  it("R2 里也没有缺价币时不补、不标 stale", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedSnapshotJson(new Date().toISOString(), { priceBase: 9000, missing: ["the-open-network"] }),
    );
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBeNull();
    expect(snap.stale).not.toBe(true);
  });

  it("R2 读失败时不补、不抛错", async () => {
    const { globalSnap, market } = await loadModules();
    const failingBucket: MarketSnapshotBucket = {
      put: async () => {},
      get: async () => {
        throw new Error("r2 down");
      },
    };
    globalSnap.__setMarketSnapshotBucketForTest(failingBucket);
    vi.stubGlobal("fetch", fetchWithGeckoDefaults(FIVE_DEFAULT));
    const snap = await market.getUnifiedMarketSnapshot();
    expect(snap.items.find((c) => c.id === "the-open-network")?.price).toBeNull();
    expect(snap.items.filter((c) => c.price !== null).length).toBe(5);
  });
});
