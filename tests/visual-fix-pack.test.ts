/**
 * 视觉修复打包 lane（换色 C 队列 C，2026-12-03）定向测试。
 *
 * hermetic 单元测试：组件只接 props、不取数、不访问网络，用
 * react-dom/server 的 renderToStaticMarkup 渲染首屏 HTML 断言
 * （与 tests/chainwall-dashboard.test.ts 同模式；next/link 在
 * node 环境可静态渲染，见 tests/p2-e-h5.test.ts）。
 *
 * 覆盖：
 * - ⑦ 推荐卡数字区：每个“分隔符 + 指标”包成 whitespace-nowrap 单元，
 *   分隔符不孤悬行尾、指标不被拦腰截断；
 * - ⑨ 浏览器行情卡：首屏 6 币图标 eager（loading eager + fetchPriority high），
 *   不再 lazy 迟到；图标外有淡底占位圆盘；
 * - ⑩ 行情网格桌面 3 列（移动 2 列）；概览卡列数按实际卡数取（3 卡取 3 列）。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PlatformCard from "@/app/[locale]/apps/PlatformCard";
import MarketGrid, { type MarketGridItem, type MarketGridLabels } from "@/components/explorer/MarketGrid";
import { HomeModules, type ExplorerOverview, type HomeModulesLabels } from "@/components/explorer/HomeModules";

const marketLabels: MarketGridLabels = {
  title: "Live Prices",
  volume24h: "24h volume",
  noQuote: "No quote",
};

function marketItem(overrides: Partial<MarketGridItem> = {}): MarketGridItem {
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

const homeLabels: HomeModulesLabels = {
  overviewTitle: "Overview",
  price: "Price",
  marketCap: "Market cap",
  tps: "TPS",
  gas: "Gas price",
  latestBlock: "Latest block",
  latestTxs: "Latest transactions",
  hotTokens: "Popular tokens",
  noData: "Not available",
  loadFailed: "Couldn't load this section.",
  retry: "Retry",
  viewAll: "View all",
  from: "From",
  to: "To",
  amount: "Amount",
  volume24h: "24h volume",
  change24h: "24h change",
  priceSource: "Price source",
  statusSuccess: "Success",
  statusFailed: "Failed",
  statusPending: "Pending",
};

function overview(overrides: Partial<ExplorerOverview> = {}): ExplorerOverview {
  return {
    chainName: "Ethereum",
    chainSymbol: "ETH",
    priceUsd: 1655.98,
    priceChange24h: 0.77,
    priceSource: "CoinGecko",
    marketCapUsd: 202469326032,
    tps: null,
    gasDisplay: null,
    latestBlock: 26525079,
    failed: false,
    ...overrides,
  };
}

describe("⑦ 推荐卡数字区不断行不断意", () => {
  it("分隔符 + 指标包成 nowrap 单元：评价 / 浏览 / 热度 / 点击各一单元", () => {
    const html = renderToStaticMarkup(
      createElement(PlatformCard, {
        locale: "en",
        platform: {
          slug: "binance",
          name: "Binance",
          tagline: "",
          description: "World's largest crypto exchange.",
          logoPath: "/platforms/binance.svg",
          category: "cex",
          isAdult: false,
        },
        rating: 4.5,
        reviewCount: 22,
        clicks: 651,
        views: 100,
        hotness: 742,
        categoryLabel: "CEX",
      }),
    );
    const units = html.match(/inline-flex items-center gap-2 whitespace-nowrap/g) ?? [];
    expect(units.length).toBe(4);
    // 旧结构：点击组是 ml-auto flex（分隔符与指标可分离换行），已不存在。
    expect(html).not.toContain("ml-auto flex items-center gap-2");
    // 指标本身仍在：评价数、浏览、热度、点击（数字包在 tabular-nums span
    // 内，标签与数字之间隔着标签，故分开断言）。
    expect(html).toContain(">22<");
    expect(html).toContain("reviews");
    expect(html).toContain(">100<");
    expect(html).toContain("views");
    expect(html).toContain("Hotness");
    expect(html).toContain(">742<");
    expect(html).toContain(">651<");
    expect(html).toContain("clicks");
  });
});

describe("⑨ 浏览器行情卡币图标首屏立即加载", () => {
  it("MarketGrid 全部卡片 eager：loading eager + fetchPriority high，带占位圆盘", () => {
    const html = renderToStaticMarkup(
      createElement(MarketGrid, {
        items: [
          marketItem(),
          marketItem({ id: "eth", symbol: "ETH", name: "Ethereum", priceUsd: 1655.98, change24h: -0.77, volume24h: 12345678901 }),
        ],
        labels: marketLabels,
        locale: "en",
      }),
    );
    expect(html).toContain('loading="eager"');
    expect(html).toContain('fetchPriority="high"');
    expect(html).not.toContain('loading="lazy"');
    // 占位圆盘：图片外包 bg-white/10 圆底，加载前不留空白。
    expect(html).toContain("bg-white/10");
  });
});

describe("⑩ 浏览器页桌面布局按宽度排布", () => {
  it("行情网格：移动 2 列、桌面 3 列", () => {
    const html = renderToStaticMarkup(
      createElement(MarketGrid, { items: [marketItem()], labels: marketLabels, locale: "en" }),
    );
    expect(html).toContain("grid-cols-2");
    expect(html).toContain("sm:grid-cols-3");
  });

  it("概览卡 3 卡（价格 / 市值 / 最新块）取 lg 3 列，不留右侧两列空白", () => {
    const html = renderToStaticMarkup(
      createElement(HomeModules, {
        locale: "en",
        chainId: "eth",
        overview: overview(),
        latestTxs: [],
        txsFailed: false,
        hotTokens: [],
        tokensFailed: false,
        labels: homeLabels,
      }),
    );
    expect(html).toContain("lg:grid-cols-3");
    expect(html).not.toContain("lg:grid-cols-5");
  });

  it("概览卡 5 卡时仍取 lg 5 列", () => {
    const html = renderToStaticMarkup(
      createElement(HomeModules, {
        locale: "en",
        chainId: "eth",
        overview: overview({ tps: 21.2, gasDisplay: "0.043 Gwei" }),
        latestTxs: [],
        txsFailed: false,
        hotTokens: [],
        tokensFailed: false,
        labels: homeLabels,
      }),
    );
    expect(html).toContain("lg:grid-cols-5");
  });
});
