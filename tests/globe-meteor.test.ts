/**
 * 地球仪 polish-2a 定向测试：流星路径在新取景下可见（修 F-6b-1）。
 * 纯函数投影断言（投影模型与 lane 6/6b 探针的 project 同款：视线方向
 * (0.32, 0.42, 0.84)、视场角 42 度、目标原点）；不依赖 WebGL / DOM；
 * 组件行为由 cf:preview 探针实测验证（手动发射差分 + 二段点击）。
 *
 * 根因：polish-1 把相机距离从 56.46 拉近到桌面约 27.69，而流星起止点
 * METEOR_START/END 是按旧距离框定的固定世界坐标，整条路径投影到画布之外
 * （新取景下投影 y 977-1339，画布底边 816）。修法：起止点按当前
 * fitDistance 缩放（相似变换，桌面 NDC 与旧取景逐点相等），窄屏再加
 * NDC 0.85 钳制（390px 终点否则贴到 NDC x -0.99）。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  METEOR_END,
  METEOR_FLIGHT_MS,
  METEOR_NDC_LIMIT,
  METEOR_REFERENCE_DISTANCE,
  METEOR_SPEED_FACTOR_MAX,
  METEOR_SPEED_FACTOR_MIN,
  METEOR_START,
  easeMeteorProgress,
  meteorPathForDistance,
  meteorPositionAt,
  meteorSpeedFactor,
  projectMeteorNdc,
} from "@/components/globe/meteor";
import { globeFitDistance } from "@/components/globe/GlobeStage";

/** 桌面 1440（canvas 1230x598）与手机 390（canvas 356x338）的取景距离。 */
const DESKTOP = { w: 1230, h: 598, d: globeFitDistance(16.6, 1230 / 598) };
const MOBILE = { w: 356, h: 338, d: globeFitDistance(16.6, 356 / 338) };

/** 路径上采样点的最大 |NDC|（起止 + 每 5% 一个采样点）。 */
function maxAbsNdc(
  viewDistance: number,
  aspect: number,
  start = METEOR_START,
  end = METEOR_END,
): { x: number; y: number } {
  let mx = 0;
  let my = 0;
  for (let i = 0; i <= 20; i++) {
    const p = meteorPositionAt(i / 20, start, end);
    const ndc = projectMeteorNdc(p, viewDistance, aspect);
    expect(ndc.zc).toBeGreaterThan(0);
    mx = Math.max(mx, Math.abs(ndc.x));
    my = Math.max(my, Math.abs(ndc.y));
  }
  return { x: mx, y: my };
}

describe("meteorPathForDistance：起止点按 fitDistance 缩放", () => {
  it("桌面 fitDistance 约 27.69，缩放系数约 0.49（27.69 / 56.46）", () => {
    expect(DESKTOP.d).toBeCloseTo(27.69, 1);
    const path = meteorPathForDistance(DESKTOP.d, DESKTOP.w / DESKTOP.h);
    expect(path.scale).toBeCloseTo(DESKTOP.d / METEOR_REFERENCE_DISTANCE, 3);
    expect(path.start.x).toBeCloseTo(METEOR_START.x * path.scale, 9);
    expect(path.end.x).toBeCloseTo(METEOR_END.x * path.scale, 9);
  });

  it("手机 fitDistance 约 46.0，缩放系数约 0.81", () => {
    expect(MOBILE.d).toBeCloseTo(46.0, 1);
    const path = meteorPathForDistance(MOBILE.d, MOBILE.w / MOBILE.h);
    expect(path.scale).toBeGreaterThan(0.6);
    expect(path.scale).toBeLessThanOrEqual(MOBILE.d / METEOR_REFERENCE_DISTANCE);
  });

  it("旧取景距离 56.46 时缩放系数为 1，路径与旧固定起止点一致", () => {
    const path = meteorPathForDistance(56.46, DESKTOP.w / DESKTOP.h);
    expect(path.scale).toBeCloseTo(1, 9);
    expect(path.start).toEqual(METEOR_START);
    expect(path.end).toEqual(METEOR_END);
  });
});

