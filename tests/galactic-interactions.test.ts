/**
 * GALACTIC ATLAS 任务 C — 流星/粒子/交互纯逻辑断言。
 *
 * 只测纯逻辑模块 lib/galactic-interactions.ts（不挂 WebGL、不碰 DOM，
 * vitest node 环境可直接跑）：手动冷却、环境间隔抖动、种类抽取、
 * 发射判定、飞行数学、首页判定、轻触判定、流星起止点、星环扩散、
 * 聚拢点位、事件总线、缓动函数。
 * 组件本身（MeteorEngine / InteractionController）由 cf:preview
 * 实拍验证（桌面 1440 + 手机 390，见检查点 task-c.md §4）。
 */
import { describe, expect, it } from "vitest";
import { seededRandom } from "@/lib/galactic";
import {
  GALACTIC_AMBIENT_JITTER_MAX,
  GALACTIC_AMBIENT_JITTER_MIN,
  GALACTIC_BURST_DURATION_MS,
  GALACTIC_DRAG_THRESHOLD_PX,
  GALACTIC_GALACTIC_CHANCE,
  GALACTIC_GATHER_PARTICLES,
  GALACTIC_MANUAL_COOLDOWN_MS,
  GALACTIC_MAX_CONCURRENT_METEORS,
  GALACTIC_RING_DURATION_MS,
  GALACTIC_WELCOME_DELAY_MS,
  clearGalacticEffectHandlers,
  clamp01,
  dispatchGalacticEffect,
  easeOutQuint,
  gatherPointPositions,
  isHomePath,
  isManualCooling,
  isTapDisplacement,
  manualCooldownLeftMs,
  meteorEndpoints,
  meteorOpacityAt,
  meteorPositionAt,
  meteorRotationAt,
  nextAmbientIntervalMs,
  onGalacticEffect,
  pickAmbientKind,
  ringOpacityAt,
  ringRadiusAt,
  shouldLaunchMeteor,
  smoothstep01,
  type GalacticEffectEvent,
} from "@/lib/galactic-interactions";

describe("手动冷却 10 秒（与地球仪同值）", () => {
  it("从未手动触发过：不冷却、剩余 0", () => {
    expect(isManualCooling(100_000, null)).toBe(false);
    expect(manualCooldownLeftMs(100_000, null)).toBe(0);
  });
  it("触发后 10 秒内在冷却", () => {
    expect(isManualCooling(5_000, 0)).toBe(true);
    expect(isManualCooling(9_999, 0)).toBe(true);
    expect(manualCooldownLeftMs(4_000, 0)).toBe(6_000);
  });
  it("触发满 10 秒后冷却解除", () => {
    expect(isManualCooling(10_000, 0)).toBe(false);
    expect(isManualCooling(60_000, 50_000)).toBe(false);
    expect(manualCooldownLeftMs(10_000, 0)).toBe(0);
  });
  it("常量：冷却 10 秒、欢迎延迟 1.2 秒、并发上限 1 颗", () => {
    expect(GALACTIC_MANUAL_COOLDOWN_MS).toBe(10_000);
    expect(GALACTIC_WELCOME_DELAY_MS).toBe(1_200);
    expect(GALACTIC_MAX_CONCURRENT_METEORS).toBe(1);
    expect(GALACTIC_RING_DURATION_MS).toBe(1_100);
    expect(GALACTIC_BURST_DURATION_MS).toBe(900);
  });
});

describe("环境流星受控随机", () => {
  it("下次间隔落在基础 × [0.7, 1.3] 内", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seededRandom(seed);
      const v = nextAmbientIntervalMs(60_000, rand);
      expect(v).toBeGreaterThanOrEqual(60_000 * GALACTIC_AMBIENT_JITTER_MIN);
      expect(v).toBeLessThanOrEqual(60_000 * GALACTIC_AMBIENT_JITTER_MAX);
    }
  });
  it("同一 seed 间隔完全相同（刷新不跳变）", () => {
    const a = nextAmbientIntervalMs(60_000, seededRandom(42));
    const b = nextAmbientIntervalMs(60_000, seededRandom(42));
    expect(a).toBe(b);
  });
  it("银河类占比 30%：100 次抽取落在 15–45 次之间", () => {
    const rand = seededRandom(7);
    let galactic = 0;
    for (let i = 0; i < 100; i++) {
      if (pickAmbientKind(rand) === "galactic") galactic += 1;
    }
    expect(galactic).toBeGreaterThanOrEqual(15);
    expect(galactic).toBeLessThanOrEqual(45);
    expect(GALACTIC_GALACTIC_CHANCE).toBe(0.3);
  });
});

