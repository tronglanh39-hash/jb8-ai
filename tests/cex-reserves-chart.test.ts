/**
 * 交易所储备三线图测试（2026-12-03）：图表纯函数（排序/归一化/平滑
 * 路径/布局/插值）+ 点位拆分。全部 hermetic，不访问网络与真实库。
 *
 * 夹具数值：总储备与 24H 净流入取 2026-12-02 生产 D1 种子行读回值；
 * 30D 净流入为布局数学测试用的合成值（仅验排序与断点，不代表真实数据）。
 */
import { describe, expect, it } from "vitest";
import {
  buildSmoothPath,
  chartPoints,
  computeLayout,
  lerpLayout,
  normalizeValues,
  rankPoints,
  unavailablePoints,
  valueOf,
  type CexChartPoint,
} from "@/components/explorer/CexReserves";
import type { CexReserveRow } from "@/lib/cex-reserves";

function point(overrides: Partial<CexChartPoint> & { slug: string; name: string }): CexChartPoint {
  return {
    sourceUrl: null,
    porUrl: null,
    reserves: null,
    inflow24h: null,
    inflow30d: null,
    ...overrides,
  };
}

/** 5 家真实量级点（总储备/24H 为生产读回值；30D 为合成测试值）。 */
const seedPoints: CexChartPoint[] = [
  point({ slug: "binance-cex", name: "Binance", reserves: 107554957242, inflow24h: -623963313, inflow30d: 2100000000 }),
  point({ slug: "okx", name: "OKX", reserves: 26573773854, inflow24h: 148841611, inflow30d: 900000000 }),
  point({ slug: "bybit", name: "Bybit", reserves: 13283335735, inflow24h: -12310291, inflow30d: -200000000 }),
  point({ slug: "bitget", name: "Bitget", reserves: 5632704243, inflow24h: 8122573, inflow30d: 150000000 }),
  point({ slug: "gate", name: "Gate.io", reserves: 5288881180, inflow24h: -40307282, inflow30d: null }),
];

function row(overrides: Partial<CexReserveRow> & { slug: string }): CexReserveRow {
  return {
    name: overrides.slug,
    status: "ok",
    totalAssetsUsd: null,
    change24hUsd: null,
    change24hPct: null,
    netInflow24hUsd: null,
    netInflow30dUsd: null,
    btcAmount: null,
    btcUsd: null,
    ethAmount: null,
    ethUsd: null,
    usdtAmount: null,
    usdtUsd: null,
    usdcAmount: null,
    usdcUsd: null,
    snapshotDate: "2026-12-02",
    sourceUrl: null,
    porUrl: null,
    fetchedAt: "2026-12-02T04:50:08.000Z",
    ...overrides,
  };
}

describe("chartPoints / unavailablePoints", () => {
  it("ok 行进图，无覆盖行进底部未公开 PoR 条", () => {
    const rows = [
      row({ slug: "binance-cex", totalAssetsUsd: 100 }),
      row({ slug: "coinbase", status: "unavailable" }),
    ];
    expect(chartPoints(rows).map((p) => p.slug)).toEqual(["binance-cex"]);
    expect(unavailablePoints(rows).map((p) => p.slug)).toEqual(["coinbase"]);
  });
});

describe("rankPoints", () => {
  it("总储备升序：Gate.io 最左、Binance 最右", () => {
    expect(rankPoints(seedPoints, "reserves").map((p) => p.slug)).toEqual([
      "gate",
      "bitget",
      "bybit",
      "okx",
      "binance-cex",
    ]);
  });

  it("24H 净流入升序：负值在左（Binance -624M 最低）、正值向右攀升", () => {
    expect(rankPoints(seedPoints, "inflow24h").map((p) => p.slug)).toEqual([
      "binance-cex",
      "gate",
      "bybit",
      "bitget",
      "okx",
    ]);
  });

  it("30D 无值点排最左（不消失，仍显示在其他线上）", () => {
    expect(rankPoints(seedPoints, "inflow30d").map((p) => p.slug)).toEqual([
      "gate",
      "bybit",
      "bitget",
      "okx",
      "binance-cex",
    ]);
  });
});

