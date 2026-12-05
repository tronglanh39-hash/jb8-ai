/**
 * 交易所储备三线图渲染测试（CexReserves + HomeModules 接线）。
 *
 * 全部为 hermetic 单元测试：组件只接 props、不调适配器、不访问网络，
 * 用 react-dom/server 的 renderToStaticMarkup 渲染首屏 HTML 断言
 * （与 tests/p2-c-home-modules.test.ts 同模式；vitest 环境为 node，
 * 无 jsdom/testing-library）。
 *
 * 夹具数值 = 2026-12-02 生产 D1 种子行的读回值（快照日 2026-12-02），
 * 与 /protocols tvl 逐家核对一致。30D 净流入夹具为 null（生产 D1 尚无
 * 081 列，待首次采集后出数；本测试验待接通空态，不编数）。
 *
 * 覆盖的硬规则：
 * - 标题/快照日/头部汇总在位（总储备与 24H 净流入为 5 家真实求和）；
 * - 主线（总储备）节点值芯片按低→高排列（Gate.io 最左、Binance 最右）；
 * - 24H 负值节点标红（Binance/Bybit/Gate.io 净流出为负）；
 * - 30D 无数据时待接通（按钮禁用 + 提示），不编数；
 * - Coinbase/Kraken 进未公开 PoR 条，不参与排名；
 * - 逐所 DefiLlama 来源 + PoR 链接在位；
 * - 口径说明在位；画布横向滚动（390px 不撑破）；
 * - null 指标绝不显示 $0；空行渲染为空；
 * - 有快照时看板替换概览卡位置；无快照时回退旧概览卡；
 * - 最新区块栏不再渲染。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CexReserves, type CexReservesLabels } from "@/components/explorer/CexReserves";
import {
  HomeModules,
  type ExplorerOverview,
  type HomeModulesLabels,
  type HotTokenItem,
  type LatestTxItem,
} from "@/components/explorer/HomeModules";
import type { CexReserveRow, CexReservesSnapshot } from "@/lib/cex-reserves";

const cexLabels: CexReservesLabels = {
  title: "CEX Exchange Reserves & Net Flow",
  lineReserves: "Total reserves",
  line24h: "24H net inflow",
  line30d: "30D net inflow",
  showLine: "Show",
  hideLine: "Hide",
  noPorTitle: "No public proof of reserves",
  noPorNote: "These exchanges do not publish wallet addresses, so no on-chain reserve data is available.",
  pending30d: "30D net inflow pending first collection.",
  scaleNote: "Each line is scaled independently, lowest to highest.",
  updatedAt: "Updated {date} (UTC)",
  noData: "Not available",
  noReserves: "No public on-chain reserve data",
  methodology:
    "On-chain disclosed wallet assets only; excludes liabilities and is not proof of solvency. Net inflow is derived from wallet balance changes.",
  source: "Source",
  proofOfReserves: "Proof of reserves",
};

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

function cexRow(overrides: Partial<CexReserveRow>): CexReserveRow {
  return {
    slug: "binance-cex",
    name: "Binance",
    status: "ok",
    totalAssetsUsd: 107554957242,
    change24hUsd: -302008096,
    change24hPct: -0.28,
    netInflow24hUsd: -623963313,
    netInflow30dUsd: null,
    btcAmount: 640340,
    btcUsd: 37994906995,
    ethAmount: null,
    ethUsd: null,
    usdtAmount: null,
    usdtUsd: null,
    usdcAmount: null,
    usdcUsd: null,
    snapshotDate: "2026-12-02",
    sourceUrl: "https://defillama.com/cex/binance-cex",
    porUrl: "https://www.binance.com/en/proof-of-reserves",
    fetchedAt: "2026-12-02T04:50:08.000Z",
    ...overrides,
  };
}

/** 生产种子 7 行（读回值；按总资产降序，无覆盖行最后）。 */
const seedRows: CexReserveRow[] = [
  cexRow({}),
  cexRow({
    slug: "okx",
    name: "OKX",
    totalAssetsUsd: 26573773854,
    change24hUsd: 241101008,
    change24hPct: 0.92,
    netInflow24hUsd: 148841611,
    btcAmount: 178277,
    btcUsd: 10651021307,
    sourceUrl: "https://defillama.com/cex/okx",
    porUrl: "https://www.okx.com/proof-of-reserves",
  }),
  cexRow({
    slug: "bybit",
    name: "Bybit",
    totalAssetsUsd: 13283335735,
    change24hUsd: 14054187,
    change24hPct: 0.11,
    netInflow24hUsd: -12310291,
    btcAmount: 71473,
    btcUsd: 4270284625,
    sourceUrl: "https://defillama.com/cex/bybit",
    porUrl: null,
  }),
  cexRow({
    slug: "bitget",
    name: "Bitget",
    totalAssetsUsd: 5632704243,
    change24hUsd: 75925253,
    change24hPct: 1.37,
    netInflow24hUsd: 8122573,
    btcAmount: 32494,
    btcUsd: 1939569230,
    sourceUrl: "https://defillama.com/cex/bitget",
    porUrl: "https://www.bitget.com/promotion/proof-of-reserves",
  }),
  cexRow({
    slug: "gate",
    name: "Gate.io",
    totalAssetsUsd: 5288881180,
    change24hUsd: 9266130,
    change24hPct: 0.18,
    netInflow24hUsd: -40307282,
    btcAmount: 21375,
    btcUsd: 1277030935,
    sourceUrl: "https://defillama.com/cex/gate",
    porUrl: null,
  }),
  cexRow({
    slug: "coinbase",
    name: "Coinbase",
    status: "unavailable",
    totalAssetsUsd: null,
    change24hUsd: null,
    change24hPct: null,
    netInflow24hUsd: null,
    netInflow30dUsd: null,
    btcAmount: null,
    btcUsd: null,
    sourceUrl: "https://defillama.com/cex/coinbase",
    porUrl: null,
  }),
  cexRow({
    slug: "kraken",
    name: "Kraken",
    status: "unavailable",
    totalAssetsUsd: null,
    change24hUsd: null,
    change24hPct: null,
    netInflow24hUsd: null,
    netInflow30dUsd: null,
    btcAmount: null,
    btcUsd: null,
    sourceUrl: "https://defillama.com/cex/kraken",
    porUrl: "https://www.kraken.com/proof-of-reserves",
  }),
];

