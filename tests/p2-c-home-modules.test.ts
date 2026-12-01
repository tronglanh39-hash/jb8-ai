/**
 * P2-C（E-4 链选择器 + E-5 浏览器首页模块）测试。
 *
 * 全部为 hermetic 单元测试：组件只接 props、不调适配器、不访问网络，
 * 用 react-dom/server 的 renderToStaticMarkup 渲染首屏 HTML 断言
 * （与 tests/communities-five.test.ts、tests/p1-a-group.test.ts 同模式；
 * vitest 环境为 node，无 jsdom/testing-library）。
 *
 * 覆盖的硬规则：
 * - 无数据的链卡不渲染；失败态显示 noData，绝不显示 $0；
 * - 真实零值（$0.00 / 0）正常渲染，与失败态明确区分；
 * - 链选择走 `?chain=` 链接（可分享 / 回退）；搜索只做本地过滤；
 * - 概览卡只渲染有真实值的项；双栏各至多 6 条；空列表的模块隐藏；
 * - 失败的模块显示 loadFailed + 重试，不显示空表、不编数。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ChainWall,
  chainHasRealData,
  filterChains,
  formatUsd,
  type ChainWallItem,
  type ChainWallLabels,
} from "@/components/explorer/ChainWall";
import {
  HomeModules,
  truncateMiddle,
  type ExplorerOverview,
  type HomeModulesLabels,
  type HotTokenItem,
  type LatestBlockItem,
  type LatestTxItem,
} from "@/components/explorer/HomeModules";

const wallLabels: ChainWallLabels = {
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
  notSupported: "Not supported",
  noData: "Not available",
  dataSource: "Data source",
  priceSource: "Price source",
  viewChain: "View chain",
};

const homeLabels: HomeModulesLabels = {
  overviewTitle: "Overview",
  price: "Price",
  marketCap: "Market cap",
  tps: "TPS",
  gas: "Gas price",
  latestBlock: "Latest block",
  latestBlocks: "Latest blocks",
  latestTxs: "Latest transactions",
  hotTokens: "Popular tokens",
  noData: "Not available",
  loadFailed: "Couldn't load this section.",
  loadPartial: "Some data didn't finish loading.",
  retry: "Retry",
  viewAll: "View all",
  txCount: "Transactions",
  producer: "Producer",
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

function wallItem(overrides: Partial<ChainWallItem> = {}): ChainWallItem {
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
    avgFeeDisplay: "0.043 Gwei",
    volume24h: 34740000000,
    marketCapUsd: null,
    ...overrides,
  };
}

function overview(overrides: Partial<ExplorerOverview> = {}): ExplorerOverview {
  return {
    chainName: "Ethereum",
    chainSymbol: "ETH",
    priceUsd: 1655.98,
    priceChange24h: 0.77,
    priceSource: "CoinGecko",
    marketCapUsd: 202469326032,
    tps: 21.2,
    gasDisplay: "0.043 Gwei",
    latestBlock: 26525079,
    failed: false,
    ...overrides,
  };
}

function blockItem(height: number): LatestBlockItem {
  return {
    height,
    hash: `0x${"ab".repeat(32)}`,
    age: "12 secs ago",
    timestamp: "2026-11-30T05:00:00.000Z",
    txCount: 142,
    producer: "Titan Builder",
    source: "Ethereum public RPC",
  };
}

function txItem(hash: string): LatestTxItem {
  return {
    hash,
    age: "25 secs ago",
    timestamp: "2026-11-30T05:00:00.000Z",
    from: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
    to: "0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe",
    amountDisplay: "0.0707 ETH",
    status: "success",
    source: "Ethereum public RPC",
  };
}

function tokenItem(symbol: string): HotTokenItem {
  return {
    symbol,
    name: "Tether USD",
    contractAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    priceUsd: 0.999369,
    change24h: 0.01,
    volume24h: 34740000000,
    priceSource: "CoinGecko",
  };
}

function renderWall(props: Partial<Parameters<typeof ChainWall>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(ChainWall, {
      locale: "en",
      chains: [wallItem()],
      selectedChain: null,
      labels: wallLabels,
      ...props,
    }),
  );
}

function renderHome(props: Partial<Parameters<typeof HomeModules>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(HomeModules, {
      locale: "en",
      chainId: "eth",
      overview: overview(),
      latestBlocks: [blockItem(26525079)],
      blocksFailed: false,
      blocksPartial: false,
      latestTxs: [txItem(`0x${"11".repeat(32)}`)],
      txsFailed: false,
      hotTokens: [tokenItem("USDT")],
      tokensFailed: false,
      labels: homeLabels,
      ...props,
    }),
  );
}

describe("chainHasRealData / filterChains（纯函数）", () => {
  it("三项全为 null 的链卡无真实数据", () => {
    expect(
      chainHasRealData(
        wallItem({ priceUsd: null, priceChange24h: null, priceSource: null, latestBlock: null, avgFeeUsd: null, avgFeeDisplay: null, volume24h: null, marketCapUsd: null }),
      ),
    ).toBe(false);
  });

  it("真实零值（币价 $0）算有数据，不与失败态混淆", () => {
    expect(
      chainHasRealData(
        wallItem({ priceUsd: 0, priceChange24h: null, priceSource: null, latestBlock: null, avgFeeUsd: null, avgFeeDisplay: null }),
      ),
    ).toBe(true);
    expect(chainHasRealData(wallItem({ latestBlock: 0, priceUsd: null, avgFeeUsd: null, avgFeeDisplay: null }))).toBe(true);
  });

  it("按链名 / 符号 / id 搜索，大小写不敏感", () => {
    const items = [
      wallItem({ id: "eth", name: "Ethereum", symbol: "ETH" }),
      wallItem({ id: "tron", name: "TRON", symbol: "TRX" }),
    ];
    expect(filterChains(items, "tron")).toHaveLength(1);
    expect(filterChains(items, "ETH")).toHaveLength(1);
    expect(filterChains(items, "  ")).toHaveLength(2);
    expect(filterChains(items, "zzz")).toHaveLength(0);
  });
});

describe("formatUsd / truncateMiddle", () => {
  it("真实零值渲染 $0.00", () => {
    expect(formatUsd(0)).toBe("$0.00");
  });

  it("正常币价按千分位渲染", () => {
    expect(formatUsd(1655.98)).toBe("$1,655.98");
  });

  it("哈希中间截断、短值原样", () => {
    expect(truncateMiddle(`0x${"ab".repeat(32)}`, 10, 8)).toBe("0xabababab…abababab");
    expect(truncateMiddle("ETH")).toBe("ETH");
  });
});

describe("ChainWall（E-4）", () => {
  it("渲染三项真实数据：币价 + 24h 涨跌 + 最新块 + 平均费展示串 + 来源标注", () => {
    const html = renderWall();
    expect(html).toContain("$1,655.98");
    expect(html).toContain("+0.77%");
    expect(html).toContain("#26,525,079");
    expect(html).toContain("0.043 Gwei");
    expect(html).toContain("CoinGecko");
    expect(html).toContain("Ethereum public RPC");
    expect(html).not.toContain("Not available");
  });

  it("三项全为 null 的链卡不渲染", () => {
    const html = renderWall({
      chains: [
        wallItem({ id: "eth", priceUsd: null, priceChange24h: null, priceSource: null, latestBlock: null, avgFeeUsd: null, avgFeeDisplay: null, volume24h: null, marketCapUsd: null }),
      ],
    });
    expect(html).not.toContain("Ethereum");
    expect(html).not.toContain("$0");
  });

  it("失败的币价显示 noData、不显示 $0；其余真实项仍渲染", () => {
    const html = renderWall({
      chains: [wallItem({ priceUsd: null, priceChange24h: null, priceSource: null })],
    });
    expect(html).toContain("Not available");
    expect(html).not.toContain("$0.00");
    expect(html).toContain("#26,525,079");
  });

  it("真实零值币价渲染 $0.00（与失败态区分）", () => {
    const html = renderWall({ chains: [wallItem({ priceUsd: 0, priceChange24h: 0, priceSource: "CoinGecko" })] });
    expect(html).toContain("$0.00");
    expect(html).toContain("0.00%");
  });

  it("选链链接含 ?chain= 参数；选中链有 aria-current 与“全部链”回退链接", () => {
    const html = renderWall({ selectedChain: "eth" });
    expect(html).toContain("/en/explorer?chain=eth");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("All chains");
    expect(html).toContain('href="/en/explorer"');
  });

  it("未选中时不出现“全部链”链接；搜索框存在", () => {
    const html = renderWall({ selectedChain: null });
    expect(html).not.toContain("All chains");
    expect(html).toContain('type="search"');
    expect(html).toContain("Search by chain name or symbol");
  });

  it("chains 为空时显示 noChains，不渲染卡片", () => {
    const html = renderWall({ chains: [] });
    expect(html).toContain("No chains available");
    expect(html).not.toContain("/en/explorer?chain=");
  });
});

describe("ChainWall 密度（2026-12-01 浏览器改版，OKLink 取舍）", () => {
  it("新增行：24h 成交量真实值 + 市值无数据源显示 Not supported + 卡片头部币图标", () => {
    const html = renderWall();
    expect(html).toContain("24h volume");
    expect(html).toContain("$34.74B");
    expect(html).toContain("Market cap");
    expect(html).toContain("Not supported");
    expect(html).toContain("cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons");
    expect(html).toContain("/128/color/eth.png");
  });

  it("成交量为 null 时显示 noData（取数缺口）；市值仍为 Not supported", () => {
    const html = renderWall({ chains: [wallItem({ volume24h: null })] });
    expect(html).toContain("Not available");
    expect(html).toContain("Not supported");
    expect(html).toContain("$1,655.98");
  });

  it("Gas 无数据源时显示 Not supported（不再是 noData）；其余真实项仍渲染", () => {
    const html = renderWall({ chains: [wallItem({ avgFeeDisplay: null, avgFeeUsd: null })] });
    expect(html).toContain("Average fee");
    expect(html).toContain("Not supported");
    expect(html).not.toContain("Not available");
    expect(html).toContain("#26,525,079");
  });

  it("市值真实值渲染紧凑美元；成交量真实零值渲染 $0", () => {
    const html = renderWall({ chains: [wallItem({ marketCapUsd: 202469326032, volume24h: 0 })] });
    expect(html).toContain("$202.47B");
    expect(html).toContain("$0");
    expect(html).not.toContain("Not supported");
  });
});

describe("HomeModules（E-5）", () => {
  it("概览卡五项全渲染：币价 / 市值 / TPS / Gas / 最新块", () => {
    const html = renderHome();
    expect(html).toContain("$1,655.98");
    expect(html).toContain("$202.47B");
    expect(html).toContain("21.2");
    expect(html).toContain("0.043 Gwei");
    expect(html).toContain("#26,525,079");
  });

  it("无市值 / TPS / Gas 数据源时对应卡片不渲染、不编数", () => {
    const html = renderHome({ overview: overview({ marketCapUsd: null, tps: null, gasDisplay: null }) });
    expect(html).not.toContain("Market cap");
    expect(html).not.toContain("TPS");
    expect(html).not.toContain("Gas price");
    expect(html).toContain("$1,655.98");
  });

  it("概览整体失败时显示 loadFailed + 重试，不渲染任何 $0 卡片", () => {
    const html = renderHome({ overview: overview({ failed: true }) });
    expect(html).toContain("Couldn&#x27;t load this section.");
    expect(html).toContain("Retry");
    expect(html).not.toContain("$0.00");
  });

  it("概览真实零值币价渲染 $0.00（与失败态区分）", () => {
    const html = renderHome({ overview: overview({ priceUsd: 0, priceChange24h: 0 }) });
    expect(html).toContain("$0.00");
  });

  it("最新区块双栏：7 条输入只渲染 6 条；txCount 为 null 时不写笔数", () => {
    const blocks = Array.from({ length: 7 }, (_, i) => blockItem(26525079 - i));
    const html = renderHome({ latestBlocks: blocks });
    expect(html).toContain("#26,525,079");
    expect(html).toContain("#26,525,074");
    expect(html).not.toContain("#26,525,073");
    const nullCount = renderHome({ latestBlocks: [{ ...blockItem(26525079), txCount: null }] });
    expect(nullCount).not.toContain("Transactions:");
  });

  it("最新交易行含截断哈希、From/To、金额与成功徽章，链接走 result?type=tx", () => {
    const html = renderHome();
    expect(html).toContain("Success");
    expect(html).toContain("0.0707 ETH");
    expect(html).toContain("/en/explorer/result?q=0x");
    expect(html).toContain("type=tx");
    expect(html).toContain("type=block");
  });

  it("空列表的模块隐藏（不渲染空表）；失败的模块显示 loadFailed", () => {
    const hidden = renderHome({ latestBlocks: [], latestTxs: [], hotTokens: [] });
    expect(hidden).not.toContain("Latest blocks");
    expect(hidden).not.toContain("Latest transactions");
    expect(hidden).not.toContain("Popular tokens");
    const failed = renderHome({ latestBlocks: [], blocksFailed: true });
    expect(failed).toContain("Latest blocks");
    expect(failed).toContain("Couldn&#x27;t load this section.");
  });

  it("全部无数据时整个组件渲染为空", () => {
    const html = renderHome({ overview: null, latestBlocks: [], latestTxs: [], hotTokens: [] });
    expect(html).toBe("");
  });

  it("热门代币：无合约地址时不给空链接；无报价显示 noData", () => {
    const html = renderHome({
      hotTokens: [{ ...tokenItem("USDT"), contractAddress: null, priceUsd: null, change24h: null, volume24h: null, priceSource: null }],
    });
    expect(html).toContain("USDT");
    expect(html).toContain("Not available");
    expect(html).not.toContain("type=token");
  });

  it("热门代币有合约地址时链接走 result?type=token", () => {
    const html = renderHome();
    expect(html).toContain("type=token");
    expect(html).toContain("$0.999369");
  });
});

describe("HomeModules 部分加载提示（2026-12-01，ETH 部分渲染）", () => {
  it("1 条区块 + blocksPartial=true：显示部分提示小字 + 重试链接 + 该 1 条区块行", () => {
    const html = renderHome({ latestBlocks: [blockItem(26525079)], blocksFailed: false, blocksPartial: true });
    expect(html).toContain("Some data didn&#x27;t finish loading.");
    expect(html).toContain("Retry");
    expect(html).toContain("/en/explorer?chain=eth");
    expect(html).toContain("#26,525,079");
    expect(html).not.toContain("Couldn&#x27;t load this section.");
  });

  it("6 条区块 + blocksPartial=false：不显示部分提示", () => {
    const blocks = Array.from({ length: 6 }, (_, i) => blockItem(26525079 - i));
    const html = renderHome({ latestBlocks: blocks, blocksPartial: false });
    expect(html).not.toContain("didn&#x27;t finish loading");
    expect(html).toContain("#26,525,079");
    expect(html).toContain("#26,525,074");
  });

  it("0 条区块 + blocksFailed=true：显示失败横幅、不显示部分提示", () => {
    const html = renderHome({ latestBlocks: [], blocksFailed: true, blocksPartial: false });
    expect(html).toContain("Couldn&#x27;t load this section.");
    expect(html).not.toContain("didn&#x27;t finish loading");
  });
});
