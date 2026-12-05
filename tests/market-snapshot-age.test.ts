/**
 * R2 快照兜底路径带快照年龄定向测试（2026-12-05，#17 部署后复验）。
 * fetch 全 mock，不访问真实网络；R2 用内存桶注入（__setMarketSnapshotBucketForTest）；
 * 每个用例 vi.resetModules 后动态 import，避免服务端内存缓存串扰。
 * 场景：四源全挂（CoinGecko 403、Paprika 402、Kraken 526、Binance 451）
 * + R2 里有旧快照（快照 A 口径：BTC $45,128.90）。
 * 验收：返回的 updatedAt 须等于快照数据时间（不是取数时刻），且旧快照
 * （年龄 > 刷新间隔）须标 stale。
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

const SIX_PRICES = { bitcoin: 45128.9, ethereum: 1409.76, solana: 57.66, tron: 0.259263, binancecoin: 445.77, "the-open-network": 0.732 };

/** 按 6 默认币造一份 R2 快照 JSON（快照 A 口径），updatedAt 由调用方定。 */
function storedSnapshotJson(updatedAt: string) {
  const defs = [
    { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    { id: "ethereum", symbol: "ETH", name: "Ethereum" },
    { id: "solana", symbol: "SOL", name: "Solana" },
    { id: "tron", symbol: "TRX", name: "TRON" },
    { id: "binancecoin", symbol: "BNB", name: "BNB" },
    { id: "the-open-network", symbol: "TON", name: "Toncoin" },
  ];
  return JSON.stringify({
    items: defs.map((d) => ({
      ...d,
      price: SIX_PRICES[d.id as keyof typeof SIX_PRICES],
      change24h: 1,
      volume24h: 100,
      volumeScope: "market",
      marketCap: 1,
      circulatingSupply: 1,
      sparkline: [],
    })),
    source: "kraken",
    updatedAt,
    refreshSeconds: 30,
    sources: { bitcoin: "kraken" },
  });
}

async function loadModules() {
  const globalSnap = await import("@/lib/market-global-snapshot");
  const market = await import("@/lib/market");
  return { globalSnap, market };
}

/** 四源全挂：与 #17 复验的坏相位签名一致。 */
function stubAllSourcesDown() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("api.kraken.com/0/public/Ticker")) return jsonResponse({ error: ["EGeneral:Internal error"] }, 526);
      if (url.includes("api.kraken.com/0/public/OHLC")) return jsonResponse({ error: ["EGeneral:Internal error"] }, 526);
      if (url.includes("api.coingecko.com")) return jsonResponse({ error: "forbidden" }, 403);
      if (url.includes("api.coinpaprika.com")) return jsonResponse({ error: "payment required" }, 402);
      if (url.includes("binance")) return jsonResponse({ msg: "unavailable" }, 451);
      throw new Error(`unexpected url ${url}`);
    }),
  );
}

describe("写守卫：新快照数据时间不得早于存量（R2 快照年龄单调不退）", () => {
  /** 按统一清单 23 币造一份 R2 快照 JSON（可改 updatedAt / 价格基数）。 */
  function storedUnifiedJson(market: { UNIFIED_COINS: { id: string; symbol: string; name: string }[] }, updatedAt: string, priceBase: number) {
    return JSON.stringify({
      items: market.UNIFIED_COINS.map((d, i) => ({
        ...d,
        price: priceBase + i,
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

  /** CoinGecko 返回统一清单全部 23 行（价格基数可改），Date 头由调用方定。 */
  function fetchGeckoUnified(market: { UNIFIED_COINS: { id: string }[] }, priceBase: number, date?: string) {
    return vi.fn(async (url: string) => {
      if (url.includes("coins/markets")) {
        return jsonResponse(
          market.UNIFIED_COINS.map((c, i) => ({
            id: c.id,
            current_price: priceBase + i,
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

  it("旧数据组装（Date 头 10 分钟前、23 币有价）不得覆盖较新鲜的存量（R2 时间不倒退）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const storedAt = new Date().toISOString(); // 存量新鲜
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedUnifiedJson(market, storedAt, 1000));
    const oldDate = new Date(Date.now() - 10 * 60_000).toUTCString(); // 新组装数据 10 分钟前
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 2000, oldDate));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    // 调用方仍拿到新组装（旧价 + stale 标记，updatedAt 取旧数据时间）——
    // 守卫只拦 R2 写入，不拦本次返回。
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(2000);
    expect(snap.stale).toBe(true);
    const ageSec = (Date.now() - Date.parse(snap.updatedAt)) / 1000;
    expect(ageSec).toBeGreaterThan(550);
    expect(ageSec).toBeLessThan(660);
    // 但 R2 不被覆盖：存量仍为新鲜快照。
    expect(puts).toEqual([]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
      updatedAt: string;
    };
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);
    expect(stored.updatedAt).toBe(storedAt);
  }, 30000);

  it("新鲜组装可覆盖较旧的存量（数据时间前进时写守卫放行）", async () => {
    const { store, puts, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const storedAt = new Date(Date.now() - 10 * 60_000).toISOString(); // 存量 10 分钟前
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedUnifiedJson(market, storedAt, 1000));
    vi.stubGlobal("fetch", fetchGeckoUnified(market, 2000, new Date().toUTCString()));
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(2000);
    expect(puts).toEqual([globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY]);
    const stored = JSON.parse(store.get(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY) ?? "{}") as {
      items: { id: string; price: number | null }[];
    };
    expect(stored.items.find((c) => c.id === "bitcoin")?.price).toBe(2000);
  }, 30000);
});

describe("四源全挂 + R2 旧快照兜底：updatedAt 取快照数据时间、标 stale", () => {
  it("默认 6 币请求：BTC 出旧快照价、updatedAt 等于快照时间（非取数时刻）、stale=true", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const snapAt = new Date(Date.now() - 10 * 60_000).toISOString(); // 10 分钟前
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(snapAt));
    stubAllSourcesDown();
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.updatedAt).toBe(snapAt);
    expect(snap.stale).toBe(true);
  }, 30000);

  it("统一 23 币请求（首页路径）：投影后 updatedAt 仍等于快照时间、stale=true", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const snapAt = new Date(Date.now() - 10 * 60_000).toISOString(); // 10 分钟前
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(snapAt));
    stubAllSourcesDown();
    const snap = await market.getUnifiedMarketSnapshot({ refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.updatedAt).toBe(snapAt);
    expect(snap.stale).toBe(true);
  }, 30000);

  it("R2 快照仅 40 秒前（年龄 > 30 秒刷新间隔）：仍标 stale（不只 10 分钟旧才标）", async () => {
    const { store, bucket } = memoryBucket();
    const { globalSnap, market } = await loadModules();
    globalSnap.__setMarketSnapshotBucketForTest(bucket);
    const snapAt = new Date(Date.now() - 40_000).toISOString(); // 40 秒前
    store.set(globalSnap.GLOBAL_MARKET_SNAPSHOT_R2_KEY, storedSnapshotJson(snapAt));
    stubAllSourcesDown();
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.updatedAt).toBe(snapAt);
    expect(snap.stale).toBe(true);
  }, 30000);
});
