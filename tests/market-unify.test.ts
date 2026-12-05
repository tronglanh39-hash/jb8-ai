/**
 * 行情统一修复定向测试（2026-12-05，诊断 DIAGNOSIS.md §6 A–E）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免服务端内存缓存串扰。
 * 覆盖：A 统一快照暖两路（首页 + 浏览器页同一份快照、同一缓存键）与投影
 * source 重算；B 边缘缓存好快照 300 秒 TTL 与超龄标 stale；C 全上游失败
 * 判定；D Date/Age 头标 stale；E 裸 /explorer 跳转目标；统一清单覆盖
 * 全部 CHAIN_METAS 原生币（防清单漂移）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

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

async function loadMarket() {
  return import("@/lib/market");
}

/** CoinGecko /coins/markets 行：每个 id 一个 distinct 价格，便于核对投影。 */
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

describe("A：统一快照暖两路（2026-12-05）", () => {
  // 首个用例承担本文件首次动态 import 重行情模块图的耗时（负载高时可超
  // 默认 5 秒），放宽超时；不是产品慢（后续用例均在 1 秒内）。
  it("首页默认 6 币、统一快照、首页展开 21 币三次调用只问一次上游，且同值同时间", async () => {
    const market = await loadMarket();
    const { getMarketSnapshot, getUnifiedMarketSnapshot, UNIFIED_COINS } = market;
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(UNIFIED_COINS.map((c) => c.id)));
        }
        throw new Error("network down");
      }),
    );
    const home = await getMarketSnapshot(false);
    expect(home.items).toHaveLength(6);
    expect(home.items.every((c) => c.price !== null)).toBe(true);
    expect(home.source).toBe("coingecko");
    expect(home.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);

    const unified = await getUnifiedMarketSnapshot({ lazyEngine: true });
    expect(unified.items).toHaveLength(UNIFIED_COINS.length);
    expect(unified.items.every((c) => c.price !== null)).toBe(true);
    // 浏览器页入口读同一份缓存：不再问上游。
    expect(seen.filter((u) => u.includes("coins/markets"))).toHaveLength(1);
    expect(unified.updatedAt).toBe(home.updatedAt);
    expect(unified.items.find((c) => c.id === "bitcoin")?.price).toBe(1000);

    const expanded = await getMarketSnapshot(true);
    expect(expanded.items).toHaveLength(20);
    expect(expanded.items.every((c) => c.price !== null)).toBe(true);
    expect(seen.filter((u) => u.includes("coins/markets"))).toHaveLength(1);
    expect(expanded.updatedAt).toBe(home.updatedAt);
  }, 30000);

  it("投影 source 按子集实际来源重算：统一 mixed 时 6 币子集仍为 coingecko", async () => {
    // 与 tests/market.test.ts “有价无量只补成交量”同桩：CoinGecko 只给 6 币
    // 行（量为 null），引擎给其余 17 币补价 → 统一快照 source 为 mixed；
    // 首页 6 币全出自 CoinGecko，投影 source 须为 coingecko，且成交量仍由
    // 非 lazy 的单独补量填上（CoinPaprika 777，含 TON）。
    const route = await import("@/app/api/market/route");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse([
            { id: "bitcoin", current_price: 58000, price_change_percentage_24h: 1, total_volume: null },
            { id: "ethereum", current_price: 1650, price_change_percentage_24h: 1, total_volume: null },
            { id: "solana", current_price: 67, price_change_percentage_24h: 1, total_volume: null },
            { id: "tron", current_price: 0.3, price_change_percentage_24h: 1, total_volume: null },
            { id: "binancecoin", current_price: 537, price_change_percentage_24h: 1, total_volume: null },
            { id: "the-open-network", current_price: 0.91, price_change_percentage_24h: 1, total_volume: null },
          ]);
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 99999, percent_change_24h: 9, volume_24h: 777 } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await route.GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { id: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("coingecko");
    expect(body.data.items).toHaveLength(6);
    expect(body.data.items.find((c) => c.id === "bitcoin")?.price).toBe(58000);
    expect(body.data.items.find((c) => c.id === "bitcoin")?.volume24h).toBe(777);
    expect(body.data.items.filter((c) => c.volume24h === 777)).toHaveLength(6);
    expect(body.data.items.find((c) => c.id === "the-open-network")?.volume24h).toBe(777);
  });

  it("统一清单覆盖全部 CHAIN_METAS 原生币与默认/展开清单（防清单漂移）", async () => {
    const { CHAIN_METAS } = await import("@/lib/chains/types");
    const { UNIFIED_COINS, DEFAULT_COINS, EXPANDED_COINS } = await loadMarket();
    const ids = UNIFIED_COINS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(23);
    const unified = new Set(ids);
    for (const meta of Object.values(CHAIN_METAS)) {
      expect(unified.has(meta.coingeckoId)).toBe(true);
    }
    for (const c of [...DEFAULT_COINS, ...EXPANDED_COINS]) {
      expect(unified.has(c.id)).toBe(true);
    }
  });
});

