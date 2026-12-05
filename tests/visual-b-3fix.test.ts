/**
 * 换色 B 视觉巡查 3 项真问题修复断言（2026-12-03，CTO 派 visual-b-3fix lane）。
 * 源码级断言（本仓惯用模式，见 home-visual-fixes-20261201 测试）：
 * ① 评测页排行榜 logo 圆圈：宽版 wordmark 不切片、兜底首字母不重叠；
 * ② 首页合作平台条：最长展示名“Cwallet（1000X）”不截断；
 * ③ 全站页脚：“Affiliate 披露”不断成两行。
 * 回归守卫：We3 Betting 是用户 11-30 定的品牌名不动；评测页 390
 * Sportsbet.io 截断不修（正在下架），名字 truncate 兜底保留。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const RANKING = fs.readFileSync(
  path.join(process.cwd(), "components/evaluation/RankingList.tsx"),
  "utf8",
);
const TRACK = fs.readFileSync(
  path.join(process.cwd(), "components/LogoTrack.tsx"),
  "utf8",
);
const FOOTER = fs.readFileSync(
  path.join(process.cwd(), "components/Footer.tsx"),
  "utf8",
);
const PLATFORMS = fs.readFileSync(
  path.join(process.cwd(), "lib/data/platforms.ts"),
  "utf8",
);
const ZH_CN = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "locales/zh-CN.json"), "utf8"),
) as { footer: Record<string, string> };

/** 14px 字号下单行宽度估算（按 12px 版估算器等比放大：拉丁 7、数字 8、全角 14、空格 5）。 */
function estimateWidthPx(s: string): number {
  let w = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === " ") w += 5;
    else if (code >= 0x30 && code <= 0x39) w += 8;
    else if (code < 0x80) w += 7;
    else w += 14;
  }
  return w;
}

describe("① 评测页排行榜 logo 圆圈：整标完整、无双重文字", () => {
  it("宽版 wordmark 用 object-contain + 内边距，不再 object-cover 切片", () => {
    expect(RANKING).toContain("object-contain p-[3px]");
    expect(RANKING).not.toMatch(/className="[^"]*object-cover/);
  });

  it("兜底首字母只在图片未加载时显示，加载成功后隐藏", () => {
    expect(RANKING).toContain("RowLogo");
    expect(RANKING).toContain("{!loaded && !failed ? name.charAt(0) : null}");
    expect(RANKING).toContain("onLoad={() => setLoaded(true)}");
  });

  it("图片加载失败时隐藏 img、显示字母兜底", () => {
    expect(RANKING).toContain("onError={() => setFailed(true)}");
    expect(RANKING).toContain("{logoPath && !failed ? (");
  });

  it("圆圈容器与行内结构不动：32px 圆、行首位置、名字 truncate 保留", () => {
    expect(RANKING).toContain("h-8 w-8 shrink-0");
    expect(RANKING).toContain("<RowLogo name={r.name} logoPath={r.logoPath} />");
    expect(RANKING).toContain("truncate text-sm font-medium text-slate-100");
  });
});

describe("② 首页合作平台条：Cwallet（1000X）不截断", () => {
  it("展示名本身不动（已定的名字不改）", () => {
    expect(PLATFORMS).toContain("name: 'Cwallet（1000X）'");
  });

  it("卡片加宽：w-36 改 w-44，内容宽约 142px", () => {
    expect(TRACK).toContain("flex w-44 shrink-0 snap-start");
    expect(TRACK).not.toContain("flex w-36 shrink-0");
  });

  it("内容宽 142px 容得下实测 126px 的展示名（1280 与 390 均实测 sw 126）", () => {
    const contentWidth = 176 - 32 - 2; // w-44 176px − p-4 两侧 32px − 边框 2px
    expect(contentWidth).toBe(142);
    expect(126).toBeLessThanOrEqual(contentWidth);
    expect(estimateWidthPx("Cwallet（1000X）")).toBeLessThanOrEqual(contentWidth);
  });

  it("名字仍保留 truncate 兜底（未来更长名才截）", () => {
    expect(TRACK).toContain("w-full truncate text-center text-sm font-medium");
  });
});

describe("③ 全站页脚：Affiliate 披露不断行", () => {
  it("文案本身不动", () => {
    expect(ZH_CN.footer["legal_affiliate-disclosure"]).toBe("Affiliate 披露");
  });

  it("法律列按内容自适应列宽，不再 1fr/1fr 挤压", () => {
    expect(FOOTER).toContain("grid-cols-[auto_auto]");
    expect(FOOTER).not.toContain("grid-cols-2");
  });

  it("法律链接与品牌链接均不断行", () => {
    const hits = FOOTER.match(/whitespace-nowrap/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });
});

describe("回归守卫：不修的两项原样不动", () => {
  it("We3 Betting 是用户定的品牌名，不动", () => {
    expect(PLATFORMS).toContain("We3 Betting");
  });

  it("Sportsbet.io 在评测页仍走名字 truncate（下架前不另修）", () => {
    expect(RANKING).toContain("truncate text-sm font-medium text-slate-100");
  });
});
