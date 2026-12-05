/**
 * 价格同一性守卫定向测试（2026-12-05）。
 * 毒化路径：上游间歇返回 200 + 陈旧响应体，Date 头新鲜/缺失时数据时间
 * 即取数时刻，旧价逐项与存量相同却配新鲜时间戳写回 R2，冻结自我延续。
 * 写守卫的年龄比较拦不住“声称新鲜时间”的毒化组装——本守卫补这一刀：
 * 存量在 30 分钟窗内、有价币数相等、且有价币价格向量逐项完全相等时不写 R2。
 * fetch 全 mock，不访问真实网络；R2 用内存桶注入；
 * 每个用例 vi.resetModules 后动态 import，避免服务端内存缓存串扰。
 * 比较字段：只比价格（price）。change24h / volume24h 有源依赖口径
 * （volumeScope 分 market/exchange、各源涨跌幅算法不同、引擎另有
 * getVolumes 单独补量），纳入会让守卫在存量与新组装来自不同源时漏拦；
 * 价格是各源同一口径的美元价，逐项相等即同一组装。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import type { MarketSnapshotBucket } from "@/lib/market-global-snapshot";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200, date?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (date) headers.date = date;
  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

/** 内存 R2 桶：put/get + 记录写入。 */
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

async function loadModules() {
  const globalSnap = await import("@/lib/market-global-snapshot");
  const market = await import("@/lib/market");
  return { globalSnap, market };
}

type MarketLike = { UNIFIED_COINS: { id: string; symbol: string; name: string }[] };

/** 按统一清单 23 币造一份 R2 快照 JSON（可改 updatedAt / 价格基数 / 置空某币）。 */
function storedUnifiedJson(
  market: MarketLike,
  updatedAt: string,
  priceBase: number,
  nullIds: string[] = [],
) {
  return JSON.stringify({
    items: market.UNIFIED_COINS.map((d, i) => ({
      ...d,
      price: nullIds.includes(d.id) ? null : priceBase + i,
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

/** CoinGecko 返回统一清单全部 23 行（价格基数可改，个别币可覆盖），Date 头由调用方定。 */
function fetchGeckoUnified(
  market: MarketLike,
  priceBase: number,
  date?: string,
  priceOverrides: Record<string, number> = {},
) {
  return vi.fn(async (url: string) => {
    if (url.includes("coins/markets")) {
      return jsonResponse(
        market.UNIFIED_COINS.map((c, i) => ({
          id: c.id,
          current_price: priceOverrides[c.id] ?? priceBase + i,
          price_change_percentage_24h: 1,
          total_volume: 100 + i,
          market_cap: 1000000 + i,
          circulating_supply: 1000 + i,
          sparkline_in_7d: { price: [1, 2] },
        })),
        200,
        date,
      );
    }
    throw new Error(`unexpected url ${url}`);
  });
}

function readStoredPrice(store: Map<string, string>, key: string, coinId: string): number | null {
  const stored = JSON.parse(store.get(key) ?? "{}") as {
    items: { id: string; price: number | null }[];
  };
  return stored.items.find((c) => c.id === coinId)?.price ?? null;
}

describe("价格同一性守卫：价格向量逐项完全相同时不写 R2", () => {
  it("① 全向量相同（新鲜时间戳、价格分毫不差）→ 不写 R2（毒化组装被拦）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const storedAt = new Date(Date.now() - 60_000).toISOString(); // 存量 1 分钟前（窗内；
    // 注意：须比取数时刻早 1 分钟以上——Date 头只精确到秒（向下取整），若存量
    // 用毫秒精度的“此刻”播种，年龄比较会误判新组装比存量旧而挡写，掩盖同一性守卫。
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedUnifiedJson(market, storedAt, 1000));
    // 新组装：同一价格向量，Date 头新鲜（声称新鲜时间）。
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 1000, new Date().toUTCString()));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    // 调用方仍拿到新组装——守卫只拦 R2 写入，不拦本次返回。
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    // R2 不被覆盖：存量时间戳不被刷新，毒化不自我延续。
    expect(puts).toEqual([]);
    expect(readStoredPrice(store, globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, "bitcoin")).toBe(1000);
    const stored = JSON.parse(
      store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}",
    ) as { updatedAt: string };
    expect(stored.updatedAt).toBe(storedAt);
  }, 30000);

  it("② 任一币价不同 → 写 R2", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const storedAt = new Date(Date.now() - 60_000).toISOString(); // 存量 1 分钟前（窗内，见 ① 的取整注记）
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedUnifiedJson(market, storedAt, 1000));
    vi.stubGlobal(
      "fetch",
      fetchGeckoUnified(market, 1000, new Date().toUTCString(), { bitcoin: 1001 }),
    );
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1001);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    expect(readStoredPrice(store, globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, "bitcoin")).toBe(1001);
  }, 30000);

  it("③ 新快照多一币有价（23 vs 22）→ 写 R2", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const lastCoin = market.UNIFIED_COINS[market.UNIFIED_COINS.length - 1].id;
    const storedAt = new Date(Date.now() - 60_000).toISOString(); // 存量 1 分钟前（窗内，见 ① 的取整注记）
    store.set(
      globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY,
      storedUnifiedJson(market, storedAt, 1000, [lastCoin]),
    );
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 1000, new Date().toUTCString()));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === lastCoin)?.price).not.toBeNull();
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    expect(readStoredPrice(store, globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, lastCoin)).not.toBeNull();
  }, 30000);

  it("④ 存量超窗（31 分钟前），即使向量相同 → 写 R2", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const storedAt = new Date(Date.now() - 31 * 60_000).toISOString(); // 存量超 30 分钟窗
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedUnifiedJson(market, storedAt, 1000));
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 1000, new Date().toUTCString()));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
  }, 30000);

  it("⑤ 存量不存在 → 写 R2", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 1000, new Date().toUTCString()));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    expect(readStoredPrice(store, globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, "bitcoin")).toBe(1000);
  }, 30000);
});
