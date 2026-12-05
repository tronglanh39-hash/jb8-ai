/**
 * 地球仪 polish-1 定向测试：初始取景放大（宽高比适配 + 只容纳有成员轨道）。
 * 纯函数 + 源码断言；不依赖 WebGL / DOM；GlobeStage 组件本身由 cf:preview 实拍验证。
 * 基线实测（改前）：桌面 160px（26.8% 舞台高）、390px 90px（26.6% 舞台高）。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GLOBE_EARTH_RADIUS,
  GLOBE_LAZY_TEXTURE_ORDER,
  GLOBE_TEXTURE_URLS,
  globeFitDistance,
  globePopulatedRadius,
} from "@/components/globe/GlobeStage";

const TAN_21 = Math.tan((21 * Math.PI) / 180);
/** 地球占舞台高的比例 = 地球半径 / (距离 x tan(fov/2))。 */
const earthHeightFraction = (distance: number) =>
  GLOBE_EARTH_RADIUS / (distance * TAN_21);

const LAYERS_5 = [
  { radius: 8.6, members: [{}, {}, {}, {}, {}, {}] },
  { radius: 12.6, members: [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}] },
  { radius: 16.6, members: [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}] },
  { radius: 20.2, members: [] },
  { radius: 23.4, members: [] },
];

describe("globeFitDistance：宽高比适配取景", () => {
  it("桌面 1440x600（canvas 1230x598）距离约 27.7，比旧式 56.46 近一倍以上", () => {
    const d = globeFitDistance(16.6, 1230 / 598);
    expect(d).toBeCloseTo(27.7, 0);
    expect(d).toBeLessThan(56.46 / 1.8);
  });

  it("桌面取景由纵向主导（轨道投影椭圆半高 0.55R + 余量）", () => {
    const d = globeFitDistance(16.6, 1230 / 598);
    expect(d).toBeCloseTo((16.6 * 0.55 + 1.5) / TAN_21, 0);
  });

  it("390px（canvas 356x338）距离约 46.0，由横向主导（容纳 DEX 轨道）", () => {
    const d = globeFitDistance(16.6, 356 / 338);
    expect(d).toBeCloseTo(46.0, 0);
    expect(d).toBeCloseTo((16.6 + 2) / (TAN_21 * (356 / 338)), 0);
  });

  it("地球占舞台高比例：桌面约 47%、手机约 28%，均高于旧式 23%", () => {
    expect(earthHeightFraction(globeFitDistance(16.6, 1230 / 598))).toBeGreaterThan(0.45);
    expect(earthHeightFraction(globeFitDistance(16.6, 356 / 338))).toBeGreaterThan(0.27);
    expect(earthHeightFraction(56.46)).toBeCloseTo(0.231, 2);
  });

  it("距离随宽高比单调：越宽越近，越窄越远（窄屏仍容纳最外层有成员轨道）", () => {
    const wide = globeFitDistance(16.6, 2.4);
    const square = globeFitDistance(16.6, 1.0);
    expect(wide).toBeLessThan(square);
    expect(square).toBeCloseTo((16.6 + 2) / TAN_21, 0);
  });
});

describe("globePopulatedRadius：取景只按有成员轨道", () => {
  it("5 轨全量取 16.6（DEX），空轨 20.2 / 23.4 不参与取景", () => {
    expect(globePopulatedRadius(LAYERS_5)).toBe(16.6);
  });

  it("全部空轨时回退全部轨道最大值", () => {
    expect(
      globePopulatedRadius([
        { radius: 20.2, members: [] },
        { radius: 23.4, members: [] },
      ]),
    ).toBe(23.4);
  });

  it("空数组回退 1", () => {
    expect(globePopulatedRadius([])).toBe(1);
  });
});

