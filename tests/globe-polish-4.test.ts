/**
 * 地球仪 polish-4 定向测试：用户主动缩放（滚轮/捏合/双击）+ 四轴旋转（横向/纵向/滚转/自转）
 * + 惯性 + 静置恢复自转 + 星空独立时钟 + 重置接线。
 * polish-4c（2026-12-05，主会话定夺）：画布单指拖动一律转地球（touch-action none）、星链环线删除、星链显眼化。
 * 纯函数 + 源码断言；不依赖 WebGL / DOM；舞台交互本身由 4b 在 cf:preview 真实浏览器验证。
 * 背景：polish-3 按用户 2026-12-04 23:01 要求删了缩放；用户 2026-12-05 07:27 改主意令恢复
 * 用户主动缩放，选中平台自动推镜头仍不恢复。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  GLOBE_ATMOSPHERE_RADIUS,
  GLOBE_DOUBLE_TAP_MAX_DELAY_MS,
  GLOBE_DOUBLE_TAP_ZOOM_FACTOR,
  GLOBE_INERTIA_DECAY,
  GLOBE_INERTIA_STOP_SPEED,
  GLOBE_SPIN_RESUME_DELAY_MS,
  GLOBE_TAP_DELAY_MS,
  GLOBE_ZOOM_MAX_FACTOR,
  applyViewRoll,
  clampZoomFactor,
  dampZoomFactor,
  globeInertiaStep,
  globePinchZoomFactor,
  globeTwistDelta,
  globeViewRollAxis,
  globeZoomBounds,
  isDoubleTap,
} from "@/components/globe/GlobeStage";

const TAN_21 = Math.tan((21 * Math.PI) / 180);
const DEG = Math.PI / 180;

const stageSrc = readFileSync(
  path.join(process.cwd(), "components/globe/GlobeStage.tsx"),
  "utf8",
);
const sectionSrc = readFileSync(
  path.join(process.cwd(), "components/globe/GlobeSection.tsx"),
  "utf8",
);

describe("globeZoomBounds：最小距离保证大气罩完整在框，最大距离地球不小于舞台高约 15%", () => {
  it("大气罩半径为 5.75（地球 5 × 1.15）", () => {
    expect(GLOBE_ATMOSPHERE_RADIUS).toBeCloseTo(5.75, 10);
  });

  it("桌面 1440×600：最小距离由纵向决定，minFactor = 5.75/tan21° / fit", () => {
    const b = globeZoomBounds(40, 1440 / 600);
    expect(b.minFactor).toBeCloseTo(5.75 / TAN_21 / 40, 3);
    expect(b.maxFactor).toBe(1.6);
    // 最小距离处大气罩恰好贴框（半径占半高 100%）。
    expect(b.minFactor * 40 * TAN_21).toBeCloseTo(5.75, 3);
  });

  it("窄屏 390×600：最小距离由横向决定，比纵向口径更大", () => {
    const b = globeZoomBounds(46, 390 / 600);
    expect(b.minFactor).toBeCloseTo(5.75 / (TAN_21 * (390 / 600)) / 46, 3);
    expect(b.minFactor).toBeGreaterThan(5.75 / TAN_21 / 46);
  });

  it("最大档位 1.6 时地球仍不小于舞台高度约 15%", () => {
    // 地球直径占舞台高 = 2×5 / (2×d×tan21°) = 5/(d×tan21°)；d = fit×1.6。
    for (const fit of [30, 40, 46]) {
      expect(5 / (fit * GLOBE_ZOOM_MAX_FACTOR * TAN_21)).toBeGreaterThanOrEqual(0.15);
    }
  });

  it("退化宽高比下 minFactor 不超过 maxFactor（缩放区间不反向）", () => {
    const b = globeZoomBounds(40, 0.1);
    expect(b.minFactor).toBeLessThanOrEqual(b.maxFactor);
  });
});

describe("clampZoomFactor / dampZoomFactor：钳制与阻尼", () => {
  const bounds = globeZoomBounds(40, 1440 / 600);

  it("钳制：低于 min 取 min，高于 1.6 取 1.6，区间内不动，非有限值回 1", () => {
    expect(clampZoomFactor(0.1, bounds)).toBeCloseTo(bounds.minFactor, 10);
    expect(clampZoomFactor(2.5, bounds)).toBe(1.6);
    expect(clampZoomFactor(1, bounds)).toBe(1);
    expect(clampZoomFactor(Number.NaN, bounds)).toBe(1);
  });

  it("阻尼：向目标指数趋近，单调不超调；dt=0 不动；长时间趋近目标", () => {
    expect(dampZoomFactor(1, 0.65, 0.25)).toBeCloseTo(1 - 0.35 * (1 - Math.exp(-2)), 3);
    expect(dampZoomFactor(1, 0.65, 0)).toBe(1);
    let v = 1;
    for (let i = 0; i < 60; i++) {
      const next = dampZoomFactor(v, 0.65, 1 / 60);
      expect(next).toBeLessThan(v);
      expect(next).toBeGreaterThanOrEqual(0.65);
      v = next;
    }
    expect(dampZoomFactor(1, 0.65, 5)).toBeCloseTo(0.65, 6);
    expect(dampZoomFactor(0.65, 1, 0.25)).toBeGreaterThan(0.65);
  });
});

describe("globeInertiaStep：松手惯性指数衰减，总位移收敛于 v/decay", () => {
  it("单步：速度衰减、位移为精确积分；dt=0 不动", () => {
    const s = globeInertiaStep(2, 0.1);
    expect(s.velocity).toBeCloseTo(2 * Math.exp(-GLOBE_INERTIA_DECAY * 0.1), 10);
    expect(s.delta).toBeCloseTo((2 * (1 - Math.exp(-GLOBE_INERTIA_DECAY * 0.1))) / GLOBE_INERTIA_DECAY, 10);
    expect(globeInertiaStep(2, 0)).toEqual({ velocity: 2, delta: 0 });
  });

  it("多步累积位移收敛于 v/decay，速度最终低于停止阈值", () => {
    let v = 2;
    let total = 0;
    for (let i = 0; i < 600; i++) {
      const s = globeInertiaStep(v, 1 / 60);
      total += s.delta;
      v = s.velocity;
    }
    expect(total).toBeCloseTo(2 / GLOBE_INERTIA_DECAY, 2);
    expect(Math.abs(v)).toBeLessThan(GLOBE_INERTIA_STOP_SPEED);
    // 负速度对称衰减。
    const neg = globeInertiaStep(-2, 0.1);
    expect(neg.velocity).toBeCloseTo(-globeInertiaStep(2, 0.1).velocity, 10);
    expect(neg.delta).toBeCloseTo(-globeInertiaStep(2, 0.1).delta, 10);
  });
});

describe("isDoubleTap / globeTwistDelta / globePinchZoomFactor：双击、滚转角、捏合比值", () => {
  it("双击：300ms 内算双击，301ms 不算，同刻不算，无上次不算", () => {
    expect(isDoubleTap(1000, 700)).toBe(true);
    expect(isDoubleTap(1000, 699)).toBe(false);
    expect(isDoubleTap(1000, 1000)).toBe(false);
    expect(isDoubleTap(1000, null)).toBe(false);
    expect(GLOBE_DOUBLE_TAP_MAX_DELAY_MS).toBe(300);
    expect(GLOBE_TAP_DELAY_MS).toBe(250);
    expect(GLOBE_DOUBLE_TAP_ZOOM_FACTOR).toBe(0.65);
  });

  it("twist 角差：跨 ±π 跳变不反向，小角保留", () => {
    expect(globeTwistDelta(170 * DEG, -170 * DEG)).toBeCloseTo(20 * DEG, 10);
    expect(globeTwistDelta(-170 * DEG, 170 * DEG)).toBeCloseTo(-20 * DEG, 10);
    expect(globeTwistDelta(0.1, 0.3)).toBeCloseTo(0.2, 10);
    expect(globeTwistDelta(0, Math.PI)).toBeCloseTo(Math.PI, 10);
  });

  it("捏合：距离翻倍 → factor 减半；距离减半 → factor 翻倍；距离为 0 返回原值", () => {
    expect(globePinchZoomFactor(1, 100, 200)).toBe(0.5);
    expect(globePinchZoomFactor(0.8, 100, 50)).toBe(1.6);
    expect(globePinchZoomFactor(1, 100, 0)).toBe(1);
  });
});

describe("applyViewRoll：绕视线轴滚转（四元数，无万向节锁）", () => {
  it("滚转保持与视线轴的夹角与模长；转 2π 回原位；位置不动", () => {
    const axis = globeViewRollAxis();
    expect(axis.length()).toBeCloseTo(1, 10);
    const group = new THREE.Group();
    const child = new THREE.Object3D();
    child.position.set(1, 0, 0);
    group.add(child);
    const before = child.position.clone();
    const dotBefore = before.dot(axis);
    applyViewRoll(group, Math.PI / 2);
    group.updateMatrixWorld(true);
    const after = new THREE.Vector3();
    child.getWorldPosition(after);
    expect(after.dot(axis)).toBeCloseTo(dotBefore, 10);
    expect(after.length()).toBeCloseTo(before.length(), 10);
    expect(after.distanceTo(before)).toBeGreaterThan(0.1);
    expect(group.position.length()).toBe(0);
    // 再转 3π/2，共 2π，回原位。
    applyViewRoll(group, (3 * Math.PI) / 2);
    group.updateMatrixWorld(true);
    const back = new THREE.Vector3();
    child.getWorldPosition(back);
    expect(back.distanceTo(before)).toBeLessThan(1e-9);
  });

  it("绕单轴连续小角滚转不漂移（40 次 × 9° = 360° 回原位）", () => {
    const group = new THREE.Group();
    const child = new THREE.Object3D();
    child.position.set(0, 1, 0);
    group.add(child);
    for (let i = 0; i < 40; i++) applyViewRoll(group, 9 * DEG);
    group.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    child.getWorldPosition(p);
    expect(p.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-9);
  });

  it("手性（polish-4-twist，4d FAIL 回归）：顺时针手指 → 屏幕上顺时针", () => {
    // 舞台相机沿 globeViewRollAxis 看原点、up 为 +Y（与 GlobeStage 一致）。
    const axis = globeViewRollAxis();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2500);
    camera.position.copy(axis).multiplyScalar(45);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const group = new THREE.Group();
    const marker = new THREE.Object3D();
    marker.position.set(0, 1, 0);
    group.add(marker);
    // 屏幕角：NDC y 朝上，取反后角度随屏幕顺时针增大；标记绕视线轴转，
    // 其屏幕位置绕屏心转同角。
    const screenAngle = () => {
      group.updateMatrixWorld(true);
      const p = new THREE.Vector3();
      marker.getWorldPosition(p);
      p.project(camera);
      return Math.atan2(-p.y, p.x);
    };
    const before = screenAngle();
    // 顺时针手指 45°：屏幕坐标 y 向下，atan2 角增大，globeTwistDelta 返回 +45°；
    // 修复后调用方取反，applyViewRoll 收到 -45°。
    const fingerDelta = globeTwistDelta(0, 45 * DEG);
    expect(fingerDelta).toBeCloseTo(45 * DEG, 10);
    applyViewRoll(group, -fingerDelta);
    const after = screenAngle();
    let d = after - before;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    expect(d).toBeCloseTo(45 * DEG, 10);
  });
});

describe("源码断言：三路缩放 + 滚转 + 惯性 + 静置恢复 + 点选延迟", () => {
  it("滚轮：canvas 上 { passive: false } + preventDefault，指数映射到目标值", () => {
    expect(stageSrc).toContain('addEventListener("wheel", onWheel, { passive: false })');
    expect(stageSrc).toContain("e.preventDefault()");
    expect(stageSrc).toContain("Math.exp(delta * 0.0012)");
    expect(stageSrc).toContain("state.zoomTarget * Math.exp");
  });

  it("捏合/滚转：双指距离比值驱动缩放，twist 绕视线轴；pointercancel 已处理", () => {
    expect(stageSrc).toContain("globePinchZoomFactor(pinchStart.zoomTarget, pinchStart.dist, dist)");
    expect(stageSrc).toContain("applyViewRoll(rollGroup, -twist)"); // 手性取反（polish-4-twist）
    expect(stageSrc).toContain("rotateOnWorldAxis");
    expect(stageSrc).toContain('addEventListener("pointercancel", onPointerCancel)');
  });

  it("touch-action 改为 none（主会话 2026-12-05 定夺：画布单指拖动一律转地球，页面改从地球仪区域之外滚动；旧 1.2 规则已删）", () => {
    expect(stageSrc).toContain('style.touchAction = "none"');
    expect(stageSrc).not.toContain('style.touchAction = "pan-y"');
    expect(stageSrc).not.toContain("Math.abs(dy) * 1.2");
  });

  it("双击：切换默认 ↔ 拉近一档；点选延迟 250ms 区分双击", () => {
    expect(stageSrc).toContain("GLOBE_DOUBLE_TAP_ZOOM_FACTOR : 1");
    expect(stageSrc).toContain("isDoubleTap(now, lastTapAt)");
    expect(stageSrc).toContain("GLOBE_TAP_DELAY_MS");
    expect(stageSrc).toContain("setTimeout(() => {");
  });

  it("选中永不触发缩放：zoomTarget 只在滚轮/捏合/双击/钳制四处赋值", () => {
    expect(stageSrc.match(/state\.zoomTarget = /g)?.length).toBe(4);
    expect(stageSrc).toContain("选中平台永不改 zoomTarget");
  });

  it("惯性：松手按余速滑行指数衰减，低于阈值停；纵向旋转钳制 ±0.55 不变", () => {
    expect(stageSrc).toContain("globeInertiaStep(velY, dt)");
    expect(stageSrc).toContain("globeInertiaStep(velX, dt)");
    expect(stageSrc).toContain("GLOBE_INERTIA_STOP_SPEED");
    expect(stageSrc).toContain("clamp(worldGroup.rotation.x + stepX.delta, -0.55, 0.55)");
  });

  it("静置恢复：拖动/惯性冻结 elapsed，静置约 3 秒恢复；星空用独立时钟", () => {
    expect(GLOBE_SPIN_RESUME_DELAY_MS).toBe(3000);
    expect(stageSrc).toContain("if (!interacting) state.elapsed += dt");
    expect(stageSrc).toContain("state.starTime += dt");
    expect(stageSrc).toContain("material.uniforms.uTime.value = state.starTime");
    expect(stageSrc).toContain("const EARTH_ROT_SPEED = 0.045");
    expect(stageSrc).toContain("const CLOUD_ROT_SPEED = 0.062");
  });
});

describe("重置接线（D-4-09）：GlobeSection 重置按钮经 stageKey 重挂舞台", () => {
  it("resetAll 递增 stageKey，GlobeStage 以 stageKey 为 key——重挂即复位缩放/旋转/滚转/自转计时", () => {
    expect(sectionSrc).toContain("key={stageKey}");
    const resetAll = sectionSrc.slice(sectionSrc.indexOf("const resetAll"));
    expect(resetAll.slice(0, resetAll.indexOf("}, []);"))).toContain("setStageKey((k) => k + 1)");
  });
});

describe("polish-4c：星链环线删除 + 显眼化（主会话 2026-12-05 定夺）", () => {
  it("星链轨道环线已删（两面同删）：GlobeSection 不再构造 orbitLine", () => {
    expect(sectionSrc).not.toContain("orbitLine");
    expect(sectionSrc).not.toContain("CatmullRomCurve3(orbitPoints");
  });

  it("激光连线保留且改管状不透明：TubeGeometry 沿七边形闭合路径，禁 raycast", () => {
    expect(sectionSrc).toContain("TubeGeometry");
    expect(sectionSrc).toContain("LineCurve3");
    expect(sectionSrc).toContain("laser.raycast = () => {}");
    expect(sectionSrc).toContain("transparent: false");
  });

  it("节点显眼化：球心直径 0.6、晕 0.45/opacity 0.35、Logo 1.6×0.8", () => {
    expect(sectionSrc).toContain("new THREE.SphereGeometry(0.3, 20, 16)");
    expect(sectionSrc).toContain("new THREE.SphereGeometry(0.45, 16, 12)");
    expect(sectionSrc).toContain("opacity: 0.35");
    expect(sectionSrc).toContain("containSize(img?.width ?? 480, img?.height ?? 160, 1.6, 0.8)");
    expect(sectionSrc).toContain("multiplyScalar(0.75)");
  });

  it("Track 2 加密赌场层环线不动：GlobeStage 仍按 layers 建轨道环", () => {
    expect(stageSrc).toContain("orbitRing");
  });

  it("双击恒缩放（4c 追加修复）：双击分支不再按命中分流；fireSelect 仅剩单击延迟路径一处", () => {
    expect(stageSrc).toContain("双击恒缩放");
    expect(stageSrc).toContain("GLOBE_DOUBLE_TAP_ZOOM_FACTOR : 1");
    expect(stageSrc.match(/fireSelect\(e\)/g)?.length).toBe(1);
  });
});

describe("4c 追加：悬停标签收敛 + 首帧骨架 + 惯性/双击核查（2026-12-05 桌面复验补充）", () => {
  it("悬停标签收窄 + 淡入：11px 窄 pill，150ms 淡入，旧 12px 大 pill 已删", () => {
    expect(sectionSrc).toContain(
      "px-2 py-0.5 text-[11px] text-white/75 transition-opacity duration-150",
    );
    expect(sectionSrc).toContain('tipShown ? "opacity-100" : "opacity-0"');
    expect(sectionSrc).not.toContain("px-2.5 py-1 text-xs text-white/85");
  });

  it("首帧就绪：日间贴图上屏的首帧触发 onReady，贴图全失败时日间尝试结束也触发", () => {
    expect(stageSrc).toContain("onReady?: () => void");
    expect(stageSrc).toContain("dayAttempted = true");
    expect(stageSrc).toContain("earthUniforms.hasDay.value === 1 || dayAttempted");
    expect(stageSrc).toContain("live.onReady?.()");
    expect(stageSrc).toContain("readyFired = true");
  });

  it("首帧骨架：GlobeSection 在 stageReady 前用骨架盖住舞台，重置舞台时重新遮盖", () => {
    expect(sectionSrc).toContain("onReady={() => setStageReady(true)}");
    expect(sectionSrc).toContain("!stageReady && filteredLayers.length > 0");
    expect(sectionSrc).toContain("absolute inset-0 animate-pulse");
    expect(sectionSrc).toContain("setStageReady(false)");
  });

  it("惯性不受 paused 门控：live.paused 全文件仅两处（自转时钟/轨道公转），惯性块在门控之前", () => {
    expect(stageSrc.match(/live\.paused/g)?.length).toBe(2);
    expect(stageSrc.indexOf("if (inertiaActive")).toBeLessThan(
      stageSrc.indexOf("live.paused"),
    );
  });
});
