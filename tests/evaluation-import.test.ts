/**
 * 导入校验（lib/evaluation-import.ts）：逐项错误、整批拒绝。
 * 用内联最小合法文档做夹具；真实 import-betting-15.json 的合法性
 * 由导入 API 的 dry-run 在 staging 上复核。
 */
import { describe, expect, it } from "vitest";
import { validateImportDoc } from "@/lib/evaluation-import";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIMENSIONS = [
  { key: "kyc", name: "KYC 与风控", weight: 15 },
  { key: "license", name: "合规与牌照", weight: 20 },
  { key: "ui", name: "UI 体验", weight: 10 },
  { key: "service", name: "客服服务", weight: 10 },
  { key: "games", name: "游戏场馆", weight: 20 },
  { key: "rewards", name: "奖励与出金", weight: 25 },
];
const GRADE_SCALE = [
  { grade: "A", min: 85, label: "85+" },
  { grade: "A-", min: 80, label: "80-84.9" },
  { grade: "B+", min: 75, label: "75-79.9" },
  { grade: "B", min: 70, label: "70-74.9" },
  { grade: "C+", min: 65, label: "65-69.9" },
  { grade: "C", min: 60, label: "60-64.9" },
  { grade: "D", min: 0, label: "60以下" },
];

function brand(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: "stake",
    name: "Stake",
    onSite: true,
    publishEligible: true,
    rank: 1,
    year: 2017,
    operator: "Medium Rare N.V.",
    intro: "简介。",
    composite: 80.0,
    grade: "A-",
    dims: Object.fromEntries(
      DIMENSIONS.map((d) => [d.key, { score: 80, evidence: "证据句。", source: "来源。" }]),
    ),
    licenseText: "Curaçao",
    licenseStatus: "可核验",
    licenseNote: "牌照证据。",
    fundRisk: "中低",
    fundRiskNote: "风险证据。",
    marketShare: "51.5%",
    marketShareNote: "Tanzanite。",
    deposits: "$24.00bn",
    fundRef: 46.5,
    fundRefBreakdown: { por: 0, isolation: null, insurance: 0, scale: null, withdrawal: null },
    rewardsNote: "奖励说明。",
    restricted: [["CN", "中国"]],
    restrictedCountLabel: "受限 1",
    restrictedNote: "受限说明。",
    supported: [],
    supportedNote: "",
    regions: { CN: "未明确", HK: "未明确", TW: "未明确", SG: "未明确", MO: "未明确" },
    ...overrides,
  };
}

function doc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    module: "betting",
    moduleName: "We3 Betting",
    reviewDate: "2026-11-30",
    dimensions: DIMENSIONS,
    gradeScale: GRADE_SCALE,
    fundRefWeights: { por: 35, isolation: 15, insurance: 5, scale: 30, withdrawal: 15 },
    brands: [brand()],
    ...overrides,
  };
}

describe("导入校验：合法文档", () => {
  it("最小合法文档通过", () => {
    const r = validateImportDoc(doc());
    expect(r.ok).toBe(true);
  });
  it("同一 ISO 可同时在受限与支持清单（Stake 持牌分站情形）", () => {
    const b = brand({ restricted: [["BR", "巴西"]], supported: [["BR", "巴西"]] });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(true);
  });
});

describe("真实导入文件合法性", () => {
  const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data-files", "six-dim-impl-20261201");
  const FILES = ["import-betting-15.json", "import-cex.json", "import-dex.json"];
  for (const file of FILES) {
    const path = join(DATA_DIR, file);
    if (!existsSync(path)) {
      it.skip(`${file} 缺失（待产出）`, () => {});
      continue;
    }
    it(`${file} 通过 validateImportDoc`, () => {
      const doc = JSON.parse(readFileSync(path, "utf8")) as unknown;
      const r = validateImportDoc(doc);
      if (!r.ok) console.error(file, r.errors);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.doc.brands.length).toBeGreaterThan(0);
    });
  }
});

describe("导入校验：逐项拒绝", () => {
  it("分数越界（101）拒绝", () => {
    const b = brand();
    (b.dims as Record<string, Record<string, unknown>>).kyc.score = 101;
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("0–100");
  });
  it("分数非整数拒绝", () => {
    const b = brand();
    (b.dims as Record<string, Record<string, unknown>>).kyc.score = 80.5;
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
  });
  it("证据缺失拒绝", () => {
    const b = brand();
    (b.dims as Record<string, Record<string, unknown>>).kyc.evidence = "";
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("evidence");
  });
  it("来源缺失拒绝", () => {
    const b = brand();
    (b.dims as Record<string, Record<string, unknown>>).kyc.source = "  ";
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("source");
  });
  it("权重合计不为 100 拒绝", () => {
    const dims = DIMENSIONS.map((d) => (d.key === "rewards" ? { ...d, weight: 24 } : d));
    const r = validateImportDoc(doc({ dimensions: dims }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("100");
  });
  it("非法 ISO 拒绝", () => {
    const b = brand({ restricted: [["XX", "未知国"]] });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("XX");
  });
  it("受限清单 ISO 重复拒绝", () => {
    const b = brand({ restricted: [["CN", "中国"], ["CN", "中国"]] });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("重复");
  });
  it("综合分与重算不一致拒绝", () => {
    const b = brand({ composite: 79.0 });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("重算");
  });
  it("评级与综合分不符拒绝", () => {
    const b = brand({ grade: "A" });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("grade");
  });
  it("受限数量标签缺失拒绝（D14：须按 PDF 原样保留）", () => {
    const b = brand({ restrictedCountLabel: "" });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
  });
  it("五地 regions 含非法键拒绝", () => {
    const b = brand({ regions: { CN: "未明确", XX: "未明确" } });
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
  });
  it("多项错误一次返回（整批拒绝不写半批）", () => {
    const b = brand();
    (b.dims as Record<string, Record<string, unknown>>).kyc.score = 101;
    (b.dims as Record<string, Record<string, unknown>>).ui.evidence = "";
    const r = validateImportDoc(doc({ brands: [b] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});