const seedSnapshot: CexReservesSnapshot = {
  snapshotDate: "2026-12-02",
  fetchedAt: "2026-12-02T04:50:08.000Z",
  rows: seedRows,
};

function overview(): ExplorerOverview {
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

function renderCex(props: Partial<Parameters<typeof CexReserves>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(CexReserves, {
      snapshotDate: seedSnapshot.snapshotDate,
      rows: seedRows,
      labels: cexLabels,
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
      latestTxs: [txItem(`0x${"11".repeat(32)}`)],
      txsFailed: false,
      hotTokens: [tokenItem("USDT")],
      tokensFailed: false,
      labels: homeLabels,
      ...props,
    }),
  );
}

describe("CexReserves 三线图渲染（生产种子行）", () => {
  it("标题/快照日/头部汇总在位（总储备与 24H 净流入为 5 家真实求和）", () => {
    const html = renderCex();
    expect(html).toContain("CEX Exchange Reserves &amp; Net Flow");
    expect(html).toContain("Updated 2026-12-02 (UTC)");
    // 总储备 = 107.55 + 26.57 + 13.28 + 5.63 + 5.29 = $158.33B
    expect(html).toContain("$158.33B");
    // 24H 净流入 = -623.96 + 148.84 - 12.31 + 8.12 - 40.31 = -$519.62M
    expect(html).toContain("-$519.62M");
    expect(html).not.toContain("$0");
  });

  it("主线（总储备）节点值芯片按低→高排列（Gate.io 最左、Binance 最右）", () => {
    const html = renderCex();
    expect(html).toContain("$107.55B");
    expect(html).toContain("$26.57B");
    expect(html).toContain("$13.28B");
    expect(html).toContain("$5.63B");
    expect(html).toContain("$5.29B");
    const order = ["Gate.io", "Bitget", "Bybit", "OKX", "Binance"];
    // x 轴名（<text> 元素内，按布局顺序渲染；不用裸 indexOf——svg 的
    // aria-label 里已含头名 Binance，会抢先命中）
    const positions = order.map((name) => html.indexOf(`>${name}</text>`));
    for (let i = 0; i < positions.length; i++) {
      expect(positions[i]).toBeGreaterThan(-1);
      if (i > 0) expect(positions[i]).toBeGreaterThan(positions[i - 1]);
    }
    const chips = ["$5.29B", "$5.63B", "$13.28B", "$26.57B", "$107.55B"];
    // 值芯片是 <text> 元素（不用裸 indexOf——svg 的 aria-label 里已含
    // 头名数值 "$107.55B"，会抢先命中）
    const chipPositions = chips.map((c) => html.indexOf(`>${c}</text>`));
    for (let i = 1; i < chipPositions.length; i++) {
      expect(chipPositions[i]).toBeGreaterThan(chipPositions[i - 1]);
    }
  });

  it("24H 负值节点标红（Binance/Bybit/Gate.io 净流出为负）", () => {
    const html = renderCex();
    expect(html).toContain("-$623.96M");
    expect(html).toContain("-$12.31M");
    expect(html).toContain("-$40.31M");
    expect(html).toContain("+$148.84M");
    expect(html).toContain("+$8.12M");
    // 负值节点用玫瑰红环/字
    expect(html).toContain("#fb7185");
  });

  it("30D 无数据时待接通（按钮禁用 + 提示），不编数", () => {
    const html = renderCex();
    expect(html).toContain("30D net inflow pending first collection.");
    expect(html).toContain("30D net inflow");
    expect(html).toContain("disabled");
    expect(html).not.toContain("$0");
  });

  it("Coinbase/Kraken 进未公开 PoR 条，不参与排名", () => {
    const html = renderCex();
    expect(html).toContain("No public proof of reserves");
    expect(html).toContain("Coinbase");
    expect(html).toContain("Kraken");
    // 两家只出现在未公开 PoR 条（在图表之后），不在三线排名中
    expect(html.indexOf("No public proof of reserves")).toBeLessThan(html.indexOf("Coinbase"));
    expect(html.indexOf("No public proof of reserves")).toBeLessThan(html.indexOf("Kraken"));
    expect(html).not.toContain("$0");
  });

  it("逐所 DefiLlama 来源 + PoR 链接在位", () => {
    const html = renderCex();
    for (const slug of ["binance-cex", "okx", "bybit", "bitget", "gate", "coinbase", "kraken"]) {
      expect(html).toContain(`https://defillama.com/cex/${slug}`);
    }
    expect(html).toContain("https://www.binance.com/en/proof-of-reserves");
    expect(html).toContain("https://www.okx.com/proof-of-reserves");
    expect(html).toContain("https://www.bitget.com/promotion/proof-of-reserves");
    expect(html).toContain("https://www.kraken.com/proof-of-reserves");
    expect(html).toContain("Proof of reserves");
  });

  it("口径说明在位；画布横向滚动（390px 不撑破）", () => {
    const html = renderCex();
    expect(html).toContain("excludes liabilities and is not proof of solvency");
    expect(html).toContain("Net inflow is derived from wallet balance changes");
    expect(html).toContain("Each line is scaled independently, lowest to highest.");
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("min-w-[720px]");
  });

  it("null 指标不显示 $0", () => {
    const html = renderCex({
      rows: [
        cexRow({
          totalAssetsUsd: null,
          change24hUsd: null,
          change24hPct: null,
          netInflow24hUsd: null,
          netInflow30dUsd: null,
          btcAmount: null,
          btcUsd: null,
        }),
      ],
    });
    expect(html).toContain("CEX Exchange Reserves &amp; Net Flow");
    expect(html).not.toContain("$0");
  });

  it("空行渲染为空（不输出看板）", () => {
    expect(renderCex({ rows: [] })).toBe("");
  });
});

describe("HomeModules 接线：看板替换概览卡位置", () => {
  it("有快照时渲染看板，不渲染概览卡", () => {
    const html = renderHome({ cexReserves: seedSnapshot, cexLabels });
    expect(html).toContain("CEX Exchange Reserves &amp; Net Flow");
    expect(html).toContain("$107.55B");
    expect(html).not.toContain("Overview — Ethereum (ETH)");
  });

  it("无快照时回退旧概览卡", () => {
    const html = renderHome({});
    expect(html).toContain("Overview — Ethereum (ETH)");
    expect(html).not.toContain("CEX Exchange Reserves &amp; Net Flow");
  });

  it("快照为空行数组时回退旧概览卡", () => {
    const html = renderHome({
      cexReserves: { snapshotDate: "2026-12-02", fetchedAt: null, rows: [] },
      cexLabels,
    });
    expect(html).toContain("Overview — Ethereum (ETH)");
    expect(html).not.toContain("CEX Exchange Reserves &amp; Net Flow");
  });

  it("最新区块栏不再渲染", () => {
    const html = renderHome({ cexReserves: seedSnapshot, cexLabels });
    expect(html).not.toContain("Latest blocks");
  });
});
