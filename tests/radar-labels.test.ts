/**
 * 雷达图手机端标签裁切修复（2026-12-01 真机复现：390px 下左右标签被裁）。
 * 几何断言：短标签（含高亮 14px）在新 viewBox（-56 0 512 400）内左右各留 ≥5px。
 *
 * 桌面端全标签修复（2026-12-02 生产复现：1280px 下左右全名标签被 viewBox 裁切，
 * 如 "Customer Service & Reputation 65" 只剩 "& Reputation 65"）：
 * viewBox 再加宽（-56 0 512 400）+ 全标签按词换行（wrapRadarLabel，换行后
 * 12px/高亮 13px），六标签在两种字号状态下左右各留 ≥5px、上下不出界。
 *
 * 宽度估算（与组件 radarTextWidth 同一模型）：中文 1em，数字 0.55em，空格 0.3em，
 * 大写拉丁 0.65em，小写拉丁 0.55em，m/w/M/W 0.9em；粗体（高亮态）拉丁字母 ×1.12。
 * 分数取两位数（现网维度分均为两位数）。
 * 粗体系数来源：2026-12-02 真实渲染复核（Geist 字体 headless Chromium 实测），
 * 粗体比常规宽约 6–11%；旧模型不分粗细曾漏过 "Fund Safety 82" 高亮态
 * （实测 103.0px、旧模型 96.2px，右边距只剩 4.7px）。
 */
import { describe, expect, it } from "vitest";
import {
  deriveShortNames,
  packFullLabel,
  radarTextWidth,
  shortRadarLabel,
  wrapRadarLabel,
  type RadarPoint,
} from "@/components/evaluation/RadarChart";
import { DIM_EN_NAMES } from "@/components/evaluation/labels";

const CX = 200;
const CY = 200;
const LABEL_R = 132 + 30; // R + 30，与组件一致
const VB = { x0: -56, x1: -56 + 512, y0: 0, y1: 400 };
const LABEL_LINE_H = 15; // 与组件一致

function textWidth(s: string, fontSize: number, bold = false): number {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 0.3 * fontSize;
    else if (ch >= "0" && ch <= "9") w += 0.55 * fontSize;
    else if (ch === "m" || ch === "w" || ch === "M" || ch === "W")
      w += 0.9 * fontSize * (bold ? 1.12 : 1);
    else if (ch >= "A" && ch <= "Z") w += 0.65 * fontSize * (bold ? 1.12 : 1);
    else if (ch >= "a" && ch <= "z") w += 0.55 * fontSize * (bold ? 1.12 : 1);
    else w += 1 * fontSize;
  }
  return w;
}

/** 与组件一致的标签位置与锚点。返回 [左边缘, 右边缘]（viewBox 单位）。 */
function labelSpan(i: number, n: number, text: string, fontSize: number, bold = false): [number, number] {
  const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
  const lx = CX + LABEL_R * Math.cos(angle);
  const anchor =
    Math.cos(angle) > 0.35 ? "start" : Math.cos(angle) < -0.35 ? "end" : "middle";
  const w = textWidth(text, fontSize, bold);
  if (anchor === "start") return [lx, lx + w];
  if (anchor === "end") return [lx - w, lx];
  return [lx - w / 2, lx + w / 2];
}

/** 与组件一致：某顶点桌面端全标签的可用横宽（左右留 5px；上下居中整宽）。 */
function fullMaxWidth(i: number, n: number): number {
  const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
  const lx = CX + LABEL_R * Math.cos(angle);
  const anchor =
    Math.cos(angle) > 0.35 ? "start" : Math.cos(angle) < -0.35 ? "end" : "middle";
  if (anchor === "start") return VB.x1 - 5 - lx;
  if (anchor === "end") return lx - (VB.x0 + 5);
  return VB.x1 - VB.x0 - 10;
}

