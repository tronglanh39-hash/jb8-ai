/**
 * 六维雷达恢复测试（2026-12-03 用户指“雷达比原来做的还差还丑”后恢复）。
 * 恢复目标：HEAD 简洁版（雷达图 + 维度条，双向高亮，高亮维度下方证据句），
 * 去掉 12-03 雷达更新的全部“科技风”效果；保留标签防裁切修复
 * （见 tests/radar-labels.test.ts）。
 * 源码断言（不渲染组件）；方法论短版原文断言保留（用户一字不改锁定）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { METHODOLOGY_VERBATIM } from "@/components/evaluation/labels";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

/** 方法论短版原文（用户 2026-12-03 给，一字不改）。 */
const METHODOLOGY_SHORT =
  "JB8.ai 六维测评系统基于公开可获取的数据、第三方评测资料及用户反馈，采用统一的评估框架、指标定义与权重体系，通过交叉验证形成评分。广告合作不改变评分。";

describe("RadarChart 恢复简洁形态（源码断言）", () => {
  const chart = read("components/evaluation/RadarChart.tsx");
  it("无绽放/光波/呼吸/扫描/涟漪/渐变等科技风效果", () => {
    for (const s of [
      "progress",
      "easeOutQuint",
      "vertexLitAt",
      "eval-radar-wave",
      "eval-radar-ripple",
      "eval-radar-breathe",
      "eval-radar-spin",
      "eval-radar-core",
      "eval-radar-laser",
      "labelOpacity",
      "fillGradId",
      "beamGradId",
      "radar-animation",
    ]) {
      expect(chart, s).not.toContain(s);
    }
  });
  it("雷达直接终态渲染（数据面静态、顶点常亮、标签无淡入）", () => {
    expect(chart).toContain('fillOpacity={0.22}');
    expect(chart).not.toContain("bloomed");
    expect(chart).not.toContain("useId");
  });
  it("保留标签防裁切修复（加宽 viewBox + 短标签 + 换行）", () => {
    expect(chart).toContain('viewBox="-56 0 512 400"');
    expect(chart).toContain("RADAR_VB");
    expect(chart).toContain("shortRadarLabel");
    expect(chart).toContain("deriveShortNames");
    expect(chart).toContain("wrapRadarLabel");
    expect(chart).toContain("radarTextWidth");
    expect(chart).toContain("radar-label-full-");
    expect(chart).toContain("radar-label-short-");
  });
  it("保留 HEAD 600ms 淡入与双向高亮接线", () => {
    expect(chart).toContain("eval-radar-in");
    expect(chart).toContain("onVertexClick");
    expect(chart).toContain("highlightKey");
  });
});

describe("RadarSection 恢复简洁形态（源码断言）", () => {
  const section = read("components/evaluation/RadarSection.tsx");
  it("无绽放时钟/双栏/综合分滚动/重播/展开条/激光", () => {
    for (const s of [
      "BLOOM_MS",
      "progress",
      "easeOutQuint",
      "displayedComposite",
      "replayNonce",
      "expandNonce",
      "labels.replay",
      "labels.viewFullReview",
      "labels.collapse",
      "labels.compositeScore",
      "labels.currentDimension",
      "eval-radar-laser",
      "grid-rows-[1fr]",
      "radar-animation",
      "prefers-reduced-motion",
      "useEffect",
    ]) {
      expect(section, s).not.toContain(s);
    }
  });
  it("签名只剩 dimensions / labels{weight, score, evidence, radarTitle} / dimNames", () => {
    expect(section).toContain("dimNames: Record<string, string>");
    expect(section).toContain(
      "labels: { weight: string; score: string; evidence: string; radarTitle: string }",
    );
    expect(section).not.toContain("composite");
    expect(section).not.toContain("replayKey");
    expect(section).not.toContain("brandName");
    expect(section).not.toContain("reviewDateText");
  });
  it("维度条 + 双向高亮 + 高亮维度证据句保留", () => {
    expect(section).toContain("dimNames[d.key] ?? d.name");
    expect(section).toContain("deriveShortNames");
    expect(section).toContain("shortNames={shortNames}");
    expect(section).toContain("labels.evidence");
    expect(section).toContain("setHighlightKey");
  });
  it("状态只由用户点击驱动（无 effect）", () => {
    expect(section).not.toContain("useEffect");
    expect(section).toContain("useState");
  });
});

describe("调用方按恢复后签名传参（源码断言）", () => {
  it("EvaluationArticle 只传 dimensions / dimNames / 四键 labels", () => {
    const article = read("components/evaluation/EvaluationArticle.tsx");
    const at = article.indexOf("<RadarSection");
    expect(at).toBeGreaterThan(-1);
    const block = article.slice(at, at + 600);
    expect(block).toContain("dimensions={detail.dimensions}");
    expect(block).toContain("dimNames={labels.dimNames}");
    expect(block).toContain("weight: labels.weight");
    expect(block).toContain("score: labels.score");
    expect(block).toContain("evidence: labels.evidence");
    expect(block).toContain("radarTitle: labels.radarTitle");
    for (const s of ["composite=", "grade=", "moduleName=", "brandName=", "reviewDateText=", "replayKey=", "labels.replay", "labels.viewFullReview"]) {
      expect(block, s).not.toContain(s);
    }
  });
  it("hub 排行 tab 顶部渲染 RadarSection（当前模块第 1 名），无重播/综合分 props", () => {
    const page = read("app/[locale]/evaluation/page.tsx");
    expect(page).toContain("<RadarSection");
    expect(page).toContain("getPublishedDetail(db, moduleId, ranking[0].slug");
    expect(page).toContain("{topDetail ? (");
    const at = page.indexOf("<RadarSection");
    const block = page.slice(at, at + 800);
    expect(block).toContain("key={moduleId}");
    expect(block).toContain("dimensions={topDetail.dimensions}");
    expect(block).toContain("dimNames={labels.dimNames}");
    for (const s of ["replayKey=", "brandName=", "composite=", "grade=", "reviewDateText=", "labels.replay"]) {
      expect(block, s).not.toContain(s);
    }
  });
});

describe("方法论短版原文（用户一字不改锁定）", () => {
  it("METHODOLOGY_VERBATIM 等于用户给的短版原文", () => {
    expect(METHODOLOGY_VERBATIM).toBe(METHODOLOGY_SHORT);
  });
  it("zh-CN 词典方法论等于短版原文", () => {
    const zh = JSON.parse(read("locales/zh-CN.json")) as { evaluation: Record<string, string> };
    expect(zh.evaluation.methodology).toBe(METHODOLOGY_VERBATIM);
  });
});
