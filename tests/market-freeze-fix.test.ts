/**
 * 首页价格冻结修复定向测试（2026-12-05，诊断 dfcc6c32）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存串扰。
 * 覆盖：
 * ① getPrices：Kraken Ticker 响应 Date 头旧 → dataDate 取旧数据时间；
 *    Date 头新鲜 → dataDate 约为当前；无 Date 头 → dataDate 缺省、价格仍出。
 * ② 快照：CoinGecko 主路 403 + Kraken 旧 Date → stale=true、updatedAt 取
 *    旧数据时间（不再配新鲜组装时间）；新鲜 Date → 不标 stale；
 *    无 Date 头 → 按旧口径（updatedAt 取 fetchedAt、不标 stale）。
 * ③ 混合：CoinGecko 新鲜出 2 币 + Kraken 旧 Date 补 4 币 → updatedAt 取
 *    两路最旧者（Kraken 旧时间）、标 stale。
 * Kraken 单源时 OHLC 526 全灭 → change24h 全 null（上游死的表现，留 null
 * 不编造；Binance 补位亦 451 失败）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200, date?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (date) headers.date = date;
  return new Response(JSON.stringify(body), { status, headers });
}

const OLD_DATE = () => new Date(Date.now() - 600_000).toUTCString(); // 10 分钟前
const NOW_DATE = () => new Date().toUTCString();

// Kraken Ticker 批量响应：6 默认币，键名按 KRAKEN_RESULT_KEYS。
function krakenTicker(prices: Record<string, number>): unknown {
  const keys: Record<string, string> = {
    bitcoin: "XXBTZUSD",
    ethereum: "XETHZUSD",
    solana: "SOLUSD",
    tron: "TRXUSD",
    binancecoin: "BNBUSD",
    "the-open-network": "TONUSD",
  };
  const result: Record<string, { c: [string, string]; v: [string, string]; p: [string, string] }> = {};
  for (const [id, price] of Object.entries(prices)) {
    result[keys[id]] = { c: [String(price), "1"], v: ["100", "200"], p: [String(price), String(price)] };
  }
  return { error: [], result };
}

const SIX_PRICES = { bitcoin: 45128.9, ethereum: 1409.76, solana: 57.66, tron: 0.259263, binancecoin: 445.77, "the-open-network": 0.732 };

// 上游 mock：除 Kraken Ticker 外全部失败（与诊断的坏相位签名一致：
// CoinGecko 403、Paprika 402、Binance 451；Kraken OHLC 526）。
function stubBadPhase(krakenDate?: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("api.kraken.com/0/public/Ticker")) return jsonResponse(krakenTicker(SIX_PRICES), 200, krakenDate);
      if (url.includes("api.kraken.com/0/public/OHLC")) return jsonResponse({ error: ["EGeneral:Internal error"] }, 526);
      if (url.includes("api.coingecko.com")) return jsonResponse({ error: "forbidden" }, 403);
      if (url.includes("api.coinpaprika.com")) return jsonResponse({ error: "payment required" }, 402);
      if (url.includes("binance")) return jsonResponse({ msg: "unavailable" }, 451);
      throw new Error(`unexpected url ${url}`);
    }),
  );
}

async function loadPrice() {
  return import("@/lib/chains/price");
}

async function loadMarket() {
  return import("@/lib/market");
}

describe("① getPrices：引擎数据时间（Date/Age 头）", () => {
  it("Kraken 响应 Date 头旧 10 分钟 → dataDate 约为 10 分钟前", async () => {
    const price = await loadPrice();
    stubBadPhase(OLD_DATE());
    const res = await price.getPrices(["bitcoin", "ethereum"]);
    expect(res.prices.bitcoin?.usd).toBe(45128.9);
    expect(res.source).toBe("kraken");
    expect(res.dataDate).not.toBeNull();
    const ageSec = (Date.now() - Date.parse(res.dataDate!)) / 1000;
    expect(ageSec).toBeGreaterThan(550);
    expect(ageSec).toBeLessThan(660);
    // fetchedAt 仍是取数时刻（新鲜），与数据时间不同——这正是冻结的根因口径。
    expect(Date.parse(res.fetchedAt)).toBeGreaterThan(Date.parse(res.dataDate!));
  });

  it("Kraken 响应 Date 头新鲜 → dataDate 约为当前", async () => {
    const price = await loadPrice();
    stubBadPhase(NOW_DATE());
    const res = await price.getPrices(["bitcoin"]);
    expect(res.prices.bitcoin?.usd).toBe(45128.9);
    const ageSec = (Date.now() - Date.parse(res.dataDate!)) / 1000;
    expect(ageSec).toBeGreaterThanOrEqual(0);
    expect(ageSec).toBeLessThan(60);
  });

  it("无 Date 头 → dataDate 缺省、价格仍出（不误标）", async () => {
    const price = await loadPrice();
    stubBadPhase(undefined);
    const res = await price.getPrices(["bitcoin"]);
    expect(res.prices.bitcoin?.usd).toBe(45128.9);
    expect(res.dataDate ?? null).toBeNull();
  });

  it("Kraken 单源 OHLC 全灭 → change24h 全 null（不编造）", async () => {
    const price = await loadPrice();
    stubBadPhase(OLD_DATE());
    const res = await price.getPrices(["bitcoin", "ethereum", "solana", "tron", "binancecoin", "the-open-network"]);
    for (const id of Object.keys(SIX_PRICES)) {
      expect(res.prices[id]?.change24h).toBeNull();
    }
  });
});

describe("② 快照：引擎旧数据标 stale、updatedAt 取数据真实时间", () => {
  it("Kraken 旧 Date（10 分钟前）→ stale=true、updatedAt 约为 10 分钟前", async () => {
    const market = await loadMarket();
    stubBadPhase(OLD_DATE());
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.source).toBe("kraken");
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.stale).toBe(true);
    const ageSec = (Date.now() - Date.parse(snap.updatedAt)) / 1000;
    expect(ageSec).toBeGreaterThan(550);
    expect(ageSec).toBeLessThan(660);
  });

  it("Kraken 新鲜 Date → 不标 stale、updatedAt 约为当前", async () => {
    const market = await loadMarket();
    stubBadPhase(NOW_DATE());
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.stale ?? false).toBe(false);
    const ageSec = (Date.now() - Date.parse(snap.updatedAt)) / 1000;
    expect(ageSec).toBeGreaterThanOrEqual(0);
    expect(ageSec).toBeLessThan(60);
  });

  it("无 Date 头 → 按旧口径：updatedAt 取 fetchedAt（约为当前）、不标 stale", async () => {
    const market = await loadMarket();
    stubBadPhase(undefined);
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(45128.9);
    expect(snap.stale ?? false).toBe(false);
    const ageSec = (Date.now() - Date.parse(snap.updatedAt)) / 1000;
    expect(ageSec).toBeLessThan(60);
  });
});

describe("③ 混合：CoinGecko 新鲜 + Kraken 旧数据补位", () => {
  it("Gecko 出 2 币（新鲜）、Kraken 旧 Date 补 4 币 → updatedAt 取最旧者、标 stale", async () => {
    const market = await loadMarket();
    const oldDate = OLD_DATE();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("api.coingecko.com/api/v3/coins/markets")) {
          return jsonResponse(
            [
              { id: "bitcoin", current_price: 42301, price_change_percentage_24h: -12.4, total_volume: 1, sparkline_in_7d: { price: [1, 2] } },
              { id: "ethereum", current_price: 1328.96, price_change_percentage_24h: -11, total_volume: 1 },
            ],
            200,
            NOW_DATE(),
          );
        }
        if (url.includes("api.kraken.com/0/public/Ticker")) return jsonResponse(krakenTicker(SIX_PRICES), 200, oldDate);
        if (url.includes("api.kraken.com/0/public/OHLC")) return jsonResponse({ error: ["EGeneral:Internal error"] }, 526);
        if (url.includes("api.coingecko.com")) return jsonResponse({ error: "forbidden" }, 403);
        if (url.includes("api.coinpaprika.com")) return jsonResponse({ error: "payment required" }, 402);
        if (url.includes("binance")) return jsonResponse({ msg: "unavailable" }, 451);
        throw new Error(`unexpected url ${url}`);
      }),
    );
    const snap = await market.getMarketSnapshotForCoins(market.DEFAULT_COINS, { refreshSeconds: 30 });
    // Gecko 的 2 币新鲜价在位，Kraken 旧价补其余 4 币。
    expect(snap.items.find((c) => c.id === "bitcoin")?.price).toBe(42301);
    expect(snap.items.find((c) => c.id === "solana")?.price).toBe(57.66);
    // 快照只与其最旧的价格一样新鲜：updatedAt 取 Kraken 旧时间、标 stale。
    expect(snap.stale).toBe(true);
    const ageSec = (Date.now() - Date.parse(snap.updatedAt)) / 1000;
    expect(ageSec).toBeGreaterThan(550);
    expect(ageSec).toBeLessThan(660);
  });
});