describe("投影可见性：新取景下整条路径在视口内", () => {
  it("桌面：缩放后路径 NDC 与旧取景下旧路径逐点相等（相似变换）", () => {
    const path = meteorPathForDistance(DESKTOP.d, DESKTOP.w / DESKTOP.h);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const oldNdc = projectMeteorNdc(
        meteorPositionAt(t),
        METEOR_REFERENCE_DISTANCE,
        DESKTOP.w / DESKTOP.h,
      );
      const newNdc = projectMeteorNdc(
        meteorPositionAt(t, path.start, path.end),
        DESKTOP.d,
        DESKTOP.w / DESKTOP.h,
      );
      expect(newNdc.x).toBeCloseTo(oldNdc.x, 3);
      expect(newNdc.y).toBeCloseTo(oldNdc.y, 3);
    }
  });

  it("桌面：整条路径 |NDC| 不超过 0.85，相机前方", () => {
    const path = meteorPathForDistance(DESKTOP.d, DESKTOP.w / DESKTOP.h);
    const m = maxAbsNdc(DESKTOP.d, DESKTOP.w / DESKTOP.h, path.start, path.end);
    expect(m.x).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
    expect(m.y).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
  });

  it("手机 390px：整条路径 |NDC| 不超过 0.85（无钳制时终点 NDC x 约 -0.99）", () => {
    // 对照：只按 fitDistance 缩放（不钳制）时终点贴边。
    const rawScale = MOBILE.d / METEOR_REFERENCE_DISTANCE;
    const rawEnd = projectMeteorNdc(
      { x: METEOR_END.x * rawScale, y: METEOR_END.y * rawScale, z: METEOR_END.z * rawScale },
      MOBILE.d,
      MOBILE.w / MOBILE.h,
    );
    expect(rawEnd.x).toBeLessThan(-0.95);
    const path = meteorPathForDistance(MOBILE.d, MOBILE.w / MOBILE.h);
    const m = maxAbsNdc(MOBILE.d, MOBILE.w / MOBILE.h, path.start, path.end);
    expect(m.x).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
    expect(m.y).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
  });

  it("未缩放的旧起止点在新取景下全程出框（回归复现：F-6b-1）", () => {
    const m = maxAbsNdc(DESKTOP.d, DESKTOP.w / DESKTOP.h);
    expect(m.y).toBeGreaterThan(1);
  });

  it("极窄屏（宽高比 0.5）下钳制仍保证整条路径在框内", () => {
    const d = globeFitDistance(16.6, 0.5);
    const path = meteorPathForDistance(d, 0.5);
    const m = maxAbsNdc(d, 0.5, path.start, path.end);
    expect(m.x).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
    expect(m.y).toBeLessThanOrEqual(METEOR_NDC_LIMIT);
  });
});

describe("meteorPositionAt：起止点参数与默认行为", () => {
  it("不传起止点时沿用旧固定起止点（旧测试兼容）", () => {
    expect(meteorPositionAt(0)).toEqual(METEOR_START);
    const end = meteorPositionAt(1);
    expect(end.x).toBeCloseTo(METEOR_END.x, 9);
    expect(end.y).toBeCloseTo(METEOR_END.y, 9);
    expect(end.z).toBeCloseTo(METEOR_END.z, 9);
  });

  // polish-3 改写原因：meteorPositionAt 仍按给定进度线性插值，但运行时传入的
  // 是 easeMeteorProgress 缓动后的进度（GlobeSection tick），飞行不再匀速。
  it("传缩放起止点时在缩放路径上按给定进度插值；缓动进度下 1/4 处贴近起点", () => {
    const path = meteorPathForDistance(DESKTOP.d, DESKTOP.w / DESKTOP.h);
    const mid = meteorPositionAt(0.5, path.start, path.end);
    expect(mid.x).toBeCloseTo((path.start.x + path.end.x) / 2, 9);
    expect(mid.y).toBeCloseTo((path.start.y + path.end.y) / 2, 9);
    expect(mid.z).toBeCloseTo((path.start.z + path.end.z) / 2, 9);
    // 缓动 0.25 → 0.0625：同一时刻位置远比线性 1/4 点更靠近起点。
    const eased = meteorPositionAt(easeMeteorProgress(0.25), path.start, path.end);
    expect(eased.x).toBeCloseTo(path.start.x + (path.end.x - path.start.x) * 0.0625, 9);
    expect(eased.x).toBeGreaterThan(meteorPositionAt(0.25, path.start, path.end).x);
  });
});

