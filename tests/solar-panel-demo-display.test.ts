/**
 * 太阳系详情面板 DEMO 隐藏测试（2026-12-09，lane orbit-demo-hide，CTO 方案 A）。
 * 前身（2026-12-04，lane solar-panel-demo-display）只改展示、不动取数：
 * DEMO 数值隐藏、Live 降级、图表弱化。本 lane 更进一步：DEMO KPI 卡
 * （TRANSACTIONS / ACTIVE USERS / NETWORK TPS）与两张 DEMO 图表、大额
 * 交易节整节隐藏，只留真实字段（价格/24H 量/高度/区块）；Live 指示恒
 * 为绿灯；10 语种词典删除 11 个 DEMO 孤儿键（33 → 22 键）。
 * 取数层（route.ts）不动：API 仍返回 DEMO 字段（demo: true），待接
 * 真实源后恢复展示。断言：词典 10 语种 22 键 + 组件源码在位；不渲染 Three.js。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

/** 2026-12-09 DEMO 隐藏删除的 11 个 solarSystem 词典键。 */
const REMOVED_KEYS = [
  "activeUsers",
  "demoData",
  "hashRate",
  "kpiSubActiveUsers",
  "kpiSubGas",
  "kpiSubHashRate",
  "kpiSubTransactions",
  "largeTransactions",
  "networkActivity",
  "transactions",
  "volumeTrend",
];

const solarDict = (loc: string) =>
  (JSON.parse(read(`locales/${loc}.json`)) as Record<string, Record<string, string>>).solarSystem ?? {};

describe("词典：solarSystem 组 22 键，DEMO 孤儿键已删", () => {
  it("十语言均为 22 键，11 个 DEMO 键一律不在", () => {
    for (const loc of LOCALES_10) {
      const d = solarDict(loc);
      expect(Object.keys(d)).toHaveLength(22);
      for (const k of REMOVED_KEYS) expect(d, `${loc}.${k}`).not.toHaveProperty(k);
    }
  });
  it("英文 priceRefreshNote 逐字正确，真实 KPI 键齐全", () => {
    const en = solarDict("en");
    expect(en.priceRefreshNote).toBe("Prices update every 30s");
    expect(en.kpiSubTotalBlocks).toBe("Latest block height");
    expect(en.kpiSubVolume24h).toBe("24h trading volume");
    expect(en.totalBlocks).toBe("TOTAL BLOCKS");
    expect(en.volume24h).toBe("24H VOLUME");
    expect(en.networkStatistics).toBe("Network Statistics");
    expect(en.live).toBe("Live");
  });
  it("中文 priceRefreshNote 逐字正确", () => {
    expect(solarDict("zh-CN").priceRefreshNote).toBe("价格每 30 秒更新");
    expect(solarDict("zh-TW").priceRefreshNote).toBe("價格每 30 秒更新");
  });
  it("其余 8 语种 priceRefreshNote 齐全且非空", () => {
    for (const loc of ["ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      expect(solarDict(loc).priceRefreshNote, `${loc}.priceRefreshNote`).toBeTruthy();
    }
  });
});

describe("源码断言：ChainDashboard DEMO 节已隐藏", () => {
  const src = read("components/home/solar-system/ChainDashboard.tsx");
  it("A1：旧算力标签不再出现，KPI 标签仍走词典 subKey", () => {
    expect(src).not.toContain("HASH RATE");
    expect(src).toContain("t(k.subKey, k.label)");
  });
  it("A2：DEMO KPI 卡已过滤，只渲染非 DEMO 卡", () => {
    expect(src).toContain("visibleKpi");
    expect(src).toContain("filter((k) => !k.demo)");
    // 旧展示修复（DEMO 数值显示 em dash + 徽标）随卡片隐藏而删除。
    expect(src).not.toContain('{k.demo ? "—" : k.value}');
    expect(src).not.toContain("{k.demo && (");
    expect(src).not.toContain("k.gasGwei !== null && !k.demo");
  });
  it("A3：Live 指示恒为绿灯，不再降级为 Demo data", () => {
    expect(src).not.toContain("hasDemoKpi");
    expect(src).not.toContain('t("demoData", "Demo data")');
    expect(src).toContain('t("live", "Live")');
    expect(src).toContain("nextUpdateIn");
    expect(src).toContain("bg-emerald-400");
    expect(src).not.toContain("bg-amber-400");
  });
  it("A4：双图表与大额交易节已整节删除", () => {
    for (const gone of ["AreaChart", "BarsChart", "networkActivity", "volumeTrend", "largeTxs", "activityDemo", "volumeDemo"]) {
      expect(src, gone).not.toContain(gone);
    }
  });
  it("A5：价格旁仍有 30 秒更新说明，走词典；价格无价时 DEMO 徽标保留", () => {
    expect(src).toContain('t("priceRefreshNote", "Prices update every 30s")');
    expect(src).toContain("data?.priceDemo");
    expect(src).toContain('t("demo", "DEMO")');
  });
  it("A6：区块列表与切链胶囊保留，仍走真实数据", () => {
    expect(src).toContain("data.blocks.length > 0");
    expect(src).toContain("onSwitch(c.id)");
    expect(src).toContain("document.hidden");
  });
});

describe("范围断言：取数逻辑未动，DEMO 字段仍由 API 返回", () => {
  it("route.ts 的 API 回退标签仍为 HASH RATE（未动路由）", () => {
    expect(read("app/api/solar-system/route.ts")).toContain('label: "HASH RATE"');
  });
  it("route.ts 仍返回 DEMO KPI 卡与图表序列（供将来接真实源）", () => {
    const route = read("app/api/solar-system/route.ts");
    expect(route).toContain("demo: true");
    expect(route).toContain("activitySeries");
    expect(route).toContain("volumeSeries");
    expect(route).toContain("largeTxs: []");
  });
  it("ChainDashboard 不直接取数（仍走 fetchChainDashboard）", () => {
    const src = read("components/home/solar-system/ChainDashboard.tsx");
    expect(src).toContain("fetchChainDashboard(chain.id)");
    expect(src).not.toContain("getMarketSnapshotForCoins");
  });
});
