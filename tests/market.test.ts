/**
 * /api/market 行情接口实测（vitest，fetch 全 mock，不访问真实网络）。
 * 2026-11-25 质量审计新增：线上实测 CoinGecko 与 Binance 在 Workers 出口均不可用
 *（source:"none"，全站价格为 null），故加 CoinPaprika 兜底；同时修两个 bug：
 * ① TON 的 CoinGecko id 误写 toncoin（正确为 the-open-network）；
 * ② CoinGecko 返回“全部无价”数组时旧逻辑跳过整批备源。
 * 每个用例 vi.resetModules 后动态 import 路由，避免 30 秒服务端缓存串扰。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function loadGet() {
  const m = await import("@/app/api/market/route");
  return m.GET;
}

const paprikaPrice = (price: number) =>
  jsonResponse({ quotes: { USD: { price, percent_change_24h: 1, volume_24h: 100 } } });

describe("/api/market 报价源回退（2026-11-25 质量审计新增）", () => {
  it("CoinGecko 429 时用 CoinPaprika 兜底，6 币有价（含 TON：2026-12-05 PAPRIKA_IDS 已加 the-open-network）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return new Response("rate limited", { status: 429 });
        if (url.includes("coinpaprika")) return paprikaPrice(58000);
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      ok: boolean;
      data: { items: { id: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data.source).toBe("coinpaprika");
    expect(body.data.items).toHaveLength(6);
    expect(body.data.items.filter((c) => c.price === 58000)).toHaveLength(6);
    expect(body.data.items.find((c) => c.id === "the-open-network")?.price).toBe(58000);
    // B 组 2026-11-25：CoinPaprika volume_24h 须带回为成交量（旧代码丢弃该字段致全站“—”）。
    expect(body.data.items.filter((c) => c.volume24h === 100)).toHaveLength(6);
    expect(body.data.items.find((c) => c.id === "the-open-network")?.volume24h).toBe(100);
  });

  it("CoinGecko 主路失败时引擎不再重复调 CoinGecko simple/price（已知不可用，省一次等待），直接走备源", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coingecko")) return new Response("rate limited", { status: 429 });
        if (url.includes("coinpaprika")) return paprikaPrice(58000);
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("coinpaprika");
    expect(seen.some((u) => u.includes("simple/price"))).toBe(false);
    expect(body.data.items.filter((c) => c.volume24h === 100)).toHaveLength(6);
  });

  it("发给 CoinGecko 的 ids 含 the-open-network（TON），不含 toncoin", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coingecko")) {
          return jsonResponse([
            { id: "bitcoin", current_price: 58000, price_change_percentage_24h: 1, total_volume: 1, sparkline_in_7d: { price: [1, 2] } },
            { id: "ethereum", current_price: 1650, price_change_percentage_24h: 1, total_volume: 1 },
            { id: "solana", current_price: 67, price_change_percentage_24h: 1, total_volume: 1 },
            { id: "tron", current_price: 0.3, price_change_percentage_24h: 1, total_volume: 1 },
            { id: "binancecoin", current_price: 537, price_change_percentage_24h: 1, total_volume: 1 },
            { id: "the-open-network", current_price: 0.91, price_change_percentage_24h: 1, total_volume: 1 },
          ]);
        }
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { id: string; symbol: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    const geckoUrl = seen.find((u) => u.includes("coingecko")) ?? "";
    expect(geckoUrl).toContain("the-open-network");
    expect(geckoUrl).not.toContain("toncoin");
    expect(body.data.source).toBe("coingecko");
    const ton = body.data.items.find((c) => c.symbol === "TON");
    expect(ton?.price).toBe(0.91);
    // CoinGecko total_volume 直接映射为成交量。
    expect(body.data.items.every((c) => c.volume24h === 1)).toBe(true);
  });

  it("CoinGecko 有价无量时只补成交量、不覆盖价格（备源价不同也不动原价；TON 亦经 Paprika 补量）", async () => {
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
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { id: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("coingecko");
    const btc = body.data.items.find((c) => c.id === "bitcoin");
    expect(btc?.price).toBe(58000);
    expect(btc?.volume24h).toBe(777);
    expect(body.data.items.filter((c) => c.volume24h === 777)).toHaveLength(6);
    const ton = body.data.items.find((c) => c.id === "the-open-network");
    expect(ton?.price).toBe(0.91);
    expect(ton?.volume24h).toBe(777);
  });

  it("CoinGecko 有价无量、首选备源量也缺失时逐源穷举补量（B 组第二批：旧 getPrices 按价格先到先得，Paprika 量 null 会挡住 Kraken）", async () => {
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
          // 有价但量字段为 null：旧逻辑到此为止、量恒为 null；新逻辑继续问 Kraken。
          return jsonResponse({ quotes: { USD: { price: 99999, percent_change_24h: 9, volume_24h: null } } });
        }
        if (url.includes("kraken")) {
          // 2026-12-04 预算修复：Kraken Ticker 一次批量问 6 对，响应须按
          // 实际键名分行（BTC→XXBTZUSD、ETH→XETHZUSD，其余与 pair 同名），
          // 旧 ANYUSD 单行靠“取第一个值”已不再成立。
          const row = { c: ["58000", "1"], o: "57000", v: ["100", "200"], p: ["58000", "59000"] };
          return jsonResponse({
            error: [],
            result: { XXBTZUSD: row, XETHZUSD: row, SOLUSD: row, TRXUSD: row, BNBUSD: row, TONUSD: row },
          });
        }
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { id: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("coingecko");
    // 价格一律不动（备源价 99999 不覆盖 CoinGecko 原价）。
    expect(body.data.items.find((c) => c.id === "bitcoin")?.price).toBe(58000);
    expect(body.data.items.find((c) => c.id === "the-open-network")?.price).toBe(0.91);
    // 成交量来自 Kraken v[1]×p[1]，6 币全有（含 TON）。
    expect(body.data.items.every((c) => c.volume24h === 200 * 59000)).toBe(true);
  });

  it("CoinGecko 与 CoinPaprika 都失败时走 Kraken（经 getPrices 引擎），6 币全有价（含 TON），成交量 = v[1]×p[1]", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("kraken")) {
          // 2026-12-04 预算修复：Kraken Ticker 一次批量问 6 对，响应须按
          // 实际键名分行（BTC→XXBTZUSD、ETH→XETHZUSD，其余与 pair 同名），
          // 旧 ANYUSD 单行靠“取第一个值”已不再成立。
          const row = { c: ["58000", "1"], o: "57000", v: ["100", "200"], p: ["58000", "59000"] };
          return jsonResponse({
            error: [],
            result: { XXBTZUSD: row, XETHZUSD: row, SOLUSD: row, TRXUSD: row, BNBUSD: row, TONUSD: row },
          });
        }
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { id: string; symbol: string; price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("kraken");
    expect(body.data.items).toHaveLength(6);
    expect(body.data.items.every((c) => c.price === 58000)).toBe(true);
    expect(body.data.items.find((c) => c.symbol === "TON")?.price).toBe(58000);
    expect(body.data.items.every((c) => c.volume24h === 200 * 59000)).toBe(true);
  });

  it("四源都失败时全部 null、source none，不编造价格", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const GET = await loadGet();
    const res = await GET(new Request("http://localhost/api/market"));
    const body = (await res.json()) as {
      data: { items: { price: number | null; volume24h: number | null }[]; source: string };
    };
    expect(body.data.source).toBe("none");
    expect(body.data.items.every((c) => c.price === null)).toBe(true);
    // 成交量同样为 null：前台隐藏该字段，不显示“—”，也不编造。
    expect(body.data.items.every((c) => c.volume24h === null)).toBe(true);
  });
});