/** 某行标签的 span（含行高偏移后的纵向位置）。返回 [左, 右, 上, 下]。 */
function lineSpan(
  i: number,
  n: number,
  text: string,
  fontSize: number,
  dy: number,
  bold = false,
): [number, number, number, number] {
  const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
  const lx = CX + LABEL_R * Math.cos(angle);
  const ly = CY + LABEL_R * Math.sin(angle) + dy;
  const anchor =
    Math.cos(angle) > 0.35 ? "start" : Math.cos(angle) < -0.35 ? "end" : "middle";
  const w = textWidth(text, fontSize, bold);
  const h = fontSize / 2;
  if (anchor === "start") return [lx, lx + w, ly - h, ly + h];
  if (anchor === "end") return [lx - w, lx, ly - h, ly + h];
  return [lx - w / 2, lx + w / 2, ly - h, ly + h];
}

/** 与组件一致的桌面端全标签渲染：直接用组件导出的 packFullLabel（单一事实来源）。 */
function fullLabelRender(
  d: RadarPoint,
  i: number,
  n: number,
  active: boolean,
): { lines: string[]; fontSize: number } {
  const maxW = fullMaxWidth(i, n);
  const { lines, packSize, wrapped } = packFullLabel(d.name, d.score, maxW);
  const fontSize = wrapped ? (active ? packSize : packSize - 1) : active ? 14 : 13;
  return { lines, fontSize };
}

// 三模块真实维度名（顶点顺序），key 按库里约定；映射命中的 key 用真实 key。
const MODULES: Record<string, RadarPoint[]> = {
  betting: [
    { key: "kyc", name: "KYC 与风控", score: 85 },
    { key: "license", name: "合规与牌照", score: 90 },
    { key: "ui", name: "UI 体验", score: 88 },
    { key: "service", name: "客服服务", score: 80 },
    { key: "games", name: "游戏场馆", score: 75 },
    { key: "rewards", name: "奖励与出金", score: 82 },
  ],
  cex: [
    { key: "license", name: "合规与牌照", score: 92 },
    { key: "security", name: "资金安全", score: 82 },
    { key: "depth", name: "交易深度与流动性", score: 96 },
    { key: "fees", name: "费用水平", score: 70 },
    { key: "product", name: "产品与体验", score: 92 },
    { key: "support", name: "客服与口碑", score: 65 },
  ],
  dex: [
    { key: "audit", name: "合约安全与审计", score: 88 },
    { key: "liquidity", name: "流动性深度", score: 90 },
    { key: "experience", name: "交易体验", score: 85 },
    { key: "fees", name: "费用水平", score: 72 },
    { key: "coverage", name: "链与资产覆盖", score: 80 },
    { key: "community", name: "社区与口碑", score: 78 },
  ],
};

// 英文全名（顶点顺序与中文一致），桌面端换行断言用。
const EN_MODULES: Record<string, RadarPoint[]> = {
  betting: [
    { key: "kyc", name: "KYC & Risk Control", score: 85 },
    { key: "license", name: "Compliance & Licensing", score: 90 },
    { key: "ui", name: "UI Experience", score: 88 },
    { key: "service", name: "Customer Service", score: 80 },
    { key: "games", name: "Games", score: 75 },
    { key: "rewards", name: "Rewards & Withdrawals", score: 82 },
  ],
  cex: [
    { key: "license", name: "Compliance & Licensing", score: 92 },
    { key: "funds", name: "Fund Safety", score: 82 },
    { key: "depth", name: "Trading Depth & Liquidity", score: 96 },
    { key: "fees", name: "Fees", score: 70 },
    { key: "product", name: "Product & Experience", score: 92 },
    { key: "support", name: "Customer Service & Reputation", score: 65 },
  ],
  dex: [
    { key: "audit", name: "Contract Security & Audits", score: 88 },
    { key: "liquidity", name: "Liquidity Depth", score: 90 },
    { key: "experience", name: "Trading Experience", score: 85 },
    { key: "fees", name: "Fees", score: 72 },
    { key: "coverage", name: "Chain & Asset Coverage", score: 80 },
    { key: "community", name: "Community & Reputation", score: 78 },
  ],
};