describe("meteorSpeedFactor：每颗独立速度因子（polish-3 新增）", () => {
  it("边界：random 0 → 0.8，1 → 1.25", () => {
    expect(meteorSpeedFactor(() => 0)).toBe(0.8);
    expect(meteorSpeedFactor(() => 1)).toBe(1.25);
  });

  it("中点：random 0.5 → 1.025", () => {
    expect(meteorSpeedFactor(() => 0.5)).toBeCloseTo(1.025, 9);
  });

  it("返回值恒在 [0.8, 1.25] 内（含越界 random 的钳制）", () => {
    for (const r of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      const f = meteorSpeedFactor(() => r);
      expect(f).toBeGreaterThanOrEqual(0.8);
      expect(f).toBeLessThanOrEqual(1.25);
    }
    expect(meteorSpeedFactor(() => -0.5)).toBe(0.8);
    expect(meteorSpeedFactor(() => 2)).toBe(1.25);
  });

  it("因子范围常量 0.8 / 1.25；基准飞行 5200ms，随因子缩放为 4160–6500ms", () => {
    expect(METEOR_SPEED_FACTOR_MIN).toBe(0.8);
    expect(METEOR_SPEED_FACTOR_MAX).toBe(1.25);
    expect(METEOR_FLIGHT_MS).toBe(5_200);
    // 飞行时长 = METEOR_FLIGHT_MS / speedFactor（GlobeSection tick 口径）。
    expect(METEOR_FLIGHT_MS / METEOR_SPEED_FACTOR_MIN).toBe(6_500);
    expect(METEOR_FLIGHT_MS / METEOR_SPEED_FACTOR_MAX).toBe(4_160);
    expect(METEOR_FLIGHT_MS / meteorSpeedFactor(() => 0.5)).toBeCloseTo(5_073.17, 2);
  });
});

describe("easeMeteorProgress：easeInOutCubic 缓动（polish-3 新增）", () => {
  it("端点：0 → 0，1 → 1", () => {
    expect(easeMeteorProgress(0)).toBe(0);
    expect(easeMeteorProgress(1)).toBe(1);
  });

  it("中点：0.5 → 0.5（对称点）", () => {
    expect(easeMeteorProgress(0.5)).toBe(0.5);
  });

  it("先慢后快再慢：0.25 → 0.0625，0.75 → 0.9375", () => {
    expect(easeMeteorProgress(0.25)).toBeCloseTo(0.0625, 9);
    expect(easeMeteorProgress(0.75)).toBeCloseTo(0.9375, 9);
    expect(easeMeteorProgress(0.25)).toBeLessThan(0.25);
    expect(easeMeteorProgress(0.75)).toBeGreaterThan(0.75);
  });

  it("单调递增（采样 0–1 每 0.05 一步）", () => {
    let prev = -Infinity;
    for (let i = 0; i <= 20; i++) {
      const v = easeMeteorProgress(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
  });

  it("越界钳制：<0 → 0，>1 → 1", () => {
    expect(easeMeteorProgress(-0.5)).toBe(0);
    expect(easeMeteorProgress(2)).toBe(1);
  });
});

describe("源码断言：polish-3 流星运行时接线（GlobeSection）", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/globe/GlobeSection.tsx"),
    "utf8",
  );

  it("每颗取独立速度因子 + 位置按缓动进度取", () => {
    expect(src).toContain("speedFactor: meteorSpeedFactor()");
    expect(src).toContain("const eased = easeMeteorProgress(m.progress)");
    expect(src).toContain("m.progress += ((dt * 1000) / METEOR_FLIGHT_MS) * m.speedFactor");
  });

  it("流星头为 0.16 核心 + 内/外两层辉光", () => {
    expect(src).toContain("new THREE.SphereGeometry(0.16, 24, 18)");
    expect(src).toContain("new THREE.SphereGeometry(0.34, 20, 16)");
    expect(src).toContain("new THREE.SphereGeometry(0.58, 18, 14)");
  });

  it("抛物弧线 + z 漂移（非机械直线滑行）", () => {
    expect(src).toContain("p.y += Math.sin(eased * Math.PI) * 0.85");
    expect(src).toContain("p.z += Math.sin(eased * Math.PI * 2) * 0.22");
  });

  it("48 粒火花粒子拖尾（环形复用、逐帧撒点）", () => {
    expect(src).toContain("const SPARK_COUNT = 48");
    expect(src).toContain("updateMeteorSparks(m, m.group.position, dt)");
  });

  it("星链 7×2 双面：每面 7 节点切片、两面各一条独立激光连线", () => {
    expect(src).toContain("].slice(0, STARLINK_GROUP_COUNT)");
    expect(src).toContain(
      "planeMembers = members.slice(planeIndex * STARLINK_GROUP_SIZE, planeIndex * STARLINK_GROUP_SIZE + STARLINK_GROUP_SIZE)",
    );
    expect(src).toContain("每条轨道面内一条独立激光线");
    expect(src).toContain("绝不恢复旧的单条 14 节点连线");
  });
});
