/**
 * 行情模块统一测试（2026-12-02）。
 *
 * 覆盖：① 共用格式（formatPrice / formatVolume / formatChange）；
 * ② 共用卡片 MarketCoinCard（两处同款：币图标在前、价格/涨跌/成交量、
 *    无报价显示 noQuote、无成交量隐藏该字段、有走势线才渲染）；
 * ③ 主页 PriceBoard 用共用卡片后带币图标；
 * ④ 唯一数据源 getMarketSnapshotForCoins：CoinGecko /coins/markets
 *    total_volume（全市场）为主路；主路失败时成交量优先全市场源
 *    （CoinPaprika）而非单所源（Kraken）；lazyEngine 下批量源覆盖全部
 *    币种时不问逐币源（浏览器页子请求预算）。
 *    2026-12-04：CoinLore 已踢出（全币种冻结），全市场量只剩 CoinPaprika；
 *    lazy 批量源只剩 CoinGecko + Binance 两路。
 *
 * 数据层用例与 tests/market.test.ts 同模式：vi.resetModules 后动态
 * import，fetch 全 mock，不访问真实网络。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import { formatChange, formatPrice, formatVolume } from "@/components/market/format";
import { formatStaleNote } from "@/lib/market-stale";
import MarketCoinCard, { type MarketCoinCardData } from "@/components/market/MarketCoinCard";
import MarketGrid, { type MarketGridItem, type MarketGridLabels } from "@/components/explorer/MarketGrid";
import PriceBoard from "@/components/PriceBoard";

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

function coin(overrides: Partial<MarketCoinCardData> = {}): MarketCoinCardData {
  return {
    id: "bitcoin",
    symbol: "BTC",
    name: "Bitcoin",
    price: 97432.5,
    change24h: 2.34,
    volume24h: 34740000000,
    ...overrides,
  };
}

describe("共用格式（与两处旧实现同规则）", () => {
  it("formatPrice：≥1000 两位小数；≥1 两到四位；<1 四到六位", () => {
    expect(formatPrice(97432.5, "en")).toBe("97,432.50");
    expect(formatPrice(1655.98, "en")).toBe("1,655.98");
    expect(formatPrice(67, "en")).toBe("67.00");
    expect(formatPrice(0.175, "en")).toBe("0.1750");
    expect(formatPrice(0.000123456, "en")).toBe("0.000123");
  });

  it("formatVolume：B / M / K 分档", () => {
    expect(formatVolume(34740000000, "en")).toBe("$34.74B");
    expect(formatVolume(267000000, "en")).toBe("$267.00M");
    expect(formatVolume(18320000, "en")).toBe("$18.32M");
    expect(formatVolume(1234, "en")).toBe("$1.23K");
    expect(formatVolume(42, "en")).toBe("$42.00");
  });

  it("formatChange：正数带 +、负数带 -、两位小数", () => {
    expect(formatChange(2.34)).toBe("+2.34%");
    expect(formatChange(-0.77)).toBe("-0.77%");
    expect(formatChange(0)).toBe("+0.00%");
  });
});

describe("共用卡片 MarketCoinCard", () => {
  it("币图标在前 + 全名 + 价格 + 涨跌 + 成交量", () => {
    const html = renderToStaticMarkup(createElement(MarketCoinCard, {
      coin: coin(), locale: "en", noQuote: "No quote", volumeLabel: "24h volume",
    }));
    expect(html).toContain("cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons");
    expect(html).toContain("/128/color/btc.png");
    expect(html).toContain("BTC");
    expect(html).toContain("Bitcoin");
    expect(html).toContain("$97,432.50");
    expect(html).toContain("+2.34%");
    expect(html).toContain("24h volume");
    expect(html).toContain("$34.74B");
  });

  it("无报价显示 noQuote；无成交量时隐藏该字段；无走势线不渲染 svg", () => {
    const html = renderToStaticMarkup(createElement(MarketCoinCard, {
      coin: coin({ price: null, change24h: null, volume24h: null }),
      locale: "en", noQuote: "No quote", volumeLabel: "24h volume",
    }));
    expect(html).toContain("No quote");
    expect(html).not.toContain("24h volume");
    expect(html).not.toContain("<svg");
  });

  it("传 sparkline 时渲染迷你走势线", () => {
    const html = renderToStaticMarkup(createElement(MarketCoinCard, {
      coin: coin({ sparkline: [1, 2, 1.5, 3] }),
      locale: "en", noQuote: "No quote", volumeLabel: "24h volume",
    }));
    expect(html).toContain("<svg");
    expect(html).toContain("<polyline");
  });

  it("同一份数据在两处渲染出同一价格与成交量字符串", () => {
    const item: MarketGridItem = {
      id: "btc", symbol: "BTC", name: "Bitcoin",
      priceUsd: 97432.5, change24h: 2.34, volume24h: 34740000000,
    };
    const labels: MarketGridLabels = { title: "Live Prices", volume24h: "24h volume", noQuote: "No quote" };
    const gridHtml = renderToStaticMarkup(createElement(MarketGrid, { items: [item], labels, locale: "en" }));
    const cardHtml = renderToStaticMarkup(createElement(MarketCoinCard, {
      coin: coin(), locale: "en", noQuote: "No quote", volumeLabel: "24h volume",
    }));
    for (const s of ["$97,432.50", "+2.34%", "$34.74B"]) {
      expect(gridHtml).toContain(s);
      expect(cardHtml).toContain(s);
    }
  });
});

describe("主页 PriceBoard 用共用卡片后带币图标", () => {
  it("首屏快照渲染的卡片含币图标与价格", () => {
    const html = renderToStaticMarkup(createElement(PriceBoard, {
      locale: "en",
      initialData: {
        items: [
          { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: 97432.5, change24h: 2.34, volume24h: 34740000000, sparkline: [1, 2, 3] },
          { id: "ethereum", symbol: "ETH", name: "Ethereum", price: 1655.98, change24h: -0.77, volume24h: 12345678901, sparkline: [] },
        ],
        source: "coingecko",
        updatedAt: "2026-12-02T11:00:00.000Z",
      },
    }));
    expect(html).toContain("cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons");
    expect(html).toContain("/128/color/btc.png");
    expect(html).toContain("/128/color/eth.png");
    expect(html).toContain("$97,432.50");
    expect(html).toContain("$1,655.98");
    expect(html).toContain("$34.74B");
    expect(html).toContain("$12.35B");
  });
});

describe("PriceBoard stale 标记渲染（2026-12-05 兜底第二轮裁决 4）", () => {
  const staleInitialData = (stale: boolean) => ({
    items: [
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: 97432.5, change24h: 2.34, volume24h: 34740000000, sparkline: [1, 2, 3] },
    ],
    source: "coingecko",
    updatedAt: "2026-12-02T11:00:00.000Z",
    stale,
  });

  // #418 修复：stale 提示走 mounted 门控（rAF 后才渲染本地时间），SSR
  // 首帧 mounted=false，两端都输出 null——服务端渲染永不含标记，
  // 水合后 stale:true 才显示。本仓库无 jsdom / @testing-library/react
  //（vitest environment: node），mounted 态无法挂载断言，故分三段：
  // SSR 无标记 + 水合后文案生成 + 源码门控。
  it("SSR 首帧不渲染“行情延迟”标记（mounted 门控，水合安全）", () => {
    const staleHtml = renderToStaticMarkup(createElement(PriceBoard, {
      locale: "en",
      initialData: staleInitialData(true),
    }));
    expect(staleHtml).not.toContain("Delayed quotes");
    const freshHtml = renderToStaticMarkup(createElement(PriceBoard, {
      locale: "en",
      initialData: staleInitialData(false),
    }));
    expect(freshHtml).not.toContain("Delayed quotes");
  });

  it("水合后（mounted）stale 快照的提示文案由 formatStaleNote 生成", () => {
    const template = "Delayed quotes · data as of {time}";
    const updatedAt = "2026-12-02T11:00:00.000Z";
    const note = formatStaleNote(true, template, updatedAt, "en");
    expect(note).not.toBeNull();
    expect(note).toContain("Delayed quotes");
    expect(note).toContain(new Date(updatedAt).toLocaleTimeString("en"));
    expect(formatStaleNote(false, template, updatedAt, "en")).toBeNull();
  });

  it("PriceBoard 的 stale 提示只在 mounted 后渲染（源码门控）", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "components/PriceBoard.tsx"), "utf8");
    expect(src).toContain("const staleNote = mounted");
    expect(src).toContain("{staleNote ? (");
  });
});

async function loadMarket() {
  const m = await import("@/lib/market");
  return m.getMarketSnapshotForCoins;
}

const marketsRow = (overrides: Record<string, unknown> = {}) => ({
  id: "bitcoin", current_price: 97432.5, price_change_percentage_24h: 2.34,
  total_volume: 85000000000, sparkline_in_7d: { price: [1, 2, 3] }, ...overrides,
});

describe("唯一数据源 getMarketSnapshotForCoins", () => {
  it("主路 /coins/markets 的 total_volume（全市场）直接映射为成交量", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) return jsonResponse([marketsRow()]);
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }]);
    expect(snap.source).toBe("coingecko");
    expect(snap.items[0]?.price).toBe(97432.5);
    expect(snap.items[0]?.volume24h).toBe(85000000000);
    expect(snap.items[0]?.sparkline).toEqual([1, 2, 3]);
    expect(snap.sources?.bitcoin).toBe("coingecko");
  });

  it("主路失败时成交量优先全市场源（CoinPaprika）而非单所源（Kraken）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 97000, percent_change_24h: 2.0, volume_24h: 85000000000 } } });
        }
        if (url.includes("kraken")) {
          return jsonResponse({
            error: [], result: { XBTUSD: { c: ["97000", "1"], o: "95000", v: ["100", "2670"], p: ["96000", "100000"] } },
          });
        }
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }]);
    expect(snap.items[0]?.price).toBeCloseTo(97000);
    // 全市场量（CoinPaprika $85B）胜出，不取 Kraken 单所量（2670 × 100000 = $267M）。
    expect(snap.items[0]?.volume24h).toBe(85000000000);
  });

  it("只有单所源能给量时仍用单所量（最后兜底，不编造、不留空）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("kraken")) {
          return jsonResponse({
            error: [], result: { XBTUSD: { c: ["97000", "1"], o: "95000", v: ["100", "2670"], p: ["96000", "100000"] } },
          });
        }
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins([{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }]);
    expect(snap.items[0]?.price).toBeCloseTo(97000);
    expect(snap.items[0]?.volume24h).toBeCloseTo(2670 * 100000);
  });

  it("lazyEngine：批量源覆盖全部币种时不问逐币源（浏览器页子请求预算）", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coins/markets")) throw new Error("markets down");
        if (url.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 97000, usd_24h_change: 2 } });
        }
        if (url.includes("binance")) {
          return jsonResponse([{ symbol: "BTCUSDT", lastPrice: "97000", priceChangePercent: "2.0", quoteVolume: "1370000000" }]);
        }
        throw new Error("network down");
      }),
    );
    const getMarketSnapshotForCoins = await loadMarket();
    const snap = await getMarketSnapshotForCoins(
      [{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }],
      { lazyEngine: true },
    );
    expect(snap.items[0]?.price).toBeCloseTo(97000);
    // lazy 模式跳过单独补量：成交量取批量源首个可用值——CoinGecko simple/price 无量字段，
    // CoinLore 踢出后无全市场量兜底，取 Binance 单所 quoteVolume $1.37B。
    expect(snap.items[0]?.volume24h).toBe(1370000000);
    expect(seen.some((u) => u.includes("kraken"))).toBe(false);
    expect(seen.some((u) => u.includes("coinpaprika"))).toBe(false);
  });
});
