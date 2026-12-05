/**
 * 太阳系详情面板本地化测试（2026-12-04，lane solar-panel-i18n）。
 * 根因：KPI 副标题由服务端 API 硬编码中文直出 + 看板 4 处硬编码，
 * 致英文页面板字段为中文。断言：词典 10 语种 33 键齐全、非 CJK 语种
 * 新键无中文、源码无中文硬编码、舞台聚焦/标签修复在位。
 * 不渲染 Three.js（动效需浏览器复验，见检查点）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

/** 本 lane 新增的 10 个 solarSystem 词典键 + 2026-12-04 DEMO 展示修复
 *  lane 新增的 2 个（demoData / priceRefreshNote）。 */
const NEW_KEYS = [
  "kpiSubTotalBlocks",
  "kpiSubTransactions",
  "kpiSubActiveUsers",
  "kpiSubVolume24h",
  "kpiSubHashRate",
  "kpiSubGas",
  "networkStatistics",
  "collapse",
  "expand",
  "retry",
  "demoData",
  "priceRefreshNote",
];

/** CJK 统一表意文字范围（含扩展 A）。 */
const CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF]/;

const solarDict = (loc: string) =>
  (JSON.parse(read(`locales/${loc}.json`)) as Record<string, Record<string, string>>).solarSystem ?? {};

describe("词典：十语言 solarSystem 组 33 键齐全", () => {
  it("21 旧键 + 12 新键，十语言完全一致", () => {
    for (const loc of LOCALES_10) {
      const keys = Object.keys(solarDict(loc)).sort();
      expect(keys).toHaveLength(33);
      for (const k of NEW_KEYS) expect(keys, `${loc} 缺 ${k}`).toContain(k);
    }
  });
  it("英文副标题与按钮译文逐字正确（回退英文口径）", () => {
    const en = solarDict("en");
    expect(en.kpiSubTotalBlocks).toBe("Latest block height");
    expect(en.kpiSubTransactions).toBe("Total transactions");
    expect(en.kpiSubActiveUsers).toBe("Active addresses");
    expect(en.kpiSubVolume24h).toBe("24h trading volume");
    expect(en.kpiSubHashRate).toBe("TPS & Gas");
    expect(en.kpiSubGas).toBe("Gas {gwei} Gwei");
    expect(en.networkStatistics).toBe("Network Statistics");
    expect(en.collapse).toBe("Collapse");
    expect(en.expand).toBe("Expand");
    expect(en.retry).toBe("Retry");
  });
  it("中文副标题与按钮译文逐字正确", () => {
    const zh = solarDict("zh-CN");
    expect(zh.kpiSubTotalBlocks).toBe("最新区块高度");
    expect(zh.kpiSubTransactions).toBe("累计交易");
    expect(zh.kpiSubActiveUsers).toBe("活跃地址");
    expect(zh.kpiSubVolume24h).toBe("24 小时成交额");
    expect(zh.kpiSubHashRate).toBe("TPS 和 Gas");
    expect(zh.networkStatistics).toBe("网络统计");
    expect(zh.collapse).toBe("收起");
    expect(zh.expand).toBe("展开");
    expect(zh.retry).toBe("重试");
  });
  it("非 CJK 语种（en/ko/ar/th/es/fr/ru）新键无中文字符", () => {
    for (const loc of ["en", "ko", "ar", "th", "es", "fr", "ru"]) {
      const d = solarDict(loc);
      for (const k of NEW_KEYS) {
        expect(d[k], `${loc} 缺 ${k}`).toBeDefined();
        expect(d[k], `${loc}.${k}`).not.toMatch(CJK_RE);
      }
    }
  });
  it("zh-TW 用繁体（最新區塊高度 / 累計交易 / 活躍地址）", () => {
    const tw = solarDict("zh-TW");
    expect(tw.kpiSubTotalBlocks).toBe("最新區塊高度");
    expect(tw.kpiSubTransactions).toBe("累計交易");
    expect(tw.kpiSubActiveUsers).toBe("活躍地址");
    expect(tw.collapse).toBe("收起");
    expect(tw.expand).toBe("展開");
  });
});

describe("源码断言：API 不再输出中文 KPI 副标题", () => {
  it("route.ts 无中文 KPI 副标题，输出 subKey + gasGwei", () => {
    const src = read("app/api/solar-system/route.ts");
    for (const s of ["最新区块高度", "累计交易", "活跃地址", "24 小时成交额"]) {
      expect(src, s).not.toContain(s);
    }
    expect(src).toContain('subKey: "totalBlocks"');
    expect(src).toContain('subKey: "transactions"');
    expect(src).toContain('subKey: "activeUsers"');
    expect(src).toContain('subKey: "volume24h"');
    expect(src).toContain('subKey: "hashRate"');
    expect(src).toContain("gasGwei:");
  });
  it("KpiCard 类型含 subKey 与 gasGwei", () => {
    const lib = read("lib/solar-system.ts");
    expect(lib).toContain("KpiSubKey");
    expect(lib).toContain("subKey: KpiSubKey");
    expect(lib).toContain("gasGwei: number | null");
  });
});

describe("源码断言：看板全部字段走词典", () => {
  it("ChainDashboard 无硬编码中文，收起/展开/统计/重试/LIVE 均走 t()", () => {
    const src = read("components/home/solar-system/ChainDashboard.tsx");
    for (const s of ["收起", "展开", "最新区块", "累计交易", "活跃地址", "成交额"]) {
      expect(src, s).not.toContain(s);
    }
    for (const needle of [
      't("networkStatistics"',
      't("collapse"',
      't("expand"',
      't("retry"',
      't("kpiSubGas"',
      "kpiSub(",
      "k.subKey",
    ]) {
      expect(src, needle).toContain(needle);
    }
  });
});

describe("源码断言：舞台聚焦与标签修复在位", () => {
  it("聚焦距离拉远且有下限，跟踪系数按 dt 帧率无关化", () => {
    const src = read("components/home/solar-system/SolarSystemStage.tsx");
    expect(src).toContain("sel.mesh.scale.x * 6 + 20");
    expect(src).toContain("Math.max(sel.mesh.scale.x * 6 + 20, 24)");
    expect(src).toContain("Math.pow(1 - base, dt * 60)");
    expect(src).not.toContain("state.target.lerp(tmpV, 0.08)");
    expect(src).not.toContain("sel.mesh.scale.x * 6 + 14");
  });
  it("标签随镜头距离自适应缩放", () => {
    const src = read("components/home/solar-system/SolarSystemStage.tsx");
    expect(src).toContain("LABEL_W");
    expect(src).toContain("LABEL_H");
    expect(src).toContain("viewDistance / 190");
    expect(src).toContain("labelSprite.scale.set(LABEL_W * ls, LABEL_H * ls, 1)");
  });
});