describe("发射判定（冻结/在飞/未到间隔均不发射）", () => {
  const base = {
    elapsedMs: 70_000,
    cadenceMs: 60_000,
    active: false,
    paused: false,
    hidden: false,
    inView: true,
  };
  it("条件齐全时发射", () => {
    expect(shouldLaunchMeteor(base)).toBe(true);
  });
  it("已有在飞不叠加（并发上限 1）", () => {
    expect(shouldLaunchMeteor({ ...base, active: true })).toBe(false);
  });
  it("切后台/离视口/暂停均不发射", () => {
    expect(shouldLaunchMeteor({ ...base, hidden: true })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, inView: false })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, paused: true })).toBe(false);
  });
  it("未到间隔不发射", () => {
    expect(shouldLaunchMeteor({ ...base, elapsedMs: 59_999 })).toBe(false);
  });
});

describe("飞行数学（太阳系同款）", () => {
  it("位置：t=0 起点、t=1 终点、t=0.5 中点", () => {
    const from = { x: 0, y: 10 };
    const to = { x: 20, y: -10 };
    expect(meteorPositionAt(from, to, 0)).toEqual({ x: 0, y: 10 });
    expect(meteorPositionAt(from, to, 1)).toEqual({ x: 20, y: -10 });
    expect(meteorPositionAt(from, to, 0.5)).toEqual({ x: 10, y: 0 });
  });
  it("不透明度：两端 0、中点峰值 0.65", () => {
    expect(meteorOpacityAt(0)).toBe(0);
    expect(meteorOpacityAt(1)).toBeCloseTo(0, 10);
    expect(meteorOpacityAt(0.5)).toBeCloseTo(0.65, 10);
  });
  it("方向角：水平飞 0、向下飞 -π/2", () => {
    expect(meteorRotationAt({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0, 10);
    expect(meteorRotationAt({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(-Math.PI / 2, 10);
  });
});

describe("首页判定（M9：Logo 星环只在首页）", () => {
  it("/", () => {
    expect(isHomePath("/")).toBe(true);
  });
  it("单段 locale 根路径是首页", () => {
    expect(isHomePath("/en")).toBe(true);
    expect(isHomePath("/zh-CN")).toBe(true);
    expect(isHomePath("/ko")).toBe(true);
  });
  it("带查询串/锚点仍是首页", () => {
    expect(isHomePath("/en?galaxy=high")).toBe(true);
    expect(isHomePath("/en#top")).toBe(true);
  });
  it("子路径不是首页", () => {
    expect(isHomePath("/en/explorer")).toBe(false);
    expect(isHomePath("/en/galaxy-preview")).toBe(false);
    expect(isHomePath("/en/articles/foo")).toBe(false);
  });
});

describe("轻触判定（位移 >6px 判拖拽，太阳系同款）", () => {
  it("静止与小位移是轻触", () => {
    expect(isTapDisplacement(0, 0)).toBe(true);
    expect(isTapDisplacement(3, 3)).toBe(true);
    expect(isTapDisplacement(6, 0)).toBe(true);
  });
  it("位移和 >6px 是拖拽", () => {
    expect(isTapDisplacement(4, 3)).toBe(false);
    expect(isTapDisplacement(0, 7)).toBe(false);
    expect(isTapDisplacement(10, 10)).toBe(false);
  });
  it("阈值常量 6px", () => {
    expect(GALACTIC_DRAG_THRESHOLD_PX).toBe(6);
  });
});

describe("流星起止点（对角斜飞，自上而下）", () => {
  it("环境类：起点在顶部边缘带、终点在底部", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const e = meteorEndpoints("ambient", seededRandom(seed));
      expect(e.from.ny).toBeLessThan(0.2);
      expect(e.to.ny).toBeGreaterThan(0.7);
      expect(e.to.nx).not.toBe(e.from.nx);
    }
  });
  it("同一 seed 起止点完全相同", () => {
    const a = meteorEndpoints("galactic", seededRandom(99));
    const b = meteorEndpoints("galactic", seededRandom(99));
    expect(a).toEqual(b);
  });
  it("交互类：起点在触发点附近（钳到顶部边缘带）", () => {
    const e = meteorEndpoints("interaction", seededRandom(5), { nx: 0.2, ny: -0.5 });
    expect(e.from.nx).toBeCloseTo(0.2, 10);
    expect(e.from.ny).toBeGreaterThanOrEqual(-0.02);
    expect(e.from.ny).toBeLessThanOrEqual(0.1);
    expect(e.to.ny).toBeGreaterThan(0.7);
  });
});

describe("星环扩散", () => {
  it("不透明度线性淡出：t=0 为 0.55、t=1 为 0", () => {
    expect(ringOpacityAt(0)).toBeCloseTo(0.55, 10);
    expect(ringOpacityAt(1)).toBe(0);
    expect(ringOpacityAt(0.5)).toBeCloseTo(0.275, 10);
  });
  it("半径 easeOut 起步快：t=0.5 已过半程、t=1 到达最大", () => {
    expect(ringRadiusAt(0, 26)).toBeCloseTo(0.05, 10);
    expect(ringRadiusAt(0.5, 26)).toBeGreaterThan(13);
    expect(ringRadiusAt(1, 26)).toBeCloseTo(26, 10);
  });
});

describe("聚拢点位（种子定死，刷新不跳变）", () => {
  it(`数量 = ${GALACTIC_GATHER_PARTICLES}`, () => {
    expect(gatherPointPositions(GALACTIC_GATHER_PARTICLES, 1)).toHaveLength(
      GALACTIC_GATHER_PARTICLES,
    );
  });
  it("同一 seed 点位完全相同", () => {
    expect(gatherPointPositions(48, 123)).toEqual(gatherPointPositions(48, 123));
  });
  it("归宿散布全容器、偏移落在单位圆盘内", () => {
    for (const p of gatherPointPositions(48, 7)) {
      expect(p.home.nx).toBeGreaterThanOrEqual(0.03);
      expect(p.home.nx).toBeLessThanOrEqual(0.97);
      expect(p.home.ny).toBeGreaterThanOrEqual(0.05);
      expect(p.home.ny).toBeLessThanOrEqual(0.95);
      expect(Math.hypot(p.offset.dx, p.offset.dy)).toBeLessThanOrEqual(1);
    }
  });
});

describe("事件总线（内存内 emitter）", () => {
  it("订阅后收到派发的事件", () => {
    clearGalacticEffectHandlers();
    const seen: GalacticEffectEvent[] = [];
    onGalacticEffect((e) => seen.push(e));
    dispatchGalacticEffect({ kind: "ring", nx: 0.5, ny: 0.1, source: "logo" });
    expect(seen).toHaveLength(1);
    expect(seen[0].kind).toBe("ring");
    expect(seen[0].source).toBe("logo");
    clearGalacticEffectHandlers();
  });
  it("退订后不再收到", () => {
    clearGalacticEffectHandlers();
    let count = 0;
    const off = onGalacticEffect(() => {
      count += 1;
    });
    dispatchGalacticEffect({ kind: "gather", nx: 0.5, ny: 0.3, source: "search-focus" });
    off();
    dispatchGalacticEffect({ kind: "gather", nx: 0.5, ny: 0.3, source: "search-focus" });
    expect(count).toBe(1);
    clearGalacticEffectHandlers();
  });
  it("多订阅者各收一份", () => {
    clearGalacticEffectHandlers();
    let a = 0;
    let b = 0;
    onGalacticEffect(() => {
      a += 1;
    });
    onGalacticEffect(() => {
      b += 1;
    });
    dispatchGalacticEffect({ kind: "burst", nx: 0.5, ny: 0.3, source: "search-submit" });
    expect(a).toBe(1);
    expect(b).toBe(1);
    clearGalacticEffectHandlers();
  });
});

describe("缓动函数", () => {
  it("clamp01 钳到 [0,1]", () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(0.4)).toBe(0.4);
  });
  it("easeOutQuint / smoothstep01 端点 0/1 且单调", () => {
    expect(easeOutQuint(0)).toBe(0);
    expect(easeOutQuint(1)).toBe(1);
    expect(easeOutQuint(0.5)).toBeGreaterThan(0.5);
    expect(smoothstep01(0)).toBe(0);
    expect(smoothstep01(1)).toBe(1);
    expect(smoothstep01(0.5)).toBeCloseTo(0.5, 10);
  });
});
