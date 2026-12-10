/**
 * 六维历史评分记录前台展示测试。
 *
 * 覆盖：静态数据文件形状与综合分核对（按 lib/evaluation.ts 的
 * computeComposite 公式逐家重算，禁止 Math.round）；lib 访问器
 * （快照列表/取快照/上一条/品牌历史/变化值）；history.* 词典十语言
 * 齐 key 且非中文语言无汉字（ja 与 zh-CN 无新增同值）；labels 兜底；
 * 新文件去注释后无中文硬编码。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeComposite } from "@/lib/evaluation";
import BrandHistoryFeed, { type BrandHistoryEntry } from "@/components/evaluation/BrandHistoryFeed";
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
import { DIM_DICT_KEYS } from "@/components/evaluation/labels";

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
  it("快照 3 条（基线 + 12-01 + 12-02）、每条 45 家、3 模块，形状校验 0 问题", () => {
    expect(EVALUATION_HISTORY.version).toBe(1);
    expect(listHistorySnapshots()).toHaveLength(3);
    expect(listHistorySnapshots().map((s) => s.snapshotId)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    const snapshot = latestHistorySnapshot();
    expect(snapshot?.snapshotId).toBe("2026-12-02");
    const total = (snapshot?.modules ?? []).reduce((n, m) => n + m.brands.length, 0);
    expect(total).toBe(45);
    expect((snapshot?.modules ?? []).map((m) => m.module)).toEqual(["betting", "cex", "dex"]);
    expect(validateHistoryFile(EVALUATION_HISTORY)).toEqual([]);
  });

  // 2026-12-01 舍入纠正：以下 4 家在 2026-11-30 基线快照里的存值是旧浮点
  // toFixed 规则下的结果，按精确四舍五入重算高 0.1。基线快照是历史记录，
  // 不改存值；12-01 与 12-02 快照里的 4 家存值已是纠正后的值，无例外。
  const CORRECTED: Record<string, number> = {
    betfury: 80.4,
    cwallet: 60.1,
    imtoken: 74.4,
    metamask: 80.4,
  };

  it("45 家综合分按 computeComposite 公式逐家重算一致（仅 11-30 基线 4 家纠正值例外）", () => {
    for (const snapshot of listHistorySnapshots()) {
      let checked = 0;
      for (const mod of snapshot?.modules ?? []) {
        for (const brand of mod.brands) {
          const dimScores = mod.dimensions.map((d) => ({
            score: brand.dims[d.key],
            weight: d.weight,
          }));
          const expected =
            snapshot.snapshotId === "2026-11-30"
              ? CORRECTED[brand.slug] ?? brand.composite
              : brand.composite;
          expect(computeComposite(dimScores), `${snapshot.snapshotId} ${brand.slug}`).toBe(
            expected,
          );
          checked += 1;
        }
      }
      expect(checked).toBe(45);
    }
    const baseline = getHistorySnapshot("2026-11-30");
    const betfuryBaseline = baseline?.modules
      .find((m) => m.module === "betting")
      ?.brands.find((b) => b.slug === "betfury");
    expect(betfuryBaseline?.composite).toBe(80.3);
    const latest = latestHistorySnapshot();
    const betfuryLatest = latest?.modules
      .find((m) => m.module === "betting")
      ?.brands.find((b) => b.slug === "betfury");
    expect(betfuryLatest?.composite).toBe(80.4);
  });

  it("快照取数：非法 id 回最新，基线无上期，12-01/12-02 有上期", () => {
    expect(getHistorySnapshot("2099-01-01")?.snapshotId).toBe("2026-12-02");
    expect(getHistorySnapshot(null)?.snapshotId).toBe("2026-12-02");
    expect(prevHistorySnapshot("2026-11-30")).toBeNull();
    expect(prevHistorySnapshot("2026-12-01")?.snapshotId).toBe("2026-11-30");
    expect(prevHistorySnapshot("2026-12-02")?.snapshotId).toBe("2026-12-01");
    expect(getHistoryModule(latestHistorySnapshot(), "cex")?.brands).toHaveLength(15);
    expect(getHistoryModule(latestHistorySnapshot(), "dex")?.brands).toHaveLength(13);
  });
});

describe("品牌历史与变化值", () => {
  it("getBrandHistory：Stake 3 条快照；未知品牌为空", () => {
    const stake = getBrandHistory("betting", "stake");
    expect(stake).toHaveLength(3);
    expect(stake[0].brand.composite).toBe(85.6);
    expect(stake[0].brand.grade).toBe("A");
    expect(stake[2].brand.composite).toBe(84.6);
    expect(stake[2].brand.grade).toBe("A-");
    expect(getBrandHistory("betting", "not-a-brand")).toEqual([]);
    // 下架品牌（BitStarz/Kings.game 无详情页）在快照里仍有历史。
    expect(getBrandHistory("betting", "bitstarz")).toHaveLength(3);
    expect(getBrandHistory("betting", "kings")).toHaveLength(3);
  });

  it("getBrandHistory：BC.GAME 三版分数 78.5 → 76.1 → 73.9", () => {
    const bc = getBrandHistory("betting", "bc-game");
    expect(bc).toHaveLength(3);
    expect(bc.map((e) => e.brand.composite)).toEqual([78.5, 76.1, 73.9]);
    expect(bc.map((e) => e.brand.grade)).toEqual(["B+", "B+", "B"]);
    expect(bc.map((e) => e.brand.dims.games)).toEqual([95, 83, 72]);
    expect(bc.map((e) => e.snapshot.snapshotId)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    // 12-02 快照的 Sportsbet.io 取自重评 SQL（import 文件写回漏了这一家）。
    const sportsbet = getBrandHistory("betting", "sportsbet");
    expect(sportsbet.map((e) => e.brand.composite)).toEqual([80.7, 78.7, 75.1]);
    expect(sportsbet[2].brand.dims.license).toBe(50);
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

describe("history dimNames（BrandHistoryFeed 维度名本地化）", () => {
  it("buildHistoryLabels：dimNames 与 DIM_DICT_KEYS 同键，缺 key 时英文兜底无汉字", () => {
    const withFallback = buildHistoryLabels((_p, f) => f);
    expect(Object.keys(withFallback.dimNames).sort()).toEqual(Object.keys(DIM_DICT_KEYS).sort());
    for (const [key, name] of Object.entries(withFallback.dimNames)) {
      expect(CJK.test(name), `dimNames.${key} 兜底不应含汉字`).toBe(false);
    }
    expect(withFallback.dimNames.license).toBe("Compliance & Licensing");
    expect(withFallback.dimNames.funds).toBe("Fund Safety");
    expect(withFallback.dimNames.fees).toBe("Fees");
  });

  it("buildHistoryLabels：en 与 zh-CN 字典取各自语言的维度名", () => {
    for (const locale of ["en", "zh-CN"]) {
      const dict = readJson(locale);
      const labels = buildHistoryLabels((p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
      expect(labels.dimNames.license).toBe(dict.evaluation.dimLicense);
      expect(labels.dimNames.funds).toBe(dict.evaluation.dimFunds);
      expect(labels.dimNames.support).toBe(dict.evaluation.dimSupport);
    }
    expect(readJson("en").evaluation.dimLicense).toBe("Compliance & Licensing");
    expect(readJson("zh-CN").evaluation.dimLicense).toBe("合规与牌照");
  });

  it("BrandHistoryFeed：维度名走 labels.dimNames，缺译文回退 dim.name", () => {
    const src = read("components/evaluation/BrandHistoryFeed.tsx");
    expect(src.includes("labels.dimNames[dim.key] ?? dim.name")).toBe(true);
    expect(src.includes("{dim.name}")).toBe(false);
  });

  it("BrandHistoryFeed 渲染：en 页 Score history 维度名为英文，zh-CN 页为中文", () => {
    const entries: BrandHistoryEntry[] = getBrandHistory("cex", "binance").map(
      ({ snapshot, brand }) => ({
        snapshotId: snapshot.snapshotId,
        snapshotDate: snapshot.snapshotDate,
        note: snapshot.note,
        brand,
      }),
    );
    expect(entries.length).toBeGreaterThan(0);
    const dimensions = getHistoryModule(latestHistorySnapshot(), "cex")?.dimensions ?? [];
    expect(dimensions.map((d) => d.key)).toEqual([
      "license",
      "funds",
      "depth",
      "fees",
      "product",
      "support",
    ]);
    const render = (locale: string) => {
      const dict = readJson(locale);
      const labels = buildHistoryLabels((p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
      return renderToStaticMarkup(
        createElement(BrandHistoryFeed, { entries, dimensions, labels, badgeLabel: "6D", locale }),
      );
    };
    const enHtml = render("en");
    for (const name of [
      "Compliance &amp; Licensing",
      "Fund Safety",
      "Trading Depth &amp; Liquidity",
      "Fees",
      "Product &amp; Experience",
      "Customer Service &amp; Reputation",
    ]) {
      expect(enHtml, `en 渲染应含 ${name}`).toContain(name);
    }
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("合规与牌照");
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("资金安全");
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("交易深度与流动性");
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("费用水平");
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("产品与体验");
    expect(enHtml, "en 渲染不应含中文维度名").not.toContain("客服与口碑");
    // 注：dataSource 是历史数据本身，按 dataSourceI18n 取译文（en-detail-cjk-code
    // lane：有译文即用英文，缺译文回中文原文），不走 UI 词典，故不做整页无汉字断言。
    const zhHtml = render("zh-CN");
    for (const name of ["合规与牌照", "资金安全", "交易深度与流动性", "费用水平", "产品与体验", "客服与口碑"]) {
      expect(zhHtml, `zh-CN 渲染应含 ${name}`).toContain(name);
    }
  });

  it("BrandHistoryFeed 渲染：dimNames 缺 key 时回退 dim.name", () => {
    const entries: BrandHistoryEntry[] = getBrandHistory("cex", "binance").map(
      ({ snapshot, brand }) => ({
        snapshotId: snapshot.snapshotId,
        snapshotDate: snapshot.snapshotDate,
        note: snapshot.note,
        brand,
      }),
    );
    const dimensions = getHistoryModule(latestHistorySnapshot(), "cex")?.dimensions ?? [];
    const dict = readJson("en");
    const labels = buildHistoryLabels((p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
    const html = renderToStaticMarkup(
      createElement(BrandHistoryFeed, {
        entries,
        dimensions,
        labels: { ...labels, dimNames: {} },
        badgeLabel: "6D",
        locale: "en",
      }),
    );
    expect(html).toContain("合规与牌照");
  });

  it("BrandHistoryFeed 渲染：总分不变、排名上升时两数各标标签（Change 0 · Rank ↑1）", () => {
    // Binance：2026-12-01 总分 83.0 排名 #2 → 2026-12-02 总分 83.0 排名 #1。
    // 分数差 0、排名升 1 位各有所指（排名可因对手分数变化而动），旧文案
    // "Change 0 · ↑1" 无排名标签、读作自相矛盾；新文案须带 Rank 标签。
    const entries: BrandHistoryEntry[] = getBrandHistory("cex", "binance").map(
      ({ snapshot, brand }) => ({
        snapshotId: snapshot.snapshotId,
        snapshotDate: snapshot.snapshotDate,
        note: snapshot.note,
        brand,
      }),
    );
    const dimensions = getHistoryModule(latestHistorySnapshot(), "cex")?.dimensions ?? [];
    const dict = readJson("en");
    const labels = buildHistoryLabels((p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
    const html = renderToStaticMarkup(
      createElement(BrandHistoryFeed, {
        entries,
        dimensions,
        labels,
        badgeLabel: "6D",
        locale: "en",
      }),
    );
    expect(html).toContain("Change 0");
    expect(html).toContain("Rank ↑1");
    expect(html).not.toContain(" · ↑1");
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