describe("radar short labels fit the widened viewBox", () => {
  it("maps the four long names to short labels, others unchanged", () => {
    expect(shortRadarLabel({ key: "depth", name: "交易深度与流动性", score: 96 })).toBe("交易深度");
    expect(shortRadarLabel({ key: "audit", name: "合约安全与审计", score: 88 })).toBe("合约安全");
    expect(shortRadarLabel({ key: "coverage", name: "链与资产覆盖", score: 80 })).toBe("资产覆盖");
    expect(shortRadarLabel({ key: "kyc", name: "KYC 与风控", score: 85 })).toBe("KYC风控");
    expect(shortRadarLabel({ key: "license", name: "合规与牌照", score: 92 })).toBe("合规与牌照");
    expect(shortRadarLabel({ key: "support", name: "客服与口碑", score: 65 })).toBe("客服与口碑");
  });

  it("falls back to the first 4 chars for unknown keys longer than 5 chars", () => {
    expect(shortRadarLabel({ key: "mystery", name: "某某某某某某一", score: 70 })).toBe("某某某某");
    expect(shortRadarLabel({ key: "mystery", name: "五个字名", score: 70 })).toBe("五个字名");
  });

  it("short labels leave >= 5px margin on both sides at 13px and 14px (highlight)", () => {
    for (const [module, dims] of Object.entries(MODULES)) {
      for (const fontSize of [13, 14]) {
        dims.forEach((d, i) => {
          const text = `${shortRadarLabel(d)} ${d.score}`;
          // 14px 只在高亮态出现，高亮是粗体，按粗体宽度算。
          const [l, r] = labelSpan(i, dims.length, text, fontSize, fontSize === 14);
          expect(l, `${module} i=${i} "${text}" @${fontSize}px left margin`).toBeGreaterThanOrEqual(
            VB.x0 + 5,
          );
          expect(r, `${module} i=${i} "${text}" @${fontSize}px right margin`).toBeLessThanOrEqual(
            VB.x1 - 5,
          );
        });
      }
    }
  });

  it("short labels also fit vertically inside the viewBox", () => {
    for (const dims of Object.values(MODULES)) {
      dims.forEach((d, i) => {
        const angle = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
        const ly = CY + LABEL_R * Math.sin(angle);
        expect(ly - 14 / 2).toBeGreaterThanOrEqual(VB.y0);
        expect(ly + 14 / 2).toBeLessThanOrEqual(VB.y1);
      });
    }
  });
});

describe("shortNames prop derives short labels from localized dimNames (P2)", () => {
  it("shortRadarLabel prefers provided shortNames over hardcoded Chinese", () => {
    expect(
      shortRadarLabel({ key: "depth", name: "Trading Depth & Liquidity", score: 96 }, { depth: "Trading" }),
    ).toBe("Trading");
    expect(
      shortRadarLabel({ key: "kyc", name: "KYC & Risk Control", score: 85 }, { kyc: "KYC" }),
    ).toBe("KYC");
  });

  it("deriveShortNames: English first word, Chinese hand-tuned short names", () => {
    const en = deriveShortNames(DIM_EN_NAMES);
    expect(en.depth).toBe("Trading");
    expect(en.audit).toBe("Contract");
    expect(en.coverage).toBe("Chain");
    expect(en.kyc).toBe("KYC");
    // 首词过长（Compliance 10 字）时取最短实词 Licensing，不截词中。
    expect(en.license).toBe("Licensing");
    expect(en.fees).toBe("Fees");
    const zh: Record<string, string> = {
      depth: "交易深度与流动性",
      audit: "合约安全与审计",
      coverage: "链与资产覆盖",
      kyc: "KYC 与风控",
      license: "合规与牌照",
      fees: "费用水平",
    };
    const zhShort = deriveShortNames(zh);
    expect(zhShort.depth).toBe("交易深度");
    expect(zhShort.audit).toBe("合约安全");
    expect(zhShort.coverage).toBe("资产覆盖");
    expect(zhShort.kyc).toBe("KYC风控");
  });

  it("derived English short labels leave >= 5px margin on both sides at 13px and 14px", () => {
    const enShort = deriveShortNames(DIM_EN_NAMES);
    const enModules = EN_MODULES;
    for (const [module, dims] of Object.entries(enModules)) {
      for (const fontSize of [13, 14]) {
        dims.forEach((d, i) => {
          const text = `${shortRadarLabel(d, enShort)} ${d.score}`;
          // 14px 只在高亮态出现，高亮是粗体，按粗体宽度算。
          const [l, r] = labelSpan(i, dims.length, text, fontSize, fontSize === 14);
          expect(l, `${module} i=${i} "${text}" @${fontSize}px left margin`).toBeGreaterThanOrEqual(
            VB.x0 + 5,
          );
          expect(r, `${module} i=${i} "${text}" @${fontSize}px right margin`).toBeLessThanOrEqual(
            VB.x1 - 5,
          );
        });
      }
    }
  });
});

