/**
 * 地球仪 polish-4f 定向测试：悬停 tooltip 钳位修复。
 * 纯函数 + 源码断言；不依赖 WebGL / DOM；三处（左/中/右）真实悬停由 4f 在
 * cf:preview 用 Playwright 真实鼠标验证（probe-4f-t1）。
 *
 * 背景（4e 复现，preview 8791）：节点悬停本身工作（400ms 内出 pill，
 * 11px、0.15s 淡入），但 pill 横坐标被 `Math.min(hoverTip.x + 14, 260)`
 * 钳住——桌面舞台约 1230px 宽，右侧节点悬停时 pill 出现在 x=260、
 * 距光标约 700px，用户基本无法把标签与节点关联；live 浏览器任务
 * “未见标签”主因即在此（另有命中点极小、节点漂移 ±30–60px）。
 * 修法：positionHoverTip 按舞台宽/高相对钳位——优先放光标右下（+14px），
 * 右/下缘超舞台时翻到光标左侧/上方，再钳到舞台内边距 8px；GlobeSection
 * 用 layout effect 实测 pill 与舞台尺寸后定位（pill 宽随标签长度变）。
 * 11px pill + 150ms 淡入、命中点逻辑、tooltip 内容均不动。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { positionHoverTip } from "@/components/globe/GlobeStage";

const sectionSrc = readFileSync(
  path.join(process.cwd(), "components/globe/GlobeSection.tsx"),
  "utf8",
);

// 桌面舞台 1230×598（4e 实测画布尺寸）；pill 高取 24px（11px 字 + py-0.5 + 边框）。
const STAGE_W = 1230;
const STAGE_H = 598;
const TIP_H = 24;

describe("positionHoverTip：左/中节点放光标右下", () => {
  it("左侧节点：left = x + 14，top = y + 14", () => {
    expect(positionHoverTip(100, 100, 120, TIP_H, STAGE_W, STAGE_H)).toEqual({
      left: 114,
      top: 114,
    });
  });

  it("中央节点：同样右下，不钳位", () => {
    expect(positionHoverTip(600, 300, 120, TIP_H, STAGE_W, STAGE_H)).toEqual({
      left: 614,
      top: 314,
    });
  });
});

describe("positionHoverTip：右侧节点翻到光标左侧", () => {
  it("右缘超舞台时翻左：pill 右缘距光标 14px", () => {
    // x=1100：1114 + 120 = 1234 > 1230 - 8，翻左。
    const p = positionHoverTip(1100, 300, 120, TIP_H, STAGE_W, STAGE_H);
    expect(p).toEqual({ left: 966, top: 314 });
    expect(p.left + 120).toBe(1100 - 14);
  });

  it("4e 复现点：旧钳位会给 left=260，新定位离光标约 14px（不回左侧）", () => {
    const p = positionHoverTip(1100, 300, 120, TIP_H, STAGE_W, STAGE_H);
    expect(p.left).toBeGreaterThan(800);
    expect(p.left).not.toBe(260);
  });

  it("翻左后仍超左缘时钳到边距 8", () => {
    expect(positionHoverTip(100, 100, 280, TIP_H, 300, STAGE_H)).toEqual({
      left: 8,
      top: 114,
    });
  });

  it("左缘附近不翻：pill 能放下即右下", () => {
    expect(positionHoverTip(10, 100, 200, TIP_H, 300, STAGE_H)).toEqual({
      left: 24,
      top: 114,
    });
  });
});

describe("positionHoverTip：纵向同理（下缘超舞台翻上）", () => {
  it("底部节点翻上：pill 下缘距光标 14px", () => {
    const p = positionHoverTip(600, 580, 120, TIP_H, STAGE_W, STAGE_H);
    expect(p).toEqual({ left: 614, top: 542 });
    expect(p.top + TIP_H).toBe(580 - 14);
  });

  it("翻上后仍超顶缘时钳到边距 8", () => {
    expect(positionHoverTip(600, 2, 120, 600, STAGE_W, STAGE_H).top).toBe(8);
  });
});

describe("positionHoverTip：全舞台扫掠不变量", () => {
  it("任意落点：pill 在舞台内边距内，且光标在 pill 内或距最近边 ≤14px", () => {
    for (const tipW of [60, 120, 200]) {
      for (let x = 0; x <= STAGE_W; x += 37) {
        for (const y of [0, 100, 300, 570, 597]) {
          const p = positionHoverTip(x, y, tipW, TIP_H, STAGE_W, STAGE_H);
          expect(p.left).toBeGreaterThanOrEqual(8);
          expect(p.left + tipW).toBeLessThanOrEqual(STAGE_W - 8);
          expect(p.top).toBeGreaterThanOrEqual(8);
          expect(p.top + TIP_H).toBeLessThanOrEqual(STAGE_H - 8);
          const nearX =
            (p.left <= x && x <= p.left + tipW) ||
            Math.min(Math.abs(p.left - x), Math.abs(p.left + tipW - x)) <= 14;
          const nearY =
            (p.top <= y && y <= p.top + TIP_H) ||
            Math.min(Math.abs(p.top - y), Math.abs(p.top + TIP_H - y)) <= 14;
          expect(nearX).toBe(true);
          expect(nearY).toBe(true);
        }
      }
    }
  });

  it("手机 390 舞台（358×340）：右侧节点同样翻左不越界", () => {
    const p = positionHoverTip(300, 200, 120, TIP_H, 358, 340);
    expect(p.left).toBe(300 - 120 - 14);
    expect(p.left + 120).toBeLessThanOrEqual(358 - 8);
  });
});

describe("positionHoverTip：退化输入不抛错、回右下偏移", () => {
  it("尺寸 ≤0 或舞台 0 宽时回旧式偏移", () => {
    expect(positionHoverTip(100, 100, 0, TIP_H, STAGE_W, STAGE_H)).toEqual({
      left: 114,
      top: 114,
    });
    expect(positionHoverTip(100, 100, 120, TIP_H, 0, STAGE_H)).toEqual({
      left: 114,
      top: 114,
    });
  });

  it("非有限坐标不泄漏 NaN", () => {
    const p = positionHoverTip(Number.NaN, 100, 120, TIP_H, STAGE_W, STAGE_H);
    expect(Number.isFinite(p.left)).toBe(true);
    expect(Number.isFinite(p.top)).toBe(true);
  });
});

describe("GlobeSection 接线：旧绝对钳位已删、相对定位在位", () => {
  it("不再有 Math.min(hoverTip.x + 14, 260)", () => {
    expect(sectionSrc).not.toContain("Math.min(hoverTip.x + 14, 260)");
    expect(sectionSrc).not.toContain(", 260)");
  });

  it("pill 位置走 positionHoverTip（自 GlobeStage 引入），实测后直接写 DOM 位置", () => {
    expect(sectionSrc).toContain("positionHoverTip } from \"./GlobeStage\"");
    expect(sectionSrc).toContain("const p = positionHoverTip(");
    expect(sectionSrc).toContain("el.style.left = `${p.left}px`");
    expect(sectionSrc).toContain("el.style.top = `${p.top}px`");
  });

  it("pill 尺寸用 layout effect 实测（tipRef + getBoundingClientRect），首帧透明态为右下偏移", () => {
    expect(sectionSrc).toContain("useLayoutEffect");
    expect(sectionSrc).toContain("ref={tipRef}");
    expect(sectionSrc).toContain("getBoundingClientRect()");
    expect(sectionSrc).toContain("style={{ left: hoverTip.x + 14, top: hoverTip.y + 14 }}");
  });

  it("11px 窄 pill + 150ms 淡入未动", () => {
    expect(sectionSrc).toContain("text-[11px] text-white/75 transition-opacity duration-150");
  });

  it("命中点逻辑与 tooltip 内容未动：handleHover 仍按 kind 分流、label 仍取品牌/国家名", () => {
    expect(sectionSrc).toContain("if (hit.kind === \"platform\" || hit.kind === \"starlink\")");
    expect(sectionSrc).toContain("setHoverTip({ x: hit.x, y: hit.y, label: name })");
  });
});