describe("源码断言：旧取景公式已删，K5-B 加载逻辑未动", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/globe/GlobeStage.tsx"),
    "utf8",
  );

  it("旧式 fitDistance（maxRadius * 1.9 + 12）已不存在", () => {
    expect(src).not.toContain("=> maxRadius * 1.9 + 12");
    expect(src).not.toContain("fitDistance(maxOrbitRadius)");
    expect(src).toContain("fitDistance(maxPopulatedRadius)");
  });

  it("贴图加载仍为 WebP 主用 + 懒加载分批（K5-B 不得回归）", () => {
    expect(GLOBE_TEXTURE_URLS.day).toContain("earth-day-4k.webp");
    expect(GLOBE_LAZY_TEXTURE_ORDER).toEqual(["night", "water", "normal", "clouds"]);
    expect(src).toContain("requestIdleCallback");
    expect(src).not.toMatch(/Promise\.all\(/);
  });
});

describe("源码断言：polish-3 绝对时间自转 + 三层 Shader 星空（polish-4：星空改独立时钟）", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/globe/GlobeStage.tsx"),
    "utf8",
  );

  // polish-3 改写背景：旧星空为 2 层静态点阵（2600 点，PointsMaterial），
  // 自转为帧增量累加；滚轮缩放与选中推镜当时已删除。polish-4：用户 2026-12-05 07:27
  // 令恢复用户主动缩放，星空闪烁改独立时钟 starTime（自转冻结时不停）。
  it("星空为 3 层 ShaderMaterial（2200 + 400 + 120 = 2720 点），非静态点阵", () => {
    expect(src).toContain("star(2200, 2.1, new THREE.Color(0xffffff), 0.72, 300, 560)");
    expect(src).toContain("star(400, 3.0, new THREE.Color(0xc7d2fe), 0.58, 300, 520)");
    expect(src).toContain("star(120, 4.2, new THREE.Color(0x9fcaff), 0.34, 340, 600)");
    expect(2200 + 400 + 120).toBe(2720);
    expect(src).toContain("ShaderMaterial");
    expect(src).not.toContain("PointsMaterial");
  });

  it("每颗星独立相位 / 速度 / 大小 / 颜色，随独立时钟闪烁", () => {
    expect(src).toContain('"aPhase"');
    expect(src).toContain('"aSpeed"');
    expect(src).toContain('"aSize"');
    expect(src).toContain('"aColor"');
    expect(src).toContain("uTime");
    expect(src).toContain("material.uniforms.uTime.value = state.starTime");
    expect(src).not.toContain("material.uniforms.uTime.value = state.elapsed");
  });

  it("自转绝对时间驱动：地球 0.045、云层 0.062 rad/s，非帧增量累加", () => {
    expect(src).toContain("const EARTH_ROT_SPEED = 0.045");
    expect(src).toContain("const CLOUD_ROT_SPEED = 0.062");
    expect(src).toContain("spinGroup.rotation.y = (state.elapsed * EARTH_ROT_SPEED)");
    expect(src).toContain("cloudSpinGroup.rotation.y = (state.elapsed * CLOUD_ROT_SPEED)");
    expect(src).not.toContain("spinGroup.rotation.y +=");
    expect(src).not.toContain("cloudSpinGroup.rotation.y +=");
  });

  // polish-4 改写（2026-12-05）：polish-3 的固定镜头断言与用户 2026-12-05 07:27 的最新决定
  // 直接冲突——用户改主意要求恢复用户主动缩放（桌面滚轮、H5 捏合、H5 双击），故旧断言
  // “无滚轮监听、镜头恒为 fitDistance”作废，改写为新行为断言；断言本身保留，不删。
  it("用户主动缩放（polish-4）：有滚轮监听，镜头 = fitDistance × zoomFactor、恒看原点", () => {
    expect(src).toContain("wheel");
    expect(src).toContain('addEventListener("wheel", onWheel, { passive: false })');
    expect(src).toContain("state.viewDistance = fitDistance(maxPopulatedRadius) * state.zoomCurrent");
    expect(src).toContain("camera.position.copy(state.viewDir).multiplyScalar(state.viewDistance)");
    expect(src).toContain("camera.lookAt(0, 0, 0)");
    expect(src).not.toContain("state.viewDistance = fitDistance(maxPopulatedRadius);");
  });
});