describe("B：边缘缓存好快照 300 秒 + 超龄标 stale（2026-12-05）", () => {
  function edgeSnapshot(updatedAt: string) {
    return {
      items: [
        { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: 58000, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
        { id: "ethereum", symbol: "ETH", name: "Ethereum", price: 1650, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
        { id: "solana", symbol: "SOL", name: "Solana", price: 67, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
        { id: "tron", symbol: "TRX", name: "TRON", price: 0.3, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
        { id: "binancecoin", symbol: "BNB", name: "BNB", price: 537, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
        { id: "the-open-network", symbol: "TON", name: "Toncoin", price: 0.91, change24h: 1, volume24h: 100, volumeScope: "market", marketCap: 1, circulatingSupply: 1, sparkline: [] },
      ],
      source: "coingecko",
      updatedAt,
      refreshSeconds: 30,
    };
  }

  function stubEdge(stored: unknown | null, puts: Response[]) {
    vi.stubGlobal("caches", {
      default: {
        match: async () =>
          stored === null ? null : new Response(JSON.stringify(stored), { headers: { "content-type": "application/json" } }),
        put: async (_key: unknown, res: Response) => {
          puts.push(res);
        },
      },
    });
  }

  it("边缘命中超 30 秒：返回旧价并标 stale，updatedAt 保持原快照时间，不问上游", async () => {
    const puts: Response[] = [];
    const oldAt = new Date(Date.now() - 120_000).toISOString();
    stubEdge(edgeSnapshot(oldAt), puts);
    const fetchFn = vi.fn(async () => {
      throw new Error("must not fetch");
    });
    vi.stubGlobal("fetch", fetchFn);
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const snap = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(snap.items[0].price).toBe(58000);
    expect(snap.stale).toBe(true);
    expect(snap.updatedAt).toBe(oldAt);
  });

  it("边缘命中在 30 秒内：不标 stale", async () => {
    const puts: Response[] = [];
    stubEdge(edgeSnapshot(new Date().toISOString()), puts);
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("must not fetch");
    }));
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const snap = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items[0].price).toBe(58000);
    expect(snap.stale).toBeUndefined();
  });

  it("好快照写边缘缓存时 TTL 为 300 秒（不再是 30 秒）", async () => {
    const puts: Response[] = [];
    stubEdge(null, puts);
    const { UNIFIED_COINS } = await loadMarket();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(geckoRowsFor(UNIFIED_COINS.map((c) => c.id)));
        }
        throw new Error("network down");
      }),
    );
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const snap = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items[0].price).toBe(1000);
    expect(puts.length).toBeGreaterThan(0);
    expect(puts[0].headers.get("cache-control")).toBe("public, max-age=300");
  });
});

describe("C：全上游失败判定（2026-12-05）", () => {
  it("高度全空 + 报价全空 + 启用链非空 → 真（再验证应抛错保留旧条目）", async () => {
    const { isTotalUpstreamFailure } = await import("@/lib/explorer-home-cache");
    expect(isTotalUpstreamFailure({ btc: null, eth: null }, null, 2)).toBe(true);
  });

  it("任一高度有值 / 报价有值 / 启用链为空 → 假（不抛错，正常返回空态）", async () => {
    const { isTotalUpstreamFailure } = await import("@/lib/explorer-home-cache");
    expect(isTotalUpstreamFailure({ btc: 123, eth: null }, null, 2)).toBe(false);
    expect(
      isTotalUpstreamFailure({ btc: null, eth: null }, { prices: {}, volumeScopes: {}, source: "kraken", sources: {}, fetchedAt: new Date().toISOString() }, 2),
    ).toBe(false);
    expect(isTotalUpstreamFailure({ btc: null, eth: null }, null, 0)).toBe(false);
  });
});

