/**
 * 太阳系详情面板 DEMO 展示修复测试（2026-12-04，lane solar-panel-demo-display）。
 * 根因（只读调查 solar-panel-demo-20261204/PROGRESS.md §1–§4）：
 * TRANSACTIONS / ACTIVE USERS / TPS / Gas 全是链+日期种子伪随机 DEMO 值，
 * "Live" 标题误导（20 秒倒计时是真实重取节律，DEMO 值一天不变），
 * "HASH RATE" 标签/数值/副标题三重错配（ETH/BNB 根本无算力指标）。
 * 本 lane 只改展示、不动取数：A1 改名 NETWORK TPS、A2 DEMO 数值隐藏、
 * A3 Live 降级、A4 图表弱化、A5 价格 30 秒更新说明。
 * 断言：词典 10 语种 33 键 + 新键译文 + 组件源码在位；不渲染 Three.js。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

const solarDict = (loc: string) =>
  (JSON.parse(read(`locales/${loc}.json`)) as Record<string, Record<string, string>>).solarSystem ?? {};

describe("词典：solarSystem 组 33 键，HASH RATE 改名 NETWORK TPS", () => {
  it("十语言均为 33 键，hashRate 一律 NETWORK TPS", () => {
    for (const loc of LOCALES_10) {
      const d = solarDict(loc);
      expect(Object.keys(d)).toHaveLength(33);
      expect(d.hashRate, `${loc}.hashRate`).toBe("NETWORK TPS");
    }
  });
  it("英文新键逐字正确", () => {
    const en = solarDict("en");
    expect(en.demoData).toBe("Demo data");
    expect(en.priceRefreshNote).toBe("Prices update every 30s");
  });
  it("中文新键逐字正确", () => {
    expect(solarDict("zh-CN").demoData).toBe("演示数据");
    expect(solarDict("zh-CN").priceRefreshNote).toBe("价格每 30 秒更新");
    expect(solarDict("zh-TW").demoData).toBe("演示資料");
    expect(solarDict("zh-TW").priceRefreshNote).toBe("價格每 30 秒更新");
  });
  it("其余 8 语种新键齐全且非空", () => {
    for (const loc of ["ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const d = solarDict(loc);
      expect(d.demoData, `${loc}.demoData`).toBeTruthy();
      expect(d.priceRefreshNote, `${loc}.priceRefreshNote`).toBeTruthy();
    }
  });
});

describe("源码断言：ChainDashboard 展示修复在位", () => {
  const src = read("components/home/solar-system/ChainDashboard.tsx");
  it("A1：旧算力标签不再出现，改名走词典 hashRate", () => {
    expect(src).not.toContain("HASH RATE");
    expect(src).toContain('t(k.subKey, k.label)');
  });
  it("A2：DEMO 卡数值一律显示 em dash，DEMO 徽标保留", () => {
    expect(src).toContain('{k.demo ? "—" : k.value}');
    // DEMO 徽标逻辑未删：demo 卡仍打徽标。
    expect(src).toContain("{k.demo && (");
    expect(src).toContain('t("demo", "DEMO")');
  });
  it("A2：DEMO 卡副标题不拼 Gas 均值（编造数）", () => {
    expect(src).toContain("k.gasGwei !== null && !k.demo");
  });
  it("A3：任一 KPI 为 DEMO 时 Live 降级为 Demo data，倒计时保留", () => {
    expect(src).toContain("hasDemoKpi");
    expect(src).toContain('t("demoData", "Demo data")');
    expect(src).toContain('t("live", "Live")');
    expect(src).toContain("nextUpdateIn");
    expect(src).toContain("bg-amber-400");
  });
  it("A4：DEMO 图表降不透明度弱化，活动图 LIVE 徽标随 demo 切换", () => {
    expect(src).toContain('data.activityDemo ? "opacity-50"');
    expect(src).toContain('data.volumeDemo ? "opacity-50"');
    expect(src).toContain("data?.activityDemo ? (");
  });
  it("A5：价格旁有 30 秒更新说明，走词典", () => {
    expect(src).toContain('t("priceRefreshNote", "Prices update every 30s")');
  });
});

describe("范围断言：改名只在词典层，取数逻辑未动", () => {
  it("route.ts 的 API 回退标签仍为 HASH RATE（未动路由）", () => {
    expect(read("app/api/solar-system/route.ts")).toContain('label: "HASH RATE"');
  });
  it("ChainDashboard 不直接取数（仍走 fetchChainDashboard）", () => {
    const src = read("components/home/solar-system/ChainDashboard.tsx");
    expect(src).toContain("fetchChainDashboard(chain.id)");
    expect(src).not.toContain("getMarketSnapshotForCoins");
  });
});
