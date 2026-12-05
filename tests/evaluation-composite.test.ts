/**
 * 六维综合分取整规则（2026-12-01 舍入纠正后）：composite = Math.round(Σ(score × weight)/10)/10。
 * 分数与权重均为整数，先整数求和再除 10 四舍五入（精确四舍五入，.x5 边界向上）。
 * 禁止对浮点和用 toFixed(1) 或 Math.round(x*10)/10——二进制浮点会把 80.35 存成
 * 80.34999…，toFixed(1) 得 80.3，BetFury 80.4 被错算成 80.3。
 * 17 家维度分转录自 PDF v3（设计文档 §0 附录），逐家断言；其中 BetFury 综合分
 * 已按纠正后的规则改为 80.4（原 PDF 80.3 是旧算法的漂移值），评级不变（A-）。
 */
import { describe, expect, it } from "vitest";
import { computeComposite, gradeFor, weightsSumTo100, type DimensionDef, type GradeScaleEntry } from "@/lib/evaluation";

const WEIGHTS: Record<string, number> = { kyc: 15, license: 20, ui: 10, service: 10, games: 20, rewards: 25 };
const DIMENSIONS: DimensionDef[] = [
  { key: "kyc", name: "KYC 与风控", weight: 15 },
  { key: "license", name: "合规与牌照", weight: 20 },
  { key: "ui", name: "UI 体验", weight: 10 },
  { key: "service", name: "客服服务", weight: 10 },
  { key: "games", name: "游戏场馆", weight: 20 },
  { key: "rewards", name: "奖励与出金", weight: 25 },
];
const GRADE_SCALE: GradeScaleEntry[] = [
  { grade: "A", min: 85, label: "85+" },
  { grade: "A-", min: 80, label: "80-84.9" },
  { grade: "B+", min: 75, label: "75-79.9" },
  { grade: "B", min: 70, label: "70-74.9" },
  { grade: "C+", min: 65, label: "65-69.9" },
  { grade: "C", min: 60, label: "60-64.9" },
  { grade: "D", min: 0, label: "60以下" },
];

// 维度分顺序：KYC / 合规 / UI / 客服 / 游戏 / 奖励（设计文档 §0）。
const PDF_BRANDS: Array<{ slug: string; dims: [number, number, number, number, number, number]; composite: number; grade: string }> = [
  { slug: "stake", dims: [85, 82, 90, 85, 92, 82], composite: 85.6, grade: "A" },
  { slug: "bitstarz", dims: [78, 80, 84, 92, 88, 82], composite: 83.4, grade: "A-" },
  { slug: "sportsbet", dims: [76, 78, 86, 84, 86, 78], composite: 80.7, grade: "A-" },
  { slug: "shuffle", dims: [72, 78, 92, 78, 86, 80], composite: 80.6, grade: "A-" },
  { slug: "betfury", dims: [70, 76, 80, 74, 90, 85], composite: 80.4, grade: "A-" }, // 纠正值（原 PDF 80.3 为旧浮点算法漂移）
  { slug: "roobet", dims: [78, 80, 88, 78, 82, 74], composite: 79.2, grade: "B+" },
  { slug: "cloudbet", dims: [80, 82, 74, 82, 80, 76], composite: 79.0, grade: "B+" },
  { slug: "bc-game", dims: [68, 58, 82, 75, 95, 88], composite: 78.5, grade: "B+" },
  { slug: "duelbits", dims: [72, 74, 84, 76, 84, 72], composite: 76.4, grade: "B+" },
  { slug: "gamdom", dims: [70, 58, 82, 80, 85, 84], composite: 76.3, grade: "B+" },
  { slug: "rainbet", dims: [68, 60, 88, 76, 88, 80], composite: 76.2, grade: "B+" },
  { slug: "thrill", dims: [66, 55, 90, 78, 78, 82], composite: 73.8, grade: "B" },
  { slug: "rollbit", dims: [70, 48, 86, 74, 88, 76], composite: 72.7, grade: "B" },
  { slug: "dexsport", dims: [64, 62, 76, 68, 82, 70], composite: 70.3, grade: "B" },
  { slug: "kings", dims: [62, 42, 82, 70, 86, 72], composite: 68.1, grade: "C+" },
  { slug: "fortunejack", dims: [60, 52, 76, 60, 78, 66], composite: 65.1, grade: "C+" },
  { slug: "betpanda", dims: [50, 28, 84, 62, 88, 74], composite: 63.8, grade: "C" },
];

const ORDER = ["kyc", "license", "ui", "service", "games", "rewards"] as const;

describe("六维综合分取整规则", () => {
  it("17 家与 PDF 一致（综合分 + 评级）", () => {
    for (const b of PDF_BRANDS) {
      const dimScores = ORDER.map((key, i) => ({ score: b.dims[i], weight: WEIGHTS[key] }));
      const composite = computeComposite(dimScores);
      expect(composite, `${b.slug} composite`).toBe(b.composite);
      expect(gradeFor(composite, GRADE_SCALE), `${b.slug} grade`).toBe(b.grade);
    }
  });

  it("BetFury 回归：精确加权和 80.35 按四舍五入得 80.4（2026-12-01 舍入纠正）", () => {
    const dimScores = ORDER.map((key, i) => ({
      score: [70, 76, 80, 74, 90, 85][i],
      weight: WEIGHTS[key],
    }));
    expect(computeComposite(dimScores)).toBe(80.4);
  });

  it("反模式：浮点和 + toFixed(1) 在 .x5 边界会漂移（BetFury 得 80.3）——禁止使用", () => {
    const dimScores = ORDER.map((key, i) => ({
      score: [70, 76, 80, 74, 90, 85][i],
      weight: WEIGHTS[key],
    }));
    const total = dimScores.reduce((s, d) => s + d.score * (d.weight / 100), 0);
    expect(Number(total.toFixed(1))).toBe(80.3); // 旧算法的漂移值，证明 toFixed 不可用
    expect(computeComposite(dimScores)).toBe(80.4);
  });

  it("Stake 85.55 向上取 85.6（两种算法一致的对照）", () => {
    const dimScores = ORDER.map((key, i) => ({
      score: [85, 82, 90, 85, 92, 82][i],
      weight: WEIGHTS[key],
    }));
    expect(computeComposite(dimScores)).toBe(85.6);
  });
});

describe("评级边界", () => {
  it.each([
    [85, "A"],
    [84.9, "A-"],
    [80, "A-"],
    [79.9, "B+"],
    [75, "B+"],
    [74.9, "B"],
    [70, "B"],
    [69.9, "C+"],
    [65, "C+"],
    [64.9, "C"],
    [60, "C"],
    [59.9, "D"],
    [0, "D"],
  ])("composite %s → %s", (composite, grade) => {
    expect(gradeFor(composite, GRADE_SCALE)).toBe(grade);
  });
});

describe("权重合计", () => {
  it("Betting 六维权重合计 100", () => {
    expect(weightsSumTo100(DIMENSIONS)).toBe(true);
  });
  it("合计不为 100 时返回 false", () => {
    expect(weightsSumTo100([...DIMENSIONS.slice(0, 5), { key: "rewards", name: "奖励与出金", weight: 24 }])).toBe(false);
  });
});