describe("D：Date/Age 头标 stale（2026-12-05）", () => {
  it("CoinGecko 响应 Date 为 120 秒前：价格照常返回，但标 stale 且 updatedAt 为数据时间", async () => {
    const oldDate = new Date(Date.now() - 120_000).toUTCString();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(
            [
              { id: "bitcoin", current_price: 58000, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "ethereum", current_price: 1650, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "solana", current_price: 67, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "tron", current_price: 0.3, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "binancecoin", current_price: 537, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "the-open-network", current_price: 0.91, price_change_percentage_24h: 1, total_volume: 1 },
            ],
            200,
            { date: oldDate, age: "120" },
          );
        }
        throw new Error("network down");
      }),
    );
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const snap = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items[0].price).toBe(58000);
    expect(snap.stale).toBe(true);
    expect(Date.parse(snap.updatedAt)).toBeLessThanOrEqual(Date.now() - 100_000);
  });

  it("CoinGecko 响应 Date 为当前：不标 stale", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return jsonResponse(
            [
              { id: "bitcoin", current_price: 58000, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "ethereum", current_price: 1650, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "solana", current_price: 67, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "tron", current_price: 0.3, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "binancecoin", current_price: 537, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "the-open-network", current_price: 0.91, price_change_percentage_24h: 1, total_volume: 1 },
            ],
            200,
            { date: new Date().toUTCString() },
          );
        }
        throw new Error("network down");
      }),
    );
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const snap = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(snap.items[0].price).toBe(58000);
    expect(snap.stale).toBeUndefined();
  });
});

describe("E：裸 /explorer 跳转目标（2026-12-05；全局兜底跟进推广到全部有首页的顶级 slug）", () => {
  it("有首页的顶级 slug → /zh-CN/<slug>，其余非法语言 → /zh-CN 首页", async () => {
    const { invalidLocaleRedirectTarget } = await import("@/lib/i18n");
    expect(invalidLocaleRedirectTarget("explorer")).toBe("/zh-CN/explorer");
    expect(invalidLocaleRedirectTarget("apps")).toBe("/zh-CN/apps");
    expect(invalidLocaleRedirectTarget("articles")).toBe("/zh-CN/articles");
    expect(invalidLocaleRedirectTarget("brand")).toBe("/zh-CN/brand");
    expect(invalidLocaleRedirectTarget("evaluation")).toBe("/zh-CN/evaluation");
    expect(invalidLocaleRedirectTarget("globe")).toBe("/zh-CN/globe");
    expect(invalidLocaleRedirectTarget("login")).toBe("/zh-CN/login");
    expect(invalidLocaleRedirectTarget("search")).toBe("/zh-CN/search");
    expect(invalidLocaleRedirectTarget("account")).toBe("/zh-CN/account");
    // 趣社区已下架（阶段 2，2026-12-05）：/community 由 next.config 301 至 /articles，
    // 故裸 /community 经 /zh-CN/community 再跳 /articles；无首页的 slug 同样跳首页。
    expect(invalidLocaleRedirectTarget("community")).toBe("/zh-CN/community");
    expect(invalidLocaleRedirectTarget("category")).toBe("/zh-CN");
    expect(invalidLocaleRedirectTarget("platform")).toBe("/zh-CN");
    expect(invalidLocaleRedirectTarget("news")).toBe("/zh-CN");
    expect(invalidLocaleRedirectTarget("vi")).toBe("/zh-CN");
    expect(invalidLocaleRedirectTarget("")).toBe("/zh-CN");
    expect(invalidLocaleRedirectTarget("Explorer")).toBe("/zh-CN");
  });
});