describe("desktop full labels fit the widened viewBox (2026-12-02 fix)", () => {
  it("wrapRadarLabel wraps the reported Binance labels", () => {
    // 右下顶点（Trading Depth & Liquidity 96）与左上顶点（Customer Service & Reputation 65）
    expect(wrapRadarLabel("Trading Depth & Liquidity", 96, fullMaxWidth(2, 6), 13)).toEqual([
      "Trading Depth",
      "& Liquidity 96",
    ]);
    expect(wrapRadarLabel("Customer Service & Reputation", 65, fullMaxWidth(5, 6), 13)).toEqual([
      "Customer",
      "Service &",
      "Reputation 65",
    ]);
    expect(wrapRadarLabel("Product & Experience", 92, fullMaxWidth(4, 6), 13)).toEqual([
      "Product &",
      "Experience 92",
    ]);
    // 中文无空格名对半切，分数挂后半
    expect(wrapRadarLabel("交易深度与流动性", 96, fullMaxWidth(2, 6), 13)).toEqual([
      "交易深度",
      "与流动性 96",
    ]);
    expect(wrapRadarLabel("合约安全与审计", 88, fullMaxWidth(1, 6), 13)).toEqual([
      // 7 字中文名单行 109.2px ≤ 新 maxW 110.7px，放得下不再对半切（旧 viewBox 下 maxW 102.7 才切）。
      "合约安全与审计 88",
    ]);
    // 短名不换行
    expect(wrapRadarLabel("Fees", 70, fullMaxWidth(3, 6), 13)).toEqual(["Fees 70"]);
    expect(wrapRadarLabel("资金安全", 82, fullMaxWidth(1, 6), 13)).toEqual(["资金安全 82"]);
  });

  it("bold active widths decide wrapping (2026-12-02 real-render catch: Fund Safety 82)", () => {
    // 右上顶点（i=1）的侧标签可用宽；"Fund Safety 82" 是唯一单行临界标签。
    const maxW = fullMaxWidth(1, 6);
    // 高亮态 14px 粗体单行放不下 → 必须换行；换行后 13px 粗体单行放得下。
    expect(radarTextWidth("Fund Safety 82", 14, true)).toBeGreaterThan(maxW);
    expect(radarTextWidth("Fund Safety 82", 13, true)).toBeLessThanOrEqual(maxW);
    expect(wrapRadarLabel("Fund Safety", 82, maxW, 13)).toEqual(["Fund Safety 82"]);
    // 非粗体模型会误判：14px 非粗体单行在新 maxW 下放得下，遮住高亮态超宽。
    expect(radarTextWidth("Fund Safety 82", 14, false)).toBeLessThanOrEqual(maxW);
    // 粗体系数：实测粗体比常规宽约 6–11%，模型取 1.12 覆盖。
    expect(radarTextWidth("Fund Safety 82", 13, true)).toBeGreaterThan(
      radarTextWidth("Fund Safety 82", 13, false),
    );
  });

  it("wrapped + single-line full labels stay inside the viewBox at 12/13/14px", () => {
    const all = { ...MODULES, ...EN_MODULES };
    for (const [module, dims] of Object.entries(all)) {
      dims.forEach((d, i) => {
        for (const active of [false, true]) {
          const { lines, fontSize } = fullLabelRender(d, i, dims.length, active);
          lines.forEach((line, li) => {
            const dy = (li - (lines.length - 1) / 2) * LABEL_LINE_H;
            // 高亮态是粗体，按粗体宽度算行宽。
            const [l, r, t, b] = lineSpan(i, dims.length, line, fontSize, dy, active);
            expect(
              l,
              `${module} i=${i} "${line}" @${fontSize}px left margin`,
            ).toBeGreaterThanOrEqual(VB.x0 + 5);
            expect(
              r,
              `${module} i=${i} "${line}" @${fontSize}px right margin`,
            ).toBeLessThanOrEqual(VB.x1 - 5);
            expect(t, `${module} i=${i} "${line}" @${fontSize}px top`).toBeGreaterThanOrEqual(
              VB.y0,
            );
            expect(
              b,
              `${module} i=${i} "${line}" @${fontSize}px bottom`,
            ).toBeLessThanOrEqual(VB.y1);
          });
        }
      });
    }
  });

  it("desktop radar radius stays close to before (138.6 vs 134.1)", () => {
    const before = (132 * 420) / 400;
    const after = (132 * 520) / 512; // sm:max-w-[520px] / 新 viewBox 宽 512
    expect(Math.abs(after - before)).toBeLessThanOrEqual(6);
  });
});

