/**
 * 英文详情页中文残留收尾 lane 定向测试（接 8315b2da 的范围外两项）。
 * ① CompareTable / RankingList fundRisk 中文枚举 — 组件改查 labels.fundRiskValues
 *    显示（过滤值仍用中文枚举原文比对，不改数据与筛选逻辑）；
 * ② betting/dex history dataSource 中文 — 静态 JSON 补 dataSourceI18n.en，
 *    localizedDataSource 按 locale 取（en 用译文、zh-CN 与缺译文回中文原文）。
 * 源值一律不改：中文原文逐字不变（zh-CN 断言即覆盖）。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildEvaluationLabels } from "@/components/evaluation/labels";
import { localizedDataSource } from "@/components/evaluation/history-labels";
import CompareTable from "@/components/evaluation/CompareTable";
import BrandHistoryFeed, { type BrandHistoryEntry } from "@/components/evaluation/BrandHistoryFeed";
import {
  getBrandHistory,
  getHistoryModule,
  latestHistorySnapshot,
} from "@/lib/evaluation-history";
import { buildHistoryLabels } from "@/components/evaluation/history-labels";
import type {
  DimensionDef,
  EvaluationBrandDetail,
  FundRisk,
  ModuleId,
} from "@/lib/evaluation";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

const FUND_RISKS = ["中低", "中", "中高", "高", "极高"] as const;
const FUND_RISK_EN: Record<string, string> = {
  中低: "Low",
  中: "Medium",
  中高: "Medium-High",
  高: "High",
  极高: "Very High",
};

const BETTING_DS_ZH = "PDF：17 家加密赌场 六维深度评测 v3（2026-11-30）";
const BETTING_DS_EN = "PDF: 17 Crypto Casinos 6D In-Depth Review v3 (2026-11-30)";
const DEX_DS_ZH =
  "公开信息与宣传资料：JB8.ai 网络信息收集 PLATFORM_INFO.md（2026-12-01），dex-a.md、dex-b.md";
const DEX_DS_EN =
  "Public information and promotional materials: JB8.ai web intelligence collection, PLATFORM_INFO.md (2026-12-01), dex-a.md, dex-b.md";

type HistoryBrand = { slug: string; dataSource: string; dataSourceI18n?: Record<string, string> | null };
const history = JSON.parse(read("lib/data/evaluation-history.json")) as {
  snapshots: Array<{ modules: Array<{ module: string; brands: HistoryBrand[] }> }>;
};
const brandsOf = (module: string) =>
  history.snapshots[0].modules.find((m) => m.module === module)?.brands ?? [];

describe("① CompareTable / RankingList fundRisk 走词典显示", () => {
  it("CompareTable：labels 含 fundRiskValues，资金风险行查词典", () => {
    const src = read("components/evaluation/CompareTable.tsx");
    expect(src).toContain("fundRiskValues: Record<string, string>");
    expect(src).toContain("labels.fundRiskValues[b.fundRisk] ?? b.fundRisk");
    expect(src).not.toContain('{b.fundRisk ?? "—"}');
  });

  it("RankingList：筛选下拉选项与行渲染查词典；对比表透传 fundRiskValues", () => {
    const src = read("components/evaluation/RankingList.tsx");
    expect(src).toContain("{labels.fundRiskValues[r] ?? r}");
    expect(src).toContain("labels.fundRiskValues[r.fundRisk] ?? r.fundRisk");
    expect(src).toContain("fundRiskValues: labels.fundRiskValues");
    // 筛选值仍用中文枚举原文（数据值不变，只改显示）。
    expect(src).toContain("value={r}");
    expect(src).toContain("r.fundRisk === fundRisk");
  });

  it("buildEvaluationLabels：en 的 fundRiskValues 5 值全为英文、无 CJK；zh-CN 仍为中文原文", () => {
    const pickFrom = (locale: string) => (p: string, fb: string) => {
      const [section, key] = p.split(".");
      return readJson(locale)[section]?.[key] ?? fb;
    };
    const en = buildEvaluationLabels(pickFrom("en"));
    for (const r of FUND_RISKS) {
      expect(en.fundRiskValues[r]).toBe(FUND_RISK_EN[r]);
      expect(en.fundRiskValues[r]).not.toMatch(CJK);
    }
    const zh = buildEvaluationLabels(pickFrom("zh-CN"));
    for (const r of FUND_RISKS) expect(zh.fundRiskValues[r]).toBe(r);
  });
});

describe("② betting/dex history dataSource 补 en 译文", () => {
  it("JSON：betting 17 家 + dex 13 家均有 dataSourceI18n.en，无 CJK；cex 15 家未动", () => {
    const betting = brandsOf("betting");
    const dex = brandsOf("dex");
    const cex = brandsOf("cex");
    expect(betting).toHaveLength(17);
    expect(dex).toHaveLength(13);
    expect(cex).toHaveLength(15);
    for (const b of betting) {
      expect(b.dataSource).toBe(BETTING_DS_ZH);
      expect(b.dataSourceI18n?.en).toBe(BETTING_DS_EN);
      expect(b.dataSourceI18n?.en).not.toMatch(CJK);
    }
    for (const b of dex) {
      expect(b.dataSource).toBe(DEX_DS_ZH);
      expect(b.dataSourceI18n?.en).toBe(DEX_DS_EN);
      expect(b.dataSourceI18n?.en).not.toMatch(CJK);
    }
    for (const b of cex) expect(b.dataSourceI18n?.en).toContain("cex-a.md, cex-b.md");
  });

  it("localizedDataSource：en 取译文，zh-CN 与缺译文语种回中文原文", () => {
    const stake = brandsOf("betting").find((b) => b.slug === "stake")!;
    const gmx = brandsOf("dex").find((b) => b.slug === "gmx")!;
    expect(localizedDataSource(stake, "en")).toBe(BETTING_DS_EN);
    expect(localizedDataSource(stake, "zh-CN")).toBe(BETTING_DS_ZH);
    expect(localizedDataSource(stake, "ko")).toBe(BETTING_DS_ZH);
    expect(localizedDataSource(gmx, "en")).toBe(DEX_DS_EN);
    expect(localizedDataSource(gmx, "zh-CN")).toBe(DEX_DS_ZH);
    expect(localizedDataSource(gmx, null)).toBe(DEX_DS_ZH);
  });
});

describe("渲染级：CompareTable / BrandHistoryFeed 英文页无中文残留", () => {
  const pickFrom = (locale: string) => (p: string, fb: string) => {
    const [section, key] = p.split(".");
    return readJson(locale)[section]?.[key] ?? fb;
  };

  it("CompareTable 渲染：en 页资金风险显示 High/Low，zh-CN 页显示 高/中低", () => {
    const dims: DimensionDef[] = [{ key: "funds", name: "Fund Safety", weight: 20 }];
    const mkBrand = (slug: string, name: string, fundRisk: FundRisk, fundRefScore: number) =>
      ({
        slug,
        name,
        fundRisk,
        fundRefScore,
        composite: 80,
        grade: "A",
        licenseStatus: "可核验",
        dimensions: [
          {
            key: "funds",
            name: "Fund Safety",
            weight: 20,
            score: 80,
            evidence: "",
            source: "",
            sourceType: null,
          },
        ],
        moduleDef: {
          module: "betting",
          name: "Betting",
          dimensions: dims,
          gradeScale: [],
          fundRefWeights: null,
          status: "active",
        },
      }) as unknown as EvaluationBrandDetail;
    const render = (locale: string) => {
      const labels = buildEvaluationLabels(pickFrom(locale));
      return renderToStaticMarkup(
        createElement(CompareTable, {
          brands: [
            mkBrand("stake", "Stake", "高", 80),
            mkBrand("roobet", "Roobet", "中低", 70),
          ],
          locale,
          labels: {
            title: labels.compareTitle,
            composite: labels.sortComposite,
            fundRef: labels.fundRef,
            fundRisk: labels.fundRisk,
            license: labels.licenseStatus,
            remove: labels.remove,
            clearAll: labels.compareClear,
            dimNames: labels.dimNames,
            licenseStatusValues: labels.licenseStatusValues,
            fundRiskValues: labels.fundRiskValues,
          },
          onRemove: () => {},
          onClear: () => {},
        }),
      );
    };
    const enHtml = render("en");
    expect(enHtml).toContain("High");
    expect(enHtml).toContain("Low");
    expect(enHtml).not.toContain("高");
    expect(enHtml).not.toContain("中低");
    const zhHtml = render("zh-CN");
    expect(zhHtml).toContain("高");
    expect(zhHtml).toContain("中低");
    expect(zhHtml).not.toContain("High");
    expect(zhHtml).not.toContain("Low");
  });

  it("BrandHistoryFeed 渲染：betting/dex 的 en 页数据来源为英文译文，zh-CN 页为中文原文", () => {
    const renderFeed = (module: ModuleId, slug: string, locale: string) => {
      const entries: BrandHistoryEntry[] = getBrandHistory(module, slug).map(
        ({ snapshot, brand }) => ({
          snapshotId: snapshot.snapshotId,
          snapshotDate: snapshot.snapshotDate,
          note: snapshot.note,
          brand,
        }),
      );
      expect(entries.length).toBeGreaterThan(0);
      const dimensions = getHistoryModule(latestHistorySnapshot(), module)?.dimensions ?? [];
      const dict = readJson(locale);
      const labels = buildHistoryLabels((p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f);
      return renderToStaticMarkup(
        createElement(BrandHistoryFeed, { entries, dimensions, labels, badgeLabel: "6D", locale }),
      );
    };
    const stakeEn = renderFeed("betting", "stake", "en");
    expect(stakeEn).toContain(BETTING_DS_EN);
    expect(stakeEn).not.toContain(BETTING_DS_ZH);
    const stakeZh = renderFeed("betting", "stake", "zh-CN");
    expect(stakeZh).toContain(BETTING_DS_ZH);
    const gmxEn = renderFeed("dex", "gmx", "en");
    expect(gmxEn).toContain(DEX_DS_EN);
    expect(gmxEn).not.toContain(DEX_DS_ZH);
    const gmxZh = renderFeed("dex", "gmx", "zh-CN");
    expect(gmxZh).toContain(DEX_DS_ZH);
  });
});
