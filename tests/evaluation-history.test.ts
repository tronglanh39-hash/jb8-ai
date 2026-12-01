/**
 * 六维历史评分记录前台展示测试。
 *
 * 覆盖：静态数据文件形状与综合分核对（按 lib/evaluation.ts 的
 * computeComposite 公式逐家重算，禁止 Math.round）；lib 访问器
 * （快照列表/取快照/上一条/品牌历史/变化值）；history.* 词典十语言
 * 齐 key 且非中文语言无汉字（ja 与 zh-CN 无新增同值）；labels 兜底；
 * 新文件去注释后无中文硬编码。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeComposite } from "@/lib/evaluation";
import {
  EVALUATION_HISTORY,
  getBrandHistory,
  getHistoryModule,
  getHistorySnapshot,
  historyDelta,
  latestHistorySnapshot,
  listHistorySnapshots,
  prevHistorySnapshot,
  validateHistoryFile,
  type HistoryBrand,
} from "@/lib/evaluation-history";
import {
  buildHistoryLabels,
  formatDelta,
  formatRankDelta,
} from "@/components/evaluation/history-labels";

const root = process.cwd();
const CJK = /[\u4e00-\u9fff]/;
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(root, "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const HISTORY_KEYS = [
  "title",
  "snapshotDate",
  "composite",
  "grade",
  "rank",
  "change",
  "dimensions",
  "viewDetails",
  "onlySnapshot",
  "dataSource",
  "noHistory",
];

describe("历史数据文件形状", () => {
  it("基线快照 1 条、45 家、3 模块，形状校验 0 问题", () => {
    expect(EVALUATION_HISTORY.version).toBe(1);
    expect(listHistorySnapshots()).toHaveLength(1);
    const snapshot = latestHistorySnapshot();
    expect(snapshot?.snapshotId).toBe("2026-11-30");
    const total = (snapshot?.modules ?? []).reduce((n, m) => n + m.brands.length, 0);
    expect(total).toBe(45);
    expect((snapshot?.modules ?? []).map((m) => m.module)).toEqual(["betting", "cex", "dex"]);
    expect(validateHistoryFile(EVALUATION_HISTORY)).toEqual([]);
  });

  it("45 家综合分按 computeComposite 公式逐家重算一致（BetFury 80.3 回归点）", () => {
    const snapshot = latestHistorySnapshot();
    expect(snapshot).not.toBeNull();
    let checked = 0;
    let betfury: number | null = null;
    for (const mod of snapshot?.modules ?? []) {
      for (const brand of mod.brands) {
        const dimScores = mod.dimensions.map((d) => ({
          score: brand.dims[d.key],
          weight: d.weight,
        }));
        expect(computeComposite(dimScores)).toBe(brand.composite);
        checked += 1;
        if (brand.slug === "betfury") betfury = brand.composite;
      }
    }
    expect(checked).toBe(45);
    expect(betfury).toBe(80.3);
  });

  it("快照取数：非法 id 回最新，基线无上期", () => {
    expect(getHistorySnapshot("2099-01-01")?.snapshotId).toBe("2026-11-30");
    expect(getHistorySnapshot(null)?.snapshotId).toBe("2026-11-30");
    expect(prevHistorySnapshot("2026-11-30")).toBeNull();
    expect(getHistoryModule(latestHistorySnapshot(), "cex")?.brands).toHaveLength(15);
    expect(getHistoryModule(latestHistorySnapshot(), "dex")?.brands).toHaveLength(13);
  });
});

describe("品牌历史与变化值", () => {
  it("getBrandHistory：Stake 1 条快照；未知品牌为空", () => {
    const stake = getBrandHistory("betting", "stake");
    expect(stake).toHaveLength(1);
    expect(stake[0].brand.composite).toBe(85.6);
    expect(stake[0].brand.grade).toBe("A");
    expect(getBrandHistory("betting", "not-a-brand")).toEqual([]);
    // 下架品牌（BitStarz/Kings.game 无详情页）在快照里仍有历史。
    expect(getBrandHistory("betting", "bitstarz")).toHaveLength(1);
    expect(getBrandHistory("betting", "kings")).toHaveLength(1);
  });

  it("historyDelta：无上期全为 null；有上期时综合分/排名/维度差正确", () => {
    const brand: HistoryBrand = {
      slug: "stake",
      name: "Stake",
      composite: 85.6,
      grade: "A",
      rank: 1,
      reviewDate: "2026-11-30",
      dataSource: null,
      dims: { kyc: 85, license: 82 },
    };
    expect(historyDelta(brand, null)).toEqual({ composite: null, rank: null, dims: {} });
    const prev: HistoryBrand = {
      ...brand,
      composite: 84.2,
      rank: 3,
      dims: { kyc: 80, license: 82 },
    };
    expect(historyDelta(brand, prev)).toEqual({
      composite: 1.4,
      rank: 2,
      dims: { kyc: 5, license: 0 },
    });
  });

  it("formatDelta / formatRankDelta", () => {
    expect(formatDelta(null)).toBe("—");
    expect(formatDelta(0)).toBe("0");
    expect(formatDelta(1.4)).toBe("+1.4");
    expect(formatDelta(-0.5)).toBe("-0.5");
    expect(formatRankDelta(null)).toBe("—");
    expect(formatRankDelta(0)).toBe("—");
    expect(formatRankDelta(2)).toBe("↑2");
    expect(formatRankDelta(-1)).toBe("↓1");
  });
});

describe("history.* 词典", () => {
  it("十语言齐 key 且非空；非中文语言无汉字", () => {
    for (const locale of [
      "zh-CN",
      "en",
      "ja",
      "ko",
      "zh-TW",
      "th",
      "es",
      "fr",
      "ar",
      "ru",
    ] as const) {
      const dict = readJson(locale);
      for (const key of HISTORY_KEYS) {
        const value = dict.history?.[key];
        expect(typeof value === "string" && value.length > 0, `${locale}.history.${key}`).toBe(true);
      }
    }
    for (const locale of ["en", "ko", "th", "es", "fr", "ar", "ru"] as const) {
      const dict = readJson(locale);
      for (const key of HISTORY_KEYS) {
        expect(CJK.test(dict.history[key]), `${locale}.history.${key} 不应含汉字`).toBe(false);
      }
    }
  });

  it("ja 与 zh-CN 无新增同值（F-02 同值清单不膨胀）", () => {
    const ja = readJson("ja");
    const zh = readJson("zh-CN");
    for (const key of HISTORY_KEYS) {
      expect(ja.history[key], `ja.history.${key} 不应与 zh-CN 同值`).not.toBe(zh.history[key]);
    }
  });

  it("buildHistoryLabels：缺 key 时英文兜底，zh-CN 字典取中文", () => {
    const withFallback = buildHistoryLabels((_p, f) => f);
    expect(withFallback.title).toBe("Score history");
    expect(withFallback.onlySnapshot).toContain("Only one snapshot");
    const zh = readJson("zh-CN");
    const zhLabels = buildHistoryLabels((p, f) => zh[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
    expect(zhLabels.title).toBe("历史记录");
    expect(zhLabels.snapshotDate).toBe("评估日期");
  });
});

describe("新文件去注释后无中文硬编码", () => {
  it("lib 与 history 组件代码（不含数据 JSON）无中文字符", () => {
    for (const p of [
      "lib/evaluation-history.ts",
      "components/evaluation/history-labels.ts",
      "components/evaluation/BrandHistoryFeed.tsx",
      "components/evaluation/HistoryTable.tsx",
    ]) {
      expect(CJK.test(stripComments(read(p))), `${p} 去注释后仍含中文`).toBe(false);
    }
  });
});
