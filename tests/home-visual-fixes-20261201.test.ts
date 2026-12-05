/**
 * 首页视觉走查修复断言（2026-12-01，正式站实拍 1280/390）。
 * 源码级断言（本仓惯用模式，见 home-categories-removed 测试）：
 * ①⑥ 奖励卡头行：pill 去 max-w-36（改 max-w-full）+ 头行 flex-wrap，
 *    长 pill 换行不截断、品牌名有整行宽度；
 * ④ 资讯静态区：总数为奇数时末卡 lg:col-span-2 补满空位；
 * ⑤ Hero 第三入口卡副文案：zh-CN / zh-TW entryExplorerDesc 单行宽度
 *    ≤ 134px（1280 下卡片文字槽实测 134px；旧文案单行 147px 故折两行）。
 * 注意：⑤ 的字典断言在字典释放 / 分区裁定后才变绿，在此之前本文件
 * 只跑①④⑥部分（vitest -t）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const PAGE = fs.readFileSync(
  path.join(process.cwd(), "app/[locale]/(home)/page.tsx"),
  "utf8",
);
const ZH_CN = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "locales/zh-CN.json"), "utf8"),
) as { home: Record<string, string> };
const ZH_TW = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "locales/zh-TW.json"), "utf8"),
) as { home: Record<string, string> };

/** 12px 字号下单行宽度估算（与 1280 实测校准：旧文案估 150px，实测 147px，估算偏保守）。 */
function estimateWidthPx(s: string): number {
  let w = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === " ") w += 4;
    else if (code >= 0x30 && code <= 0x39) w += 7;
    else if (code < 0x80) w += 6;
    else w += 12;
  }
  return w;
}

describe("奖励卡头行（①⑥）：pill 不截断、品牌名不截断", () => {
  it("pill 不再限宽 144px：无 max-w-36，改 max-w-full", () => {
    expect(PAGE).not.toContain("chip max-w-36");
    expect(PAGE).toContain("chip max-w-full shrink-0 truncate");
  });

  it("头行允许换行：长 pill 折到第二行，不挤压品牌名", () => {
    expect(PAGE).toContain("flex min-w-0 flex-wrap items-center gap-3");
  });

  it("品牌名不被 pill 挤到截断：min-w-fit（内容宽为下限），放不下时 pill 先换行", () => {
    expect(PAGE).toContain("min-w-fit flex-1 truncate text-base font-semibold");
  });

  it("品牌名仍保留 truncate 兜底（超长名才截）", () => {
    expect(PAGE).toContain("min-w-fit flex-1 truncate text-base font-semibold");
  });
});

describe("资讯末卡（④）：奇数时末卡跨两列补满空位", () => {
  it("有奇数判定：静态总数 % 2", () => {
    expect(PAGE).toContain("oddStatic");
    expect(PAGE).toContain("staticArticles.length + staticPosts.length");
  });

  it("末卡加 lg:col-span-2（文章与帖子两路）", () => {
    expect(PAGE).toContain('lg:col-span-2');
    expect(PAGE).toContain("ai === staticArticles.length - 1");
    expect(PAGE).toContain("pi === staticPosts.length - 1");
  });

  it("偶数时不跨：条件里有 oddStatic 门控", () => {
    expect(PAGE).toMatch(/oddStatic && staticPosts\.length === 0 && ai ===/);
    expect(PAGE).toMatch(/oddStatic && pi === staticPosts\.length - 1/);
  });
});

describe("Hero 副文案（⑤）：单行宽度 ≤ 134px", () => {
  it("zh-CN：新文案单行放得下", () => {
    expect(ZH_CN.home.entryExplorerDesc).toBe("21 条链：地址、交易");
    expect(estimateWidthPx(ZH_CN.home.entryExplorerDesc)).toBeLessThanOrEqual(134);
  });

  it("zh-TW：新文案单行放得下", () => {
    expect(ZH_TW.home.entryExplorerDesc).toBe("21 條鏈：地址、交易");
    expect(estimateWidthPx(ZH_TW.home.entryExplorerDesc)).toBeLessThanOrEqual(134);
  });

  it("估算器与实测一致：旧文案估算超预算（回归保护）", () => {
    expect(estimateWidthPx("21 条链：地址、交易与区块")).toBeGreaterThan(134);
  });
});
