/**
 * 地球仪 polish-4e 定向测试：页面滚动联动缩放修复（第二项，必修）。
 * 纯函数 + 源码断言；不依赖 WebGL / DOM；舞台交互本身由 4e 在 cf:preview 真实浏览器验证。
 *
 * 背景（live 浏览器 staging f24f9ab2 复验，两次复现）：在地球仪区域之外向下滚页面，
 * 地球相机会同步缩小（直径约 265px→170px）；滚回顶部不恢复、静置 30 秒不恢复，
 * 只能点 Reset。根因：滚轮监听在整块画布（1230×598，地球圆盘仅约 286px）上，
 * 页面滚动时画布滑到指针下方，后续滚轮全进缩放（zoomTarget 粘住不恢复），且
 * preventDefault 拦住页面继续滚动（实测 scrollY 卡在 240 不动）。
 * 修法：onWheel 只认圆盘内落点（大气罩 + 10% 宽容），落点在外直接放行滚页面。
 *
 * 第一项（节点 tooltip）经 4e 复现未证实缺失：节点悬停确能出 pill（Betpanda /
 * Shuffle / FortuneJack / Stake 均在 400ms 内出现，11px、opacity 1），故不改代码、
 * 不在此文件中断言；另见检查点 §3.6（pill 被 Math.min(x+14, 260) 钳到舞台左侧，
 * 右侧节点悬停时 pill 出现在离指针约 700px 处，疑为 live 任务“未见标签”的主因，
 * 待主会话另定是否修）。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GLOBE_ATMOSPHERE_RADIUS,
  GLOBE_EARTH_RADIUS,
  globeDiscScreenRadius,
  globeWheelGestureMode,
} from "@/components/globe/GlobeStage";

const stageSrc = readFileSync(
  path.join(process.cwd(), "components/globe/GlobeStage.tsx"),
  "utf8",
);

describe("globeDiscScreenRadius：透视圆盘屏上半径", () => {
  it("桌面 1440 画布（高 598、视距 27.69）：地球圆盘半径约 143px", () => {
    expect(globeDiscScreenRadius(598, 27.69)).toBeCloseTo(143.0, 0);
  });

  it("大气罩（5.75）比地球本体大 15.6%（实测 rimfit 直径约 349px 含辉光）", () => {
    expect(globeDiscScreenRadius(598, 27.69, 42, GLOBE_ATMOSPHERE_RADIUS)).toBeCloseTo(
      165.35,
      0,
    );
    expect(
      globeDiscScreenRadius(598, 27.69, 42, GLOBE_ATMOSPHERE_RADIUS) /
        globeDiscScreenRadius(598, 27.69),
    ).toBeCloseTo(1.1563, 3);
  });

  it("距离越近圆盘越大；画布越高圆盘越大", () => {
    expect(globeDiscScreenRadius(598, 20)).toBeCloseTo(201.12, 0);
    expect(globeDiscScreenRadius(598, 20)).toBeGreaterThan(
      globeDiscScreenRadius(598, 27.69),
    );
    expect(globeDiscScreenRadius(340, 27.69)).toBeCloseTo(81.3, 0);
    expect(globeDiscScreenRadius(340, 27.69)).toBeLessThan(
      globeDiscScreenRadius(598, 27.69),
    );
  });

  it("退化输入回 0（调用点回退为旧行为，不抛错、不禁缩放）", () => {
    expect(globeDiscScreenRadius(0, 27.69)).toBe(0);
    expect(globeDiscScreenRadius(598, GLOBE_EARTH_RADIUS)).toBe(0);
    expect(globeDiscScreenRadius(598, 3)).toBe(0);
    expect(globeDiscScreenRadius(598, Number.NaN)).toBe(0);
    expect(globeDiscScreenRadius(598, 27.69, 42, 0)).toBe(0);
  });

  it("默认半径即地球半径 5", () => {
    expect(GLOBE_EARTH_RADIUS).toBe(5);
    expect(globeDiscScreenRadius(598, 27.69, 42)).toBe(
      globeDiscScreenRadius(598, 27.69, 42, 5),
    );
  });
});

describe("globeWheelGestureMode：同一手势内模式锁定（三信号）", () => {
  it("首 tick 按落点定模式：圆盘内缩放、圆盘外滚页面", () => {
    expect(globeWheelGestureMode(null, 0, false, false, true)).toBe("zoom");
    expect(globeWheelGestureMode(null, 0, false, false, false)).toBe("scroll");
  });

  it("滚页面手势内保持滚页面：页面滚过、间隔在阈值内、指针没动，即使圆盘已滑到指针下方", () => {
    expect(globeWheelGestureMode("scroll", 80, true, false, true)).toBe("scroll");
    // 慢渲染下 tick 间隔可达 5.8 秒（probe-4e-t2c），10 秒阈值内仍锁定。
    expect(globeWheelGestureMode("scroll", 5800, true, false, true)).toBe("scroll");
    expect(globeWheelGestureMode("scroll", 10000, true, false, true)).toBe("scroll");
  });

  it("页面没动时按当前落点重判（页滚到顶/底）：圆盘上滚轮即缩放", () => {
    expect(globeWheelGestureMode("scroll", 80, false, false, true)).toBe("zoom");
    expect(globeWheelGestureMode("scroll", 80, false, false, false)).toBe("scroll");
  });

  it("间隔超阈值后按当前落点重判", () => {
    expect(globeWheelGestureMode("scroll", 10001, true, false, true)).toBe("zoom");
    expect(globeWheelGestureMode("zoom", 20000, true, false, false)).toBe("scroll");
  });

  it("指针移动即新手势：按当前落点重判", () => {
    expect(globeWheelGestureMode("scroll", 80, true, true, true)).toBe("zoom");
    expect(globeWheelGestureMode("zoom", 80, true, true, false)).toBe("scroll");
  });

  it("缩放手势内页面没动：圆盘上继续缩放", () => {
    expect(globeWheelGestureMode("zoom", 80, false, false, true)).toBe("zoom");
  });
});

describe("onWheel 只认圆盘内落点 + 手势模式锁定（源码断言）", () => {
  const wheelBlock = stageSrc.match(/const onWheel[\s\S]*?\n    \};/);

  it("onWheel 存在且先算圆盘半径与手势模式再决定是否 preventDefault", () => {
    expect(wheelBlock).not.toBeNull();
    const body = wheelBlock?.[0] ?? "";
    expect(body).toContain("globeDiscScreenRadius");
    expect(body).toContain("globeWheelGestureMode");
    expect(body).toContain("GLOBE_ATMOSPHERE_RADIUS");
    // 圆盘判定与模式判定都在 preventDefault 之前；滚页面模式直接 return 放行。
    expect(body.indexOf("globeDiscScreenRadius")).toBeLessThan(
      body.indexOf("preventDefault"),
    );
    expect(body.indexOf("globeWheelGestureMode")).toBeLessThan(
      body.indexOf("preventDefault"),
    );
    expect(body).toContain('if (wheelMode === "scroll") return;');
  });

  it("onWheel 用三信号锁定手势模式：间隔 + scrollY 变化 + 指针移动", () => {
    const body = wheelBlock?.[0] ?? "";
    expect(body).toContain("window.scrollY");
    expect(body).toContain("scrollMoved");
    expect(body).toContain("lastWheelX");
    expect(body).toContain("lastWheelY");
    expect(body).toContain("performance.now()");
  });

  it("onWheel 不再以 preventDefault 开头（旧整画布劫持已删）", () => {
    const body = wheelBlock?.[0] ?? "";
    expect(body).not.toMatch(/const onWheel = \(e: WheelEvent\) => \{\n\s*e\.preventDefault\(\)/);
  });
});
