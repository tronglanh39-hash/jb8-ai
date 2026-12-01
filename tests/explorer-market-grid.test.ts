/**
 * 浏览器行情区 MarketGrid 测试（2026-12-01 浏览器改版）。
 *
 * hermetic 单元测试：组件只接 props、不取数、不访问网络，用
 * react-dom/server 的 renderToStaticMarkup 渲染首屏 HTML 断言
 * （与 tests/p2-c-home-modules.test.ts 同模式）。
 *
 * 覆盖：2 列网格、简称 + 币图标在前、全名、价格、24h 涨跌、24h 成交量；
 * 无报价显示 noQuote、无成交量时隐藏该字段（与主页 PriceBoard 同规则）；
 * 空列表不渲染。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MarketGrid, { type MarketGridItem, type MarketGridLabels } from "@/components/explorer/MarketGrid";

const labels: MarketGridLabels = {
  title: "Live Prices",
  volume24h: "24h volume",
  noQuote: "No quote",
};

function item(overrides: Partial<MarketGridItem> = {}): MarketGridItem {
  return {
    id: "btc",
    symbol: "BTC",
    name: "Bitcoin",
    priceUsd: 97432.5,
    change24h: 2.34,
    volume24h: 34740000000,
    ...overrides,
  };
}

function render(items: MarketGridItem[]): string {
  return renderToStaticMarkup(createElement(MarketGrid, { items, labels, locale: "en" }));
}

describe("MarketGrid（浏览器行情区，2026-12-01）", () => {
  it("2 列网格：简称 + 币图标在前、全名、价格、24h 涨跌、24h 成交量", () => {
    const html = render([
      item(),
      item({ id: "eth", symbol: "ETH", name: "Ethereum", priceUsd: 1655.98, change24h: -0.77, volume24h: 12345678901 }),
    ]);
    expect(html).toContain("Live Prices");
    expect(html).toContain("grid-cols-2");
    expect(html).toContain("BTC");
    expect(html).toContain("Bitcoin");
    expect(html).toContain("$97,432.50");
    expect(html).toContain("+2.34%");
    expect(html).toContain("24h volume");
    expect(html).toContain("$34.74B");
    expect(html).toContain("ETH");
    expect(html).toContain("Ethereum");
    expect(html).toContain("$1,655.98");
    expect(html).toContain("-0.77%");
    expect(html).toContain("$12.35B");
    // 币图标：jsdelivr cryptocurrency-icons，按符号小写。
    expect(html).toContain("cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons");
    expect(html).toContain("/128/color/btc.png");
    expect(html).toContain("/128/color/eth.png");
  });

  it("无报价显示 noQuote；无成交量时隐藏该字段", () => {
    const html = render([item({ priceUsd: null, change24h: null, volume24h: null })]);
    expect(html).toContain("No quote");
    expect(html).not.toContain("24h volume");
    expect(html).toContain("BTC");
    expect(html).toContain("Bitcoin");
  });

  it("空列表不渲染", () => {
    expect(render([])).toBe("");
  });
});