describe("desktop full labels never split the score or a word (2026-12-04 fix)", () => {
  it("wrapRadarLabel keeps the score token whole even when it exceeds maxW", () => {
    // 生产复现：/en/evaluation "Rewards & Withdrawals 82" 的 "82" 曾被切成
    // "8"/"2" 两行——"Withdrawals 82" @13px 粗体 116.5px > 侧边可用宽 110.7px，
    // 旧 greedyPack → splitByWidth 按字切分。现含分数的末 token 绝不中切。
    expect(wrapRadarLabel("Rewards & Withdrawals", 82, fullMaxWidth(5, 6), 13)).toEqual([
      "Rewards &",
      "Withdrawals 82",
    ]);
  });

  it("packFullLabel drops the font size instead of splitting the score", () => {
    // "Withdrawals 82" @12px 粗体 107.5px ≤ 110.7px，降一档即放得下。
    expect(packFullLabel("Rewards & Withdrawals", 82, fullMaxWidth(5, 6))).toEqual({
      lines: ["Rewards &", "Withdrawals 82"],
      packSize: 12,
      wrapped: true,
    });
    // "UI Experience 90"：词间换行，分数完整、无断词。
    expect(packFullLabel("UI Experience", 90, fullMaxWidth(2, 6))).toEqual({
      lines: ["UI", "Experience 90"],
      packSize: 13,
      wrapped: true,
    });
    // "Fund Safety 82"：换行分支但仍单行，渲染字号约定不变。
    expect(packFullLabel("Fund Safety", 82, fullMaxWidth(1, 6))).toEqual({
      lines: ["Fund Safety 82"],
      packSize: 13,
      wrapped: true,
    });
  });

  it("every desktop full label rejoins exactly and fits at its pack size", () => {
    const all = { ...MODULES, ...EN_MODULES };
    for (const [module, dims] of Object.entries(all)) {
      dims.forEach((d, i) => {
        const maxW = fullMaxWidth(i, dims.length);
        const { lines, packSize } = packFullLabel(d.name, d.score, maxW);
        // 含空格的名：各行按空格拼回必须等于原文（分数/单词均未被切开）。
        if (d.name.includes(" ")) {
          expect(lines.join(" "), `${module} i=${i} rejoins`).toBe(`${d.name} ${d.score}`);
        }
        // 分数整体挂在末行末尾。
        expect(
          lines[lines.length - 1].endsWith(` ${d.score}`),
          `${module} i=${i} score attached`,
        ).toBe(true);
        for (const line of lines) {
          // 无独占一行的数字（分数被拆散的残留，如 "2"）。
          expect(line, `${module} i=${i} no lone-digit line`).not.toMatch(/^\d+$/);
          expect(
            radarTextWidth(line, packSize, true),
            `${module} i=${i} "${line}" fits at ${packSize}px bold`,
          ).toBeLessThanOrEqual(maxW);
        }
      });
    }
  });
});
