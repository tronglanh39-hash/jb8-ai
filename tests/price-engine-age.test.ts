/**
 * 引擎四源数据年龄诚实化 — 补充定向测试（2026-12-06，lane engine-price-age）。
 * 覆盖 market-freeze-fix.test.ts 未覆盖的两处：
 * ① Age 头口径：Date 头新鲜但 Age: 600 → dataDate 约为 10 分钟前
 *    （responseDataAge 取 Date 年龄与 Age 的最大值，RFC 9111 口径）。
 * ② 缓存/边缘命中保留原 fetchedAt + dataDate：二次调用不再取数，
 *    返回的仍是原取数时间与原数据时间（时间点而非时长，复用后年龄仍可算）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存串扰（边缘命中用例在用例内再 reset 一次，模拟冷 isolate）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(
  body: unknown,
  status = 200,
  headersExtra: Record<string, string> = {},
): Response {
  const headers: Record<string, string> = { "content-type": "application/json", ...headersExtra };
  return new Response(JSON.stringify(body), { status, headers });
}

const NOW_DATE = () => new Date().toUTCString();

// Kraken Ticker 批量响应：2 币，键名按 KRAKEN_RESULT_KEYS。
function krakenTicker(prices: Record<string, number>): unknown {
  const keys: Record<string, string> = { bitcoin: "XXBTZUSD", ethereum: "XETHZUSD" };
  const result: Record<string, { c: [string, string]; v: [string, string]; p: [string, string] }> = {};
  for (const [id, price] of Object.entries(prices)) {
    result[keys[id]] = { c: [String(price), "1"], v: ["100", "200"], p: [String(price), String(price)] };
  }
  return { error: [], result };
}

const TWO_PRICES = { bitcoin: 45128.9, ethereum: 1409.76 };

// 上游 mock：除 Kraken Ticker 外全部失败（坏相位签名：CoinGecko 403、
// Paprika 402、Binance 451；Kraken OHLC 526）。
function stubBadPhase(krakenHeaders: Record<string, string> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("api.kraken.com/0/public/Ticker"))
        return jsonResponse(krakenTicker(TWO_PRICES), 200, krakenHeaders);
      if (url.includes("api.kraken.com/0/public/OHLC"))
        return jsonResponse({ error: ["EGeneral:Internal error"] }, 526);
      if (url.includes("api.coingecko.com")) return jsonResponse({ error: "forbidden" }, 403);
      if (url.includes("api.coinpaprika.com")) return jsonResponse({ error: "payment required" }, 402);
      if (url.includes("binance")) return jsonResponse({ msg: "unavailable" }, 451);
      throw new Error(`unexpected url ${url}`);
    }),
  );
}

/** 内存版 fake CacheStorage：供 edgeCacheGet/Put 在 vitest（Node）下走边缘路径。 */
function makeFakeCaches() {
  const store = new Map<string, Response>();
  return {
    default: {
      match: async (req: string) => {
        const hit = store.get(String(req));
        return hit ? hit.clone() : undefined;
      },
      put: async (req: string, res: Response) => {
        store.set(String(req), res.clone());
      },
    },
  };
}

describe("Age 头口径", () => {
  it("Date 头新鲜 + Age: 600 → dataDate 约为 10 分钟前", async () => {
    const price = await import("@/lib/chains/price");
    stubBadPhase({ date: NOW_DATE(), age: "600" });
    const res = await price.getPrices(["bitcoin", "ethereum"]);
    expect(res.prices.bitcoin?.usd).toBe(45128.9);
    expect(res.dataDate).not.toBeNull();
    const ageSec = (Date.now() - Date.parse(res.dataDate!)) / 1000;
    expect(ageSec).toBeGreaterThan(590);
    expect(ageSec).toBeLessThan(660);
    // fetchedAt 仍是取数时刻（新鲜），与数据时间不同。
    expect(Date.parse(res.fetchedAt)).toBeGreaterThan(Date.parse(res.dataDate!));
  });
});

describe("缓存命中保留原时间", () => {
  it("内存命中：二次调用返回同一 fetchedAt + dataDate，不再取数", async () => {
    const price = await import("@/lib/chains/price");
    stubBadPhase({ date: NOW_DATE(), age: "600" });
    const first = await price.getPrices(["bitcoin", "ethereum"]);
    expect(first.prices.bitcoin?.usd).toBe(45128.9);
    // 第二次调用：fetch 改为抛错，若走了取数路径即失败。
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("must not fetch on memory hit");
      }),
    );
    const second = await price.getPrices(["bitcoin", "ethereum"]);
    expect(second.prices.bitcoin?.usd).toBe(45128.9);
    expect(second.fetchedAt).toBe(first.fetchedAt);
    expect(second.dataDate).toBe(first.dataDate);
  });

  it("边缘命中：清内存缓存后二次调用仍返回原 fetchedAt + dataDate", async () => {
    const fakeCaches = makeFakeCaches();
    vi.stubGlobal("caches", fakeCaches);
    const price1 = await import("@/lib/chains/price");
    stubBadPhase({ date: NOW_DATE(), age: "600" });
    const first = await price1.getPrices(["bitcoin", "ethereum"]);
    expect(first.prices.bitcoin?.usd).toBe(45128.9);
    expect(first.dataDate).not.toBeNull();

    // 冷 isolate：清模块状态（内存缓存随之清空），边缘 fake 保留。
    vi.resetModules();
    vi.stubGlobal("caches", fakeCaches);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("must not fetch on edge hit");
      }),
    );
    const price2 = await import("@/lib/chains/price");
    const second = await price2.getPrices(["bitcoin", "ethereum"]);
    expect(second.prices.bitcoin?.usd).toBe(45128.9);
    expect(second.fetchedAt).toBe(first.fetchedAt);
    expect(second.dataDate).toBe(first.dataDate);
  });
});