describe("normalizeValues", () => {
  it("最小→0、最大→1，负值参与归一化", () => {
    expect(normalizeValues([-5, 0, 5])).toEqual([0, 0.5, 1]);
  });

  it("全相等→0.5（不除零）", () => {
    expect(normalizeValues([3, 3])).toEqual([0.5, 0.5]);
  });

  it("空→空", () => {
    expect(normalizeValues([])).toEqual([]);
  });
});

describe("buildSmoothPath", () => {
  it("空→空串；单点只给 M", () => {
    expect(buildSmoothPath([], [])).toBe("");
    expect(buildSmoothPath([10], [20])).toBe("M 10 20");
  });

  it("多点为三次贝塞尔流线（含 C 段）", () => {
    const d = buildSmoothPath([0, 100, 200], [300, 200, 100]);
    expect(d.startsWith("M 0 300")).toBe(true);
    expect(d).toContain(" C ");
    expect(d.endsWith("200 100")).toBe(true);
  });
});

describe("computeLayout", () => {
  it("主维度切换改变左右顺序（总储备 ↔ 24H 净流入）", () => {
    const byReserves = computeLayout(seedPoints, "reserves");
    const by24h = computeLayout(seedPoints, "inflow24h");
    expect(byReserves.order).toEqual(["gate", "bitget", "bybit", "okx", "binance-cex"]);
    expect(by24h.order).toEqual(["binance-cex", "gate", "bybit", "bitget", "okx"]);
    // x 槽位左→右递增
    const xs = byReserves.order.map((s) => byReserves.nodes[s]?.reserves?.x as number);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });

  it("每线各自归一化：总储备最大者在最上方、最小者在最下方", () => {
    const layout = computeLayout(seedPoints, "reserves");
    const binanceY = layout.nodes["binance-cex"]?.reserves?.y as number;
    const gateY = layout.nodes["gate"]?.reserves?.y as number;
    expect(binanceY).toBeLessThan(gateY);
    // 24H 线：OKX（最大正流入）在上方，Binance（最大流出）在下方
    const okxY = layout.nodes["okx"]?.inflow24h?.y as number;
    const binance24Y = layout.nodes["binance-cex"]?.inflow24h?.y as number;
    expect(okxY).toBeLessThan(binance24Y);
  });

  it("30D 无值点在该线断开：中间缺值时路径分段，不连线编数", () => {
    const points = seedPoints.map((p) =>
      p.slug === "bybit" ? { ...p, inflow30d: null } : p,
    );
    const layout = computeLayout(points, "reserves");
    // 顺序 gate(null) / bitget / bybit(null) / okx / binance → 30D 线断成两段
    expect(layout.paths.inflow30d).toHaveLength(2);
    expect(layout.nodes["bybit"]?.inflow30d).toBeUndefined();
    // 总储备线不断（5 家全有值）
    expect(layout.paths.reserves).toHaveLength(1);
  });

  it("valueOf 取值与 null 透传", () => {
    const gate = seedPoints.find((p) => p.slug === "gate") as CexChartPoint;
    expect(valueOf(gate, "reserves")).toBe(5288881180);
    expect(valueOf(gate, "inflow30d")).toBeNull();
  });
});

describe("lerpLayout", () => {
  it("t=0 为起点、t=1 为终点、t=0.5 为中点", () => {
    const a = computeLayout(seedPoints, "reserves");
    const b = computeLayout(seedPoints, "inflow24h");
    const at0 = lerpLayout(a, b, 0);
    const at1 = lerpLayout(a, b, 1);
    const atHalf = lerpLayout(a, b, 0.5);
    const ax = a.nodes["binance-cex"]?.reserves?.x as number;
    const bx = b.nodes["binance-cex"]?.reserves?.x as number;
    expect(at0.nodes["binance-cex"]?.reserves?.x).toBeCloseTo(ax, 6);
    expect(at1.nodes["binance-cex"]?.reserves?.x).toBeCloseTo(bx, 6);
    expect(atHalf.nodes["binance-cex"]?.reserves?.x).toBeCloseTo((ax + bx) / 2, 6);
    expect(at1.order).toEqual(b.order);
  });
});
