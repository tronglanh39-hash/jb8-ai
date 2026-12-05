/**
 * ChainWall 看板化（2026-12-02，OKLink 指标口径）定向测试。
 *
 * hermetic 单元测试：组件只接 props、不调适配器、不访问网络，
 * 用 react-dom/server 的 renderToStaticMarkup 渲染首屏 HTML 断言
 * （与 tests/p2-c-home-modules.test.ts 同模式；vitest 环境为 node）。
 *
 * 覆盖的硬规则：
 * - 市值 / 流通量真实值渲染（紧凑美元 / 紧凑数量 + 币种符号），不编数；
 * - 流通量为 null 时该行不渲染（不显示假数，也不占“不支持”位）；
 * - 与 ETH 共用 coingeckoId 的链（marketCapShared=true）流通量行不渲染、
 *   市值行显示“不支持”（2026-12-03 视觉修复打包 lane ⑧：此前市值行整行
 *   不渲染，L2 卡 5 行、其余卡 6 行；现统一行数，绝不取 ETH 的值顶替）；
 * - 总交易数 / TPS / 24h 链上笔数无数据源：组件无此类行、不渲染；
 * - 24h 成交额保持交易所成交额口径（标签仍为 "24h volume"，
 *   不改标成链上交易量）；平均费无数据源时仍显示 notSupported；
 * - 链卡片仍是 ?chain= 链接；本地筛选语义不变。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ChainWall,
  filterChains,
  type ChainWallItem,
  type ChainWallLabels,
} from "@/components/explorer/ChainWall";

const labels: ChainWallLabels = {
  title: "Supported chains",
  searchLabel: "Search chains",
  searchPlaceholder: "Search by chain name or symbol",
  clearSearch: "Clear",
  noMatch: "No chains match your search",
  noChains: "No chains available",
  allChains: "All chains",
  selected: "Selected",
  price: "Price",
  latestBlock: "Latest block",
  avgFee: "Average fee",
  volume24h: "24h volume",
  marketCap: "Market cap",
  circulatingSupply: "Circulating supply",
  notSupported: "Not supported",
  noData: "Not available",
  dataSource: "Data source",
  priceSource: "Price source",
  viewChain: "View chain",
};

function item(overrides: Partial<ChainWallItem> = {}): ChainWallItem {
  return {
    id: "eth",
    name: "Ethereum",
    symbol: "ETH",
    source: "Ethereum public RPC",
    priceUsd: 1655.98,
    priceChange24h: 0.77,
    priceSource: "CoinGecko",
    latestBlock: 26525079,
    avgFeeUsd: null,
    avgFeeDisplay: null,
    volume24h: 34740000000,
    marketCapUsd: 202469326032,
    circulatingSupply: 120440000,
    marketCapShared: false,
    ...overrides,
  };
}

function render(chains: ChainWallItem[], selectedChain: string | null = null): string {
  return renderToStaticMarkup(
    createElement(ChainWall, { locale: "en", chains, selectedChain, labels }),
  );
}

describe("ChainWall 看板化：市值 / 流通量", () => {
  it("市值与流通量真实值渲染：紧凑美元 + 紧凑数量配币种符号", () => {
    const html = render([item()]);
    expect(html).toContain("Market cap");
    expect(html).toContain("$202.47B");
    expect(html).toContain("Circulating supply");
    expect(html).toContain("120.44M ETH");
  });

  it("流通量为 null 时该行不渲染（不编数、不占位）；市值行仍按既有语义显示 Not supported", () => {
    const html = render([item({ circulatingSupply: null, marketCapUsd: null })]);
    expect(html).not.toContain("Circulating supply");
    expect(html).toContain("Market cap");
    expect(html).toContain("Not supported");
  });

  it("流通量真实零值渲染 0（与缺数据区分）", () => {
    const html = render([item({ circulatingSupply: 0 })]);
    expect(html).toContain("Circulating supply");
    expect(html).toContain("0 ETH");
  });

  it("市值真实零值渲染 $0（与失败态区分）", () => {
    const html = render([item({ marketCapUsd: 0 })]);
    expect(html).toContain("$0");
  });
});

describe("ChainWall 看板化：共用 id 链市值行显示“不支持”、流通量行不渲染", () => {
  it("marketCapShared=true 时市值行显示 Not supported、流通量行不渲染，即使误传了 ETH 的值", () => {
    const html = render([
      item({ id: "arbitrum", name: "Arbitrum", symbol: "ARB", marketCapShared: true }),
    ]);
    expect(html).toContain("Market cap");
    expect(html).toContain("Not supported");
    expect(html).not.toContain("Circulating supply");
    expect(html).not.toContain("$202.47B");
    expect(html).not.toContain("120.44M");
    // 其余真实行照常：币价 / 成交额 / 最新块
    expect(html).toContain("$1,655.98");
    expect(html).toContain("$34.74B");
    expect(html).toContain("#26,525,079");
  });

  it("Base / Optimism 同理：共享标志只影响市值行文案与流通量行", () => {
    for (const id of ["base", "optimism"]) {
      const html = render([item({ id, name: id, symbol: "ETH", marketCapShared: true })]);
      expect(html).toContain("Market cap");
      expect(html).toContain("Not supported");
      expect(html).not.toContain("Circulating supply");
    }
  });

});

describe("ChainWall 链卡恒显（2026-12-04 方案 A）：已启用链全空也成卡", () => {
  const emptyItem = (): ChainWallItem =>
    item({
      id: "polygon",
      name: "Polygon",
      symbol: "POL",
      priceUsd: null,
      priceChange24h: null,
      priceSource: null,
      latestBlock: null,
      avgFeeUsd: null,
      avgFeeDisplay: null,
      volume24h: null,
      marketCapUsd: null,
      circulatingSupply: null,
      marketCapShared: false,
    });

  it("全空链卡仍渲染：币价/成交额/最新块显示 Not available，市值/平均费显示 Not supported，绝不编数", () => {
    const html = render([emptyItem()]);
    expect(html).toContain("Polygon");
    expect(html).toContain("/en/explorer?chain=polygon");
    expect(html).toContain("Price");
    expect(html).toContain("Latest block");
    expect(html).toContain("24h volume");
    expect(html.match(/Not available/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain("Not supported");
    expect(html).not.toContain("$0");
    expect(html).not.toContain("#0");
  });

  it("共用链误传的市值 / 流通量仍成卡，但误传值不显示为真实值", () => {
    const sharedOnly = item({
      id: "arbitrum",
      name: "Arbitrum",
      symbol: "ARB",
      priceUsd: null,
      priceChange24h: null,
      priceSource: null,
      latestBlock: null,
      volume24h: null,
      marketCapUsd: 202469326032,
      circulatingSupply: 120440000,
      marketCapShared: true,
    });
    const html = render([sharedOnly]);
    expect(html).toContain("Arbitrum");
    expect(html).toContain("Market cap");
    expect(html).toContain("Not supported");
    expect(html).not.toContain("Circulating supply");
    expect(html).not.toContain("$202.47B");
    expect(html).not.toContain("120.44M");
  });

  it("仅流通量有真实值也成卡且流通量行渲染", () => {
    const onlySupply = item({
      priceUsd: null,
      priceChange24h: null,
      priceSource: null,
      latestBlock: null,
      volume24h: null,
      marketCapUsd: null,
      circulatingSupply: 120440000,
    });
    const html = render([onlySupply]);
    expect(html).toContain("Ethereum");
    expect(html).toContain("Circulating supply");
    expect(html).toContain("120.44M ETH");
  });

  it("搜索过滤仍生效：全空链卡可被搜到，无匹配时 filterChains 返回空", () => {
    const chains = [emptyItem(), item({ id: "btc", name: "Bitcoin", symbol: "BTC" })];
    expect(filterChains(chains, "poly")).toHaveLength(1);
    expect(filterChains(chains, "poly")[0].id).toBe("polygon");
    expect(filterChains(chains, "zzz")).toHaveLength(0);
    const html = render(chains);
    expect(html).toContain("Polygon");
    expect(html).toContain("Bitcoin");
  });
});

describe("ChainWall 看板化：缺指标不渲染假数，交互逻辑不变", () => {
  it("无总交易数 / TPS / 24h 链上笔数行：卡片不含这些文案", () => {
    const html = render([item()]);
    expect(html).not.toMatch(/Total transactions/i);
    expect(html).not.toMatch(/TPS/);
    expect(html).not.toContain("24h transactions");
    expect(html).not.toContain("on-chain volume");
  });

  it("24h 成交额标签仍为 24h volume（交易所成交额口径，不改标链上交易量）", () => {
    const html = render([item()]);
    expect(html).toContain("24h volume");
    expect(html).toContain("$34.74B");
  });

  it("平均费无数据源时仍显示 Not supported", () => {
    const html = render([item()]);
    expect(html).toContain("Average fee");
    expect(html).toContain("Not supported");
  });

  it("链卡片仍是 ?chain= 链接；本地筛选语义不变", () => {
    const html = render([item()], "eth");
    expect(html).toContain("/en/explorer?chain=eth");
    expect(html).toContain('aria-current="true"');
    const chains = [item(), item({ id: "btc", name: "Bitcoin", symbol: "BTC" })];
    expect(filterChains(chains, "bit")).toHaveLength(1);
    expect(filterChains(chains, "bit")[0].id).toBe("btc");
    expect(filterChains(chains, "")).toHaveLength(2);
  });

  it("向后兼容：挂载页未传新字段时不报错，市值行仍显示 Not supported", () => {
    const legacy = item();
    delete legacy.circulatingSupply;
    delete legacy.marketCapShared;
    const legacyLabels = { ...labels };
    delete legacyLabels.circulatingSupply;
    const html = renderToStaticMarkup(
      createElement(ChainWall, { locale: "en", chains: [legacy], selectedChain: null, labels: legacyLabels }),
    );
    expect(html).toContain("Market cap");
    expect(html).toContain("Not supported");
    expect(html).not.toContain("Circulating supply");
    expect(html).toContain("$1,655.98");
  });

  it("网格列数按现有响应式走：1 / sm:2 / lg:3", () => {
    const html = render([item()]);
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("sm:grid-cols-2");
    expect(html).toContain("lg:grid-cols-3");
  });
});
