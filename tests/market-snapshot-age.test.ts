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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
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
