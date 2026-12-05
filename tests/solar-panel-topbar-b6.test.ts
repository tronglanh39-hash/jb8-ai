/**
 * 太阳系面板顶栏 45px 遮挡修复 + B6 价格源统一测试（2026-12-05，lane solar-panel-topbar-b6）。
 * 顶栏：源码断言（价格行 flex-wrap、涨跌幅 nowrap/shrink-0、价格不截断）。
 * B6：源码接线断言 + projectMarketSnapshot / isUnifiedSubset 纯函数断言
 *   + 21 链原生币全在统一清单内的覆盖断言（分支行为见
 *   tests/solar-panel-b6-market.test.ts，全 mock 单测）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CHAIN_METAS } from "@/lib/chains/types";
import {
  UNIFIED_COINS,
  isUnifiedSubset,
  projectMarketSnapshot,
  type MarketSnapshot,
} from "@/lib/market";
import { buildSolarChains } from "@/lib/solar-system";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

/** 从锚行向上找最近的指定标签行（如 <div className= / <span className=）。 */
function enclosingTagLine(lines: string[], anchorIdx: number, tag: string): string {
  for (let i = anchorIdx; i >= 0; i--) {
    if (lines[i].includes(tag)) return lines[i];
  }
  return "";
}

describe("顶栏 45px 遮挡修复（2026-12-05）：价格行换行、涨跌幅整段不遮挡", () => {
  const src = read("components/home/solar-system/ChainDashboard.tsx");
  const lines = src.split("\n");

  it("价格行可换行（flex-wrap）：300px 面板下涨跌幅落到第二行，不溢出到按钮之下", () => {
    const anchor = lines.findIndex((l) => l.includes("formatUsd(data.priceUsd)"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    const row = enclosingTagLine(lines, anchor, "<div className=");
    expect(row).toContain("flex-wrap");
  });

  it("涨跌幅 span 不换行不断裂（whitespace-nowrap + shrink-0），整段可见", () => {
    const anchor = lines.findIndex((l) => l.includes("formatPct(change)"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    const span = enclosingTagLine(lines, anchor, "<span className=");
    expect(span).toContain("whitespace-nowrap");
    expect(span).toContain("shrink-0");
  });

  it("价格 span 不截断（无 truncate）：价格必须完整可读，不许用省略号藏位数", () => {
    const anchor = lines.findIndex((l) => l.includes("formatUsd(data.priceUsd)"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    const span = enclosingTagLine(lines, anchor, "<span className=");
    expect(span).not.toContain("truncate");
  });

  it("“Back to orbit”按钮已独占一行（2026-12-05 加固：纵向排布，不再与中间列同行挤压；完整结构断言见 tests/solar-panel-topbar-harden.test.ts）", () => {
    const headerIdx = lines.findIndex((l) => l.includes('<div className="border-b border-white/10 px-4 py-3">'));
    expect(headerIdx).toBeGreaterThanOrEqual(0);
    const btnIdx = lines.findIndex((l) => l.includes("onClick={onBack}"));
    const identityIdx = lines.findIndex((l) => l.includes("mt-2.5 flex items-center"));
    expect(btnIdx).toBeGreaterThan(headerIdx);
    expect(btnIdx).toBeLessThan(identityIdx);
  });
});

describe("B6 价格源统一：路由接线", () => {
  const route = read("app/api/solar-system/route.ts");

  it("buildDashboard 经 getSolarChainMarket 取价，不再直调单币快照", () => {
    expect(route).toContain("getSolarChainMarket(coingeckoId, meta.symbol, meta.name)");
    expect(route).not.toContain(
      "getMarketSnapshotForCoins([{ id: coingeckoId, symbol: meta.symbol, name: meta.name }])",
    );
  });

  it("getSolarChainMarket：清单内走统一快照投影，清单外回退单币调用", () => {
    expect(route).toContain("getUnifiedMarketSnapshot()");
    expect(route).toContain("projectMarketSnapshot(unified, [def])");
    expect(route).toContain("isUnifiedSubset([def])");
    expect(route).toContain("getMarketSnapshotForCoins([def])");
  });
});

describe("B6：统一快照投影与清单判定（纯函数）", () => {
  const unified: MarketSnapshot = {
    items: [
      {
        id: "ethereum", symbol: "ETH", name: "Ethereum", price: 1568.91, change24h: 4.99,
        volume24h: 123456789, volumeScope: "market", marketCap: 188000000000,
        circulatingSupply: 120000000, sparkline: [1500, 1550, 1568],
      },
      {
        id: "bitcoin", symbol: "BTC", name: "Bitcoin", price: 44401.46, change24h: -1.23,
        volume24h: 987654321, volumeScope: "market", marketCap: 870000000000,
        circulatingSupply: 19000000, sparkline: [44000, 44500],
      },
    ],
    source: "coingecko",
    updatedAt: "2026-12-05T03:00:00.000Z",
    refreshSeconds: 30,
  };

  it("projectMarketSnapshot：单币投影逐字保留价/涨跌/量/市值/走势线", () => {
    const p = projectMarketSnapshot(unified, [{ id: "ethereum", symbol: "ETH", name: "Ethereum" }]);
    expect(p.items).toHaveLength(1);
    expect(p.items[0]).toMatchObject({
      id: "ethereum", price: 1568.91, change24h: 4.99,
      volume24h: 123456789, marketCap: 188000000000,
    });
    expect(p.items[0].sparkline).toEqual([1500, 1550, 1568]);
    expect(p.updatedAt).toBe(unified.updatedAt);
    expect(p.source).toBe("coingecko");
  });

  it("projectMarketSnapshot：清单外币种补空条目（价 null），不抛错", () => {
    const p = projectMarketSnapshot(unified, [{ id: "no-such-coin", symbol: "NSC", name: "No Such" }]);
    expect(p.items).toHaveLength(1);
    expect(p.items[0].price).toBeNull();
  });

  it("projectMarketSnapshot：stale 标记随统一快照透传", () => {
    const p = projectMarketSnapshot(
      { ...unified, stale: true },
      [{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }],
    );
    expect(p.stale).toBe(true);
  });

  it("isUnifiedSubset：eth 在内、未知币在外、空清单为假", () => {
    expect(isUnifiedSubset([{ id: "ethereum", symbol: "ETH", name: "Ethereum" }])).toBe(true);
    expect(isUnifiedSubset([{ id: "no-such-coin", symbol: "NSC", name: "No Such" }])).toBe(false);
    expect(isUnifiedSubset([])).toBe(false);
  });

  it("21 链原生币全在统一清单内（B6 前提：面板价原则上全部走统一快照）", () => {
    const ids = new Set(UNIFIED_COINS.map((c) => c.id));
    for (const c of buildSolarChains()) {
      const cg = CHAIN_METAS[c.id]?.coingeckoId;
      expect(cg, `${c.id} 的 coingeckoId`).toBeTruthy();
      expect(ids.has(cg!), `${c.id} → ${cg} 须在 UNIFIED_COINS 内`).toBe(true);
    }
  });
});
