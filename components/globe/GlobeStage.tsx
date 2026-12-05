
/**
 * 地球仪哑 3D 舞台 — Three.js 地球 + 轨道卫星（客户端）。
 *
 * 哑组件：配置与数据全部由 props 进（layers、members、贴图 URL、TopoJSON 路径），
 * 选中只通过 onSelect 回调出；内部不持有抽屉 / 面板 state。
 * 交互与暂停照搬太阳系 SolarSystemStage：pointerdown/move/up、拖拽与点选判别、
 * 触屏纵向滑动交给页面滚动、hover 改 cursor、相机阻尼、visibilitychange +
 * IntersectionObserver + prefers-reduced-motion 静态帧，所有监听器 cleanup。
 * polish-4（用户 2026-12-05 07:27 令恢复用户主动缩放）：桌面滚轮 / H5 捏合 / H5 双击
 * 三路缩放（viewDistance = fitDistance × zoomFactor，阻尼趋近，钳制见 globeZoomBounds），
 * 双指 twist 绕视线轴滚转（rollGroup 四元数），松手惯性滑行，拖动/惯性期间冻结自转、
 * 静置约 3 秒恢复，星空闪烁用独立时钟；选中平台永不触发缩放。
 *
 * 地球：ShaderMaterial 日夜贴图 + 海面高光 + 晨昏线 + 连续自转 + 瑞利散射风格大气辉光
 * （菲涅尔近似，非完整瑞利散射积分）；23.4 度真实倾角；云层为真实云图独立球壳，
 * 差速自转（地球 0.045 rad/s、云层 0.062 rad/s 的差速关系保留）；
 * 法线贴图接 normalMap。贴图加载顺序日间首屏、其余懒加载；单张失败时单张降级
 * （夜间缺失则夜面纯暗，不得全站报错）。
 *
 * 法线贴图许可：uploads/globe/earth-normal-4k.png 为 CC BY 4.0（Solar System Scope），
 * WebP 版同许可；页面须加署名行 "Textures: Solar System Scope (solarsystemscope.com), CC BY 4.0."
 * ——署名由接线 lane 在页面加，见检查点 lane-3-3d.md。
 * 贴图加载（K5-B）：WebP 主用 + JPG/PNG 回退；日间 512 预览先绘占位，全尺寸到位后替换；
 * 其余四张首绘后 requestIdleCallback 分批逐张懒加载（云层单张最大，最后拉），不用 Promise.all 齐发。
 *
 * 3D 内不烤任何文字（R5）：Logo 精灵只含标志本体 + 细品牌色环；品牌名与提示
 * 全走 DOM 浮层（由交互 lane 做）。
 *
 * raycast 顺序：流星 > 星链 > 卫星 > 地球。流星与星链实体由交互 lane 接入本舞台
 * 的 extras 组与回调（onSelectMeteor / onSelectStarlink），本舞台只预留挂载点与
 * 回调，不自己实现流星 / 星链。
 */
"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { loadLogoTexture } from "@/components/home/solar-system/textures";
import {
  borderLinePositions,
  countryBorderPositions,
  findCountry,
  topojsonToCountries,
  type CountryFeature,
} from "@/lib/globe/countries";
import { goldenAnglePosition, vec3ToLatLon } from "@/lib/globe/geometry";
import { sunDirection } from "@/lib/globe/sun";

const BG = 0x04030b;
/** 地球半径（世界单位）；轨道半径按迁移 085 的 8.6 / 12.6 / 16.6 / 20.2 / 23.4。 */
export const GLOBE_EARTH_RADIUS = 5;
/** 地轴倾角（真实值 23.4 度）。 */
export const GLOBE_AXIAL_TILT_DEG = 23.4;

/** 取景距离（纯函数，供测试）：按容器宽高比适配相机距离，只容纳最外层有成员轨道，
 * 让地球主体饱满。横向：轨道半径 + 卫星精灵余量 2 个世界单位；纵向：轨道投影椭圆
 * 半高约 0.55R（视线仰角约 25 度 + 轨道倾角）+ 余量 1.5；取两者较大值。
 * 旧式 maxRadius * 1.9 + 12 在 1440x600 舞台上把地球压到只占约 27% 高（实测 160px）。 */
export function globeFitDistance(maxRadius: number, aspect: number, fovDeg = 42): number {
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const horizontal = (maxRadius + 2) / (halfFovTan * aspect);
  const vertical = (maxRadius * 0.55 + 1.5) / halfFovTan;
  return Math.max(horizontal, vertical);
}

/** 取景按有成员的最外层轨道半径（纯函数，供测试）：空轨 T4/T5 只画细环 + 微型信标，
 * 不参与取景；无成员时回退全部轨道最大值；空数组回退 1。 */
export function globePopulatedRadius(
  layers: Array<{ radius: number; members: unknown[] }>,
): number {
  const populated = layers.filter((l) => l.members.length > 0);
  const source = populated.length > 0 ? populated : layers;
  return Math.max(1, ...source.map((l) => l.radius));
}

/* ---------------- polish-4：用户主动缩放 + 四轴旋转（纯函数，供测试） ---------------- */
/** 大气辉光罩半径（世界单位）= 地球半径 5 × 1.15；最小距离须保证它完整在框不裁切。 */
export const GLOBE_ATMOSPHERE_RADIUS = GLOBE_EARTH_RADIUS * 1.15;
/** 缩放上限：zoomFactor 最大 1.6（D-4-02；该档位地球仍不小于舞台高度约 15%）。 */
export const GLOBE_ZOOM_MAX_FACTOR = 1.6;
/** 双击缩放档位：拉近一档的 zoomFactor（D-4-05）。 */
export const GLOBE_DOUBLE_TAP_ZOOM_FACTOR = 0.65;
/** 双击判别窗口（ms）：两次抬起间隔 ≤ 该值算双击（D-4-05）。 */
export const GLOBE_DOUBLE_TAP_MAX_DELAY_MS = 300;
/** 点选延迟（ms）：疑似单击先等该时长再发回调，以便区分双击（D-4-05）。 */
export const GLOBE_TAP_DELAY_MS = 250;
/** 惯性指数衰减系数（/秒，D-4-07）。 */
export const GLOBE_INERTIA_DECAY = 3.2;
/** 惯性停止阈值（rad/s）：余速低于该值停（D-4-07）。 */
export const GLOBE_INERTIA_STOP_SPEED = 0.05;
/** 静置恢复自转延迟（ms）：拖动/惯性结束后静置约 3 秒恢复自转（D-4-08）。 */
export const GLOBE_SPIN_RESUME_DELAY_MS = 3000;

export interface GlobeZoomBounds {
  minFactor: number;
  maxFactor: number;
}

/**
 * 缩放钳制边界（纯函数，D-4-02）：最小距离保证地球（含大气罩半径 5.75）完整在框——
 * 纵向 d ≥ 5.75/tan(fov/2)，横向 d ≥ 5.75/(tan(fov/2)·aspect)，取较大者再除以 fitDistance；
 * 最大距离固定 zoomFactor 1.6。
 */
export function globeZoomBounds(fitDistance: number, aspect: number, fovDeg = 42): GlobeZoomBounds {
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const minDistance = Math.max(
    GLOBE_ATMOSPHERE_RADIUS / halfFovTan,
    GLOBE_ATMOSPHERE_RADIUS / (halfFovTan * Math.max(aspect, 0.01)),
  );
  const minFactor = minDistance / Math.max(fitDistance, 0.01);
  return { minFactor: Math.min(minFactor, GLOBE_ZOOM_MAX_FACTOR), maxFactor: GLOBE_ZOOM_MAX_FACTOR };
}

/**
 * 地球圆盘屏上半径（纯函数，供测试）：透视相机下半径 r 的球在距离 d 处的视张角
 * 为 asin(r/d)，屏上半径 = (h/2) · tan(asin(r/d)) / tan(fov/2)。
 * 滚轮缩放只认圆盘内落点（4e 修复）：画布空白处滚轮应滚页面，不得劫持缩放——
 * 页面滚动时画布滑到指针下方，整画布监听会把滚页面误认成缩放，且 zoomTarget
 * 粘住不恢复（live 浏览器复验：265px→170px，滚回顶部也不恢复，只能 Reset）。
 */
export function globeDiscScreenRadius(
  canvasHeightPx: number,
  viewDistance: number,
  fovDeg = 42,
  radius: number = GLOBE_EARTH_RADIUS,
): number {
  if (!(canvasHeightPx > 0) || !(viewDistance > radius)) return 0;
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  return (
    (canvasHeightPx / 2) * Math.tan(Math.asin(radius / viewDistance)) / halfFovTan
  );
}

/** 滚轮手势模式（纯函数，供测试）：同一手势内模式锁定，由手势第一 tick 的
 * 落点决定——圆盘内为缩放、圆盘外为滚页面；滚页面手势中途即使圆盘滑到指针
 * 下方也不翻成缩放。锁定用三个信号，缺一不可：
 * - moved：指针自上一 tick 起移动过（>4px）即新手势，按落点重判；
 * - scrollMoved：页面自上一 tick 起滚过（滚页面手势每 tick 都滚页面）；
 * - gapMs：与上一 tick 的间隔 ≤ 阈值（默认 10 秒）。
 * 4e 修复：页面滚动时画布滑到指针下方，若每 tick 都按落点重判，滚页面手势
 * 中途会翻成缩放（zoomTarget 粘住不恢复，live 复验 265px→170px）。
 * 时间阈值不用 500ms：慢渲染下 tick 间隔可达数秒（swiftshader 实测
 * 0.9–5.8 秒，probe-4e-t2c），500ms 会在手势中途误判为新手势；10 秒留足
 * 余量，误判窗口由 moved（切缩放意图时用户总会移鼠标）与 scrollMoved
 *（页滚到顶/底滚不动时按落点重判为缩放）兜住。 */
export type GlobeWheelMode = "zoom" | "scroll";
export function globeWheelGestureMode(
  prevMode: GlobeWheelMode | null,
  gapMs: number,
  scrollMoved: boolean,
  moved: boolean,
  overDisc: boolean,
  gapThresholdMs = 10000,
): GlobeWheelMode {
  if (moved) prevMode = null;
  if (prevMode === "scroll" && scrollMoved && gapMs <= gapThresholdMs) return "scroll";
  return overDisc ? "zoom" : "scroll";
}

/** 悬停 tooltip 位置（纯函数，供测试）：pill 优先放光标右下（+14px），
 * 右/下缘超舞台时翻到光标左侧/上方；再钳到舞台内边距 8px。
 * 4f 修复：旧 `Math.min(x + 14, 260)` 是绝对钳位——桌面舞台约 1230px 宽，
 * 右侧节点悬停时 pill 被钳到 x=260、距光标约 700px（4e 复现），
 * 用户基本无法把标签与节点关联。钳位须按舞台宽/高相对算。
 * 退化输入（尺寸 ≤0 或非有限）回旧式右下偏移，不抛错。 */
export function positionHoverTip(
  x: number,
  y: number,
  tipW: number,
  tipH: number,
  stageW: number,
  stageH: number,
): { left: number; top: number } {
  const GAP = 14;
  const MARGIN = 8;
  const sx = Number.isFinite(x) ? x : 0;
  const sy = Number.isFinite(y) ? y : 0;
  if (!(tipW > 0) || !(tipH > 0) || !(stageW > 0) || !(stageH > 0)) {
    return { left: sx + GAP, top: sy + GAP };
  }
  let left = sx + GAP;
  if (left + tipW > stageW - MARGIN) left = sx - tipW - GAP;
  if (left < MARGIN) left = MARGIN;
  let top = sy + GAP;
  if (top + tipH > stageH - MARGIN) top = sy - tipH - GAP;
  if (top < MARGIN) top = MARGIN;
  return { left, top };
}

/** 缩放钳制（纯函数）：factor  clamp 到 [minFactor, maxFactor]；非有限值回 1。 */
export function clampZoomFactor(factor: number, bounds: GlobeZoomBounds): number {
  if (!Number.isFinite(factor)) return 1;
  const lo = Math.min(bounds.minFactor, bounds.maxFactor);
  return Math.min(bounds.maxFactor, Math.max(lo, factor));
}

/** 缩放阻尼（纯函数）：当前值向目标值指数趋近，lambda 越大跟手越快（D-4-01）。 */
export function dampZoomFactor(current: number, target: number, dt: number, lambda = 8): number {
  if (!(dt > 0)) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * 惯性单步（纯函数，D-4-07）：角速度指数衰减，delta 为该步精确积分位移
 * （∫v·e^(-decay·t)dt），多步累积总位移收敛于 v/decay。
 */
export function globeInertiaStep(
  velocity: number,
  dt: number,
  decay = GLOBE_INERTIA_DECAY,
): { velocity: number; delta: number } {
  if (!(dt > 0)) return { velocity, delta: 0 };
  const kept = Math.exp(-decay * dt);
  return { velocity: velocity * kept, delta: (velocity * (1 - kept)) / decay };
}

/** 双击判别（纯函数，D-4-05）：上次抬起存在且两次抬起间隔 (0, threshold]。 */
export function isDoubleTap(
  nowMs: number,
  lastTapMs: number | null,
  thresholdMs = GLOBE_DOUBLE_TAP_MAX_DELAY_MS,
): boolean {
  return lastTapMs !== null && nowMs > lastTapMs && nowMs - lastTapMs <= thresholdMs;
}

/** 双指 twist 角差（纯函数，D-4-06）：归一化到 [-π, π]，跨 ±π 跳变不反向。 */
export function globeTwistDelta(prevAngle: number, currAngle: number): number {
  let d = currAngle - prevAngle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** 捏合缩放（纯函数，D-4-04）：双指距离比值驱动，距离变大（张开）→ factor 变小（拉近）。 */
export function globePinchZoomFactor(startTarget: number, startDist: number, currentDist: number): number {
  if (!(currentDist > 0) || !(startDist > 0)) return startTarget;
  return startTarget * (startDist / currentDist);
}

/** 视线轴（单位向量）：相机恒沿该方向看原点，滚转即绕该轴（D-4-06）。 */
export function globeViewRollAxis(): THREE.Vector3 {
  return new THREE.Vector3(0.32, 0.42, 0.84).normalize();
}

/**
 * 视线轴滚转（D-4-06）：绕固定视线轴做四元数旋转，无欧拉角万向节锁。
 * 调用方须把滚转施在只绕此单轴旋转的组上（本舞台为 rollGroup，worldGroup 的横向/纵向
 * 欧拉旋转不受影响），滚转与横向/纵向旋转互不干扰。
 */
export function applyViewRoll(target: THREE.Object3D, angle: number): void {
  target.rotateOnWorldAxis(globeViewRollAxis(), angle);
}
/** 云层球壳半径系数（r * 1.012）。 */
const CLOUD_RADIUS_FACTOR = 1.012;
/** 大气辉光罩半径系数（r * 1.15）。 */
const ATMOSPHERE_RADIUS_FACTOR = 1.15;
/** 地球自转角速度（弧度/秒）。 */
const EARTH_ROT_SPEED = 0.045; // 可见但克制：约 140 秒完成一周
/** 云层自转角速度（弧度/秒，略快于地球）。 */
const CLOUD_ROT_SPEED = 0.062; // 云层略快于地表，形成真实差速
/** 177 国边界线颜色 / 透明度（底线）。 */
const BORDER_COLOR = 0x8fb8ff;
const BORDER_OPACITY = 0.16;
/** 选中国家高亮线颜色。 */
const HIGHLIGHT_COLOR = 0xf5c451;
/** 空轨（T4/T5 预留）微型信标：每轨 4 个（迁移 085 注释口径）。 */
const EMPTY_TRACK_BEACONS = 4;
/** Logo 精灵 contain 盒（宽 × 高，世界单位）；PancakeSwap 196×203 mark 与其余 32 家 480×160 lockup 均按 contain 处理。 */
const LOGO_BOX_W = 1.7;
const LOGO_BOX_H = 0.85;

export interface GlobeOrbitMember {
  slug: string;
  name: string;
  /** 所属分组：cex / casino / dex 等（决定核心几何：cex 为八面体 + 太阳能板，其余为球体）。 */
  group: string;
  color: string;
  /** 真实官方 Logo，public/platforms/<slug>.svg；失败时精灵缺席，不伪造字母码。 */
  logoUrl: string;
  /** D1 真实综合分；无分数为 null（不得编 demoScore）。 */
  score: number | null;
  grade: string | null;
}

export interface GlobeOrbitLayer {
  id: string;
  slug: string;
  label: string;
  radius: number;
  /** 轨道面倾角（弧度，迁移 085 的 tilt_x / tilt_z 原值）。 */
  tiltX: number;
  tiltZ: number;
  /** 公转角速度（弧度/帧 @60fps，迁移 085 的 speed 原值；舞台内 ×60 换算为弧度/秒）。 */
  speed: number;
  color: string;
  opacity: number;
  /** 轨道管半径（世界单位）。 */
  tube: number;
  /** 黄金角排布相位（度，默认 0）。 */
  phase: number;
  members: GlobeOrbitMember[];
}

export interface GlobeTextureUrls {
  day: string;
  night: string;
  water: string;
  clouds: string;
  normal: string;
}

/** 贴图种类：日间 / 夜间 / 水面 / 云层 / 法线。 */
export type GlobeTextureKind = "day" | "night" | "water" | "clouds" | "normal";

/** 贴图默认地址：WebP 主用（K5-A 已落 R2 并登记），经 /api/uploads/file/ 访问。 */
export const GLOBE_TEXTURE_URLS: GlobeTextureUrls = {
  day: "/api/uploads/file/uploads/globe/earth-day-4k.webp",
  night: "/api/uploads/file/uploads/globe/earth-night-4k.webp",
  water: "/api/uploads/file/uploads/globe/earth-water-4k.webp",
  clouds: "/api/uploads/file/uploads/globe/earth-clouds-4k.webp",
  normal: "/api/uploads/file/uploads/globe/earth-normal-4k.webp",
};

/** WebP 加载失败时的回退地址：原 JPG/PNG 键（K5-B；单张失败只降级该张，不得全站报错）。 */
export const GLOBE_TEXTURE_FALLBACK_URLS: GlobeTextureUrls = {
  day: "/api/uploads/file/uploads/globe/earth-day-4k.jpg",
  night: "/api/uploads/file/uploads/globe/earth-night-4k.jpg",
  water: "/api/uploads/file/uploads/globe/earth-water-4k.png",
  clouds: "/api/uploads/file/uploads/globe/earth-clouds-4k.png",
  normal: "/api/uploads/file/uploads/globe/earth-normal-4k.png",
};

/** 512×256 WebP 预览占位地址（K5-A 已落 R2 并登记；首屏只拉日间预览 + 日间全尺寸）。 */
export const GLOBE_TEXTURE_PREVIEW_URLS: GlobeTextureUrls = {
  day: "/api/uploads/file/uploads/globe/preview/earth-day-512.webp",
  night: "/api/uploads/file/uploads/globe/preview/earth-night-512.webp",
  water: "/api/uploads/file/uploads/globe/preview/earth-water-512.webp",
  clouds: "/api/uploads/file/uploads/globe/preview/earth-clouds-512.webp",
  normal: "/api/uploads/file/uploads/globe/preview/earth-normal-512.webp",
};

/** 真懒加载分批顺序：日间首屏先行；其余按夜 → 水 → 法线 → 云层逐张拉，云层单张最大（源图 5,033,486 字节），最后拉。 */
export const GLOBE_LAZY_TEXTURE_ORDER: GlobeTextureKind[] = ["night", "water", "normal", "clouds"];

/** 某贴图的加载候选：主用 WebP 在前、原 JPG/PNG 回退在后（去重；主备相同时只剩一张）。 */
export function globeTextureCandidates(
  kind: GlobeTextureKind,
  primary: GlobeTextureUrls = GLOBE_TEXTURE_URLS,
  fallback: GlobeTextureUrls = GLOBE_TEXTURE_FALLBACK_URLS,
): string[] {
  const urls = [primary[kind], fallback[kind]].filter(
    (u): u is string => typeof u === "string" && u.length > 0,
  );
  return [...new Set(urls)];
}

type IdleWindow = typeof window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/** 首绘后调度：有 requestIdleCallback 走它（timeout 兜底 3000ms），无则 setTimeout 兜底；返回取消函数。 */
export function scheduleIdleTask(fn: () => void): () => void {
  if (typeof window !== "undefined") {
    const w = window as IdleWindow;
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => fn(), { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
  }
  const id = setTimeout(fn, 0);
  return () => clearTimeout(id);
}

/**
 * 分批懒加载：按 kinds 顺序逐张拉取——上一张 settle 后才经 idle 调度下一张，
 * 不用 Promise.all 齐发；返回取消函数（取消后不再拉下一张）。
 */
export function loadGlobeTexturesLazily(
  kinds: GlobeTextureKind[],
  loadOne: (kind: GlobeTextureKind) => Promise<void>,
  scheduleIdle: (fn: () => void) => void,
): () => void {
  let cancelled = false;
  let index = 0;
  const step = () => {
    if (cancelled || index >= kinds.length) return;
    const kind = kinds[index];
    index += 1;
    // 单张失败（reject）只降级该张：先 catch 吞掉，不阻断后续分批、不产生未处理 rejection。
    void loadOne(kind)
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled && index < kinds.length) scheduleIdle(step);
      });
  };
  scheduleIdle(step);
  return () => {
    cancelled = true;
  };
}

export interface GlobeHoverHit {
  kind: "platform" | "starlink" | "meteor" | "country";
  slug?: string;
  iso2?: string;
  /** 相对舞台容器的指针坐标（px），供父组件定位 DOM tooltip。 */
  x: number;
  y: number;
}

export interface GlobeStageProps {
  layers: GlobeOrbitLayer[];
  textures?: GlobeTextureUrls;
  /** WebP 失败时的回退地址（原 JPG/PNG 键）；缺省 GLOBE_TEXTURE_FALLBACK_URLS。 */
  textureFallbacks?: GlobeTextureUrls;
  /** 512 预览占位地址；缺省 GLOBE_TEXTURE_PREVIEW_URLS（首屏只用日间预览）。 */
  texturePreviews?: GlobeTextureUrls;
  /** TopoJSON 路径，默认 public/geo/countries-110m.json（177 国）。 */
  topojsonUrl?: string;
  selectedIso2?: string | null;
  selectedSlug?: string | null;
  /** 太阳方向（单位向量）；缺省按当前 UTC 时间算太阳直射点，外部滑杆可覆盖。 */
  sunDirection?: { x: number; y: number; z: number } | null;
  /** 暂停：为 true 时冻结地球自转、云层差速与轨道公转（流星/星链计时器由父组件冻结，G13）。 */
  paused?: boolean;
  /** 首帧就绪回调（4c 追加④）：日间贴图（预览或全尺寸）已上屏的首帧渲染后触发一次；贴图全失败时在日间加载尝试结束后触发，不让骨架永久遮住舞台。 */
  onReady?: () => void;
  /** 悬停回调：命中对象变化时触发（含容器相对坐标）；移出时传 null。父组件接 DOM tooltip。 */
  onHoverObject?: (hit: GlobeHoverHit | null) => void;
  onSelectCountry?: (iso2: string) => void;
  onSelectPlatform?: (slug: string) => void;
  /** 预留：流星实体点击（交互 lane 接入，不在本舞台实现）。 */
  onSelectMeteor?: (id: string) => void;
  /** 预留：星链节点点击（交互 lane 接入，不在本舞台实现）。 */
  onSelectStarlink?: (slug: string) => void;
  /** 预留：交互 lane 挂载流星 / 星链实体的三维组（舞台创建后赋值 current）。 */
  extrasGroupRef?: React.RefObject<THREE.Group | null>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D waterMap;
  uniform sampler2D normalMap;
  uniform vec3 sunDirection;
  uniform float normalScale;
  uniform int hasDay;
  uniform int hasNight;
  uniform int hasWater;
  uniform int hasNormal;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 n = normalize(vNormal);
    if (hasNormal == 1) {
      vec3 mapN = texture2D(normalMap, vUv).rgb * 2.0 - 1.0;
      vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n));
      vec3 b = cross(n, t);
      n = normalize(t * mapN.x * normalScale + b * mapN.y * normalScale + n * mapN.z);
    }
    vec3 sunDir = normalize(sunDirection);
    float sunDot = dot(n, sunDir);
    // 晨昏线：smoothstep(-0.14, 0.24) 昼夜过渡 + 橙色晚霞带。
    float dayMix = smoothstep(-0.14, 0.24, sunDot);
    vec3 dayColor = hasDay == 1 ? texture2D(dayMap, vUv).rgb : vec3(0.075, 0.16, 0.26);
    // 夜间缺失则夜面纯暗（单张降级，不报错）。
    vec3 nightColor = hasNight == 1 ? texture2D(nightMap, vUv).rgb : vec3(0.0);
    float dusk = smoothstep(-0.14, 0.0, sunDot) * (1.0 - smoothstep(0.0, 0.24, sunDot));
    vec3 color = mix(nightColor, dayColor, dayMix);
    color += vec3(0.55, 0.25, 0.08) * dusk * 0.35;
    // 海面高光：水体遮罩 × 昼面。
    if (hasWater == 1) {
      float water = texture2D(waterMap, vUv).r;
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float spec = pow(max(dot(reflect(-sunDir, n), viewDir), 0.0), 24.0);
      color += vec3(0.6, 0.75, 0.9) * spec * water * dayMix;
    }
    // 菲涅尔蓝边（瑞利散射风格大气辉光的菲涅尔近似）。
    vec3 viewDir2 = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(n, viewDir2), 0.0), 3.0);
    color += vec3(0.25, 0.45, 0.9) * fresnel * 0.55;
    // 夜面不死黑：极微弱环境光。
    color += dayColor * 0.015;
    gl_FragColor = vec4(color, 1.0);
  }
`;

const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.5);
    gl_FragColor = vec4(0.3, 0.6, 1.0, 1.0) * intensity;
  }
`;

/** 品牌色细环纹理（圆角矩形描边，与 Logo 精灵同比例、略大一圈）。 */
const ringTextureCache = new Map<string, THREE.CanvasTexture>();
function ringTexture(color: string, aspect: number): THREE.CanvasTexture {
  const key = `${color}|${aspect.toFixed(2)}`;
  const hit = ringTextureCache.get(key);
  if (hit) return hit;
  const w = 256;
  const h = Math.max(32, Math.round(256 / aspect));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 不可用");
  const r = Math.min(28, h / 2 - 4);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, r);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  ringTextureCache.set(key, tex);
  return tex;
}

/** Logo 精灵 contain 尺寸（盒 LOGO_BOX_W × LOGO_BOX_H 内按原比例缩放）。 */
export function logoSpriteSize(imageWidth: number, imageHeight: number): { w: number; h: number } {
  const iw = Math.max(1, imageWidth);
  const ih = Math.max(1, imageHeight);
  const aspect = iw / ih;
  const boxAspect = LOGO_BOX_W / LOGO_BOX_H;
  if (aspect >= boxAspect) return { w: LOGO_BOX_W, h: LOGO_BOX_W / aspect };
  return { w: LOGO_BOX_H * aspect, h: LOGO_BOX_H };
}

interface OrbitRuntime {
  layer: GlobeOrbitLayer;
  group: THREE.Group;
  angleOffset: number;
  members: Array<{ member: GlobeOrbitMember; pivot: THREE.Group; core: THREE.Object3D }>;
}

export default function GlobeStage({
  layers,
  textures = GLOBE_TEXTURE_URLS,
  textureFallbacks = GLOBE_TEXTURE_FALLBACK_URLS,
  texturePreviews = GLOBE_TEXTURE_PREVIEW_URLS,
  topojsonUrl = "/geo/countries-110m.json",
  selectedIso2 = null,
  selectedSlug = null,
  sunDirection: sunDirectionProp = null,
  paused = false,
  onReady,
  onHoverObject,
  onSelectCountry,
  onSelectPlatform,
  onSelectMeteor,
  onSelectStarlink,
  extrasGroupRef,
}: GlobeStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef({ selectedIso2, selectedSlug, sunDirectionProp, paused, onReady, onHoverObject, onSelectCountry, onSelectPlatform, onSelectMeteor, onSelectStarlink, layers });
  useEffect(() => {
    liveRef.current = { selectedIso2, selectedSlug, sunDirectionProp, paused, onReady, onHoverObject, onSelectCountry, onSelectPlatform, onSelectMeteor, onSelectStarlink, layers };
  });

  // 选中高亮由 props.selectedIso2 驱动：舞台内用 state 触发高亮重建（three 对象仍在 effect 内管理）。
  const [countries, setCountries] = useState<CountryFeature[] | null>(null);
  const countriesRef = useRef<CountryFeature[] | null>(null);
  const highlightRef = useRef<{ rebuild: (iso2: string | null) => void } | null>(null);
  useEffect(() => {
    countriesRef.current = countries;
    highlightRef.current?.rebuild(liveRef.current.selectedIso2 ?? null);
  }, [countries]);

  useEffect(() => {
    highlightRef.current?.rebuild(selectedIso2 ?? null);
  }, [selectedIso2]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || layers.length === 0) return;
    let disposed = false;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(BG, 1);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    // polish-4c（2026-12-05，主会话定夺）：画布上单指拖动一律旋转地球（上/下/左/右/斜向），
    // 手机页面改从地球仪区域之外滚动。touch-action:none 让浏览器不再接管纵向滑动
    // （旧 pan-y 下纵向/≥40° 斜向拖动被 pointercancel 吞去滚页面，见 4b §6.1.1）；
    // 双指捏合/滚转事件仍完整到达 JS（4a 探针：pan-y 与 none 下均 0 pointercancel）。
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2500);
    camera.position.set(0, 18, 42);

    // 光照：太阳方向光（云层 / 卫星用；地球本身走自定义 ShaderMaterial）+ 微弱环境光。
    const sunLight = new THREE.DirectionalLight(0xffe0b0, 2.2);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x2a3550, 0.55));

    // 滚转组（polish-4，D-4-06）：只绕固定视线轴旋转的父组，worldGroup 在其内做横向/纵向
    // 欧拉旋转；滚转走四元数 rotateOnWorldAxis，与横向/纵向互不干扰、无万向节锁。
    const viewDir = globeViewRollAxis();
    const rollGroup = new THREE.Group();
    scene.add(rollGroup);
    const worldGroup = new THREE.Group();
    rollGroup.add(worldGroup);
    const bgGroup = new THREE.Group();
    scene.add(bgGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(v: T): T => {
      disposables.push(v);
      return v;
    };

    /* ---------------- 动态星空：多层深度 + 每颗星独立闪烁 ---------------- */
    const starMaterials: THREE.ShaderMaterial[] = [];
    {
      const star = (count: number, baseSize: number, tint: THREE.Color, opacity: number, rMin: number, rMax: number) => {
        const positions = new Float32Array(count * 3);
        const phases = new Float32Array(count);
        const speeds = new Float32Array(count);
        const sizes = new Float32Array(count);
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const r = rMin + Math.random() * (rMax - rMin);
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
          positions[i * 3 + 1] = r * Math.cos(phi) * 0.6;
          positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
          phases[i] = Math.random() * Math.PI * 2;
          speeds[i] = 0.45 + Math.random() * 1.8;
          sizes[i] = baseSize * (0.65 + Math.random() * 1.1);
          const variation = 0.78 + Math.random() * 0.42;
          colors[i * 3] = tint.r * variation;
          colors[i * 3 + 1] = tint.g * variation;
          colors[i * 3 + 2] = tint.b * variation;
        }
        const geo = track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
        geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
        geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
        const mat = track(new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uOpacity: { value: opacity } },
          vertexShader: `
            attribute float aPhase; attribute float aSpeed; attribute float aSize; attribute vec3 aColor;
            uniform float uTime; varying float vAlpha; varying vec3 vColor;
            void main() {
              float pulse = 0.58 + 0.42 * sin(uTime * aSpeed + aPhase);
              vAlpha = pulse; vColor = aColor;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = aSize * (260.0 / max(1.0, -mv.z));
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform float uOpacity; varying float vAlpha; varying vec3 vColor;
            void main() {
              vec2 p = gl_PointCoord - 0.5; float d = length(p);
              float core = 1.0 - smoothstep(0.0, 0.18, d);
              float halo = 1.0 - smoothstep(0.12, 0.5, d);
              float alpha = (core * 0.9 + halo * 0.28) * vAlpha * uOpacity;
              if (alpha < 0.015) discard;
              gl_FragColor = vec4(vColor * (0.72 + core * 0.8), alpha);
            }
          `,
        }));
        starMaterials.push(mat);
        bgGroup.add(new THREE.Points(geo, mat));
      };
      star(2200, 2.1, new THREE.Color(0xffffff), 0.72, 300, 560);
      star(400, 3.0, new THREE.Color(0xc7d2fe), 0.58, 300, 520);
      star(120, 4.2, new THREE.Color(0x9fcaff), 0.34, 340, 600);
    }

    /* ---------------- 地球：倾角组 > 自转组（球体 + 国界 + 高亮） ---------------- */
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(GLOBE_AXIAL_TILT_DEG);
    worldGroup.add(tiltGroup);
    const spinGroup = new THREE.Group();
    tiltGroup.add(spinGroup);

    // 1×1 占位纹理（贴图未到 / 加载失败时着色器仍有合法采样目标）。
    const placeholderTex = (r: number, g: number, b: number): THREE.DataTexture => {
      const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
      tex.needsUpdate = true;
      return tex;
    };
    const dayPlaceholder = track(placeholderTex(19, 41, 66));
    dayPlaceholder.colorSpace = THREE.SRGBColorSpace;
    const nightPlaceholder = track(placeholderTex(0, 0, 0));
    const waterPlaceholder = track(placeholderTex(0, 0, 0));
    const normalPlaceholder = track(placeholderTex(128, 128, 255));

    const defaultSun = sunDirection(new Date());
    const earthUniforms = {
      dayMap: { value: dayPlaceholder as THREE.Texture },
      nightMap: { value: nightPlaceholder as THREE.Texture },
      waterMap: { value: waterPlaceholder as THREE.Texture },
      normalMap: { value: normalPlaceholder as THREE.Texture },
      sunDirection: { value: new THREE.Vector3(defaultSun.x, defaultSun.y, defaultSun.z) },
      normalScale: { value: 0.6 },
      hasDay: { value: 0 },
      hasNight: { value: 0 },
      hasWater: { value: 0 },
      hasNormal: { value: 0 },
    };
    const earthMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: EARTH_VERTEX_SHADER,
        fragmentShader: EARTH_FRAGMENT_SHADER,
      }),
    );
    const earthMesh = new THREE.Mesh(track(new THREE.SphereGeometry(1, 72, 48)), earthMaterial);
    earthMesh.scale.setScalar(GLOBE_EARTH_RADIUS);
    earthMesh.userData.kind = "earth";
    spinGroup.add(earthMesh);

    // 瑞利散射风格大气辉光（菲涅尔近似）：BackSide 加色罩。
    const atmosphereMaterial = track(
      new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX_SHADER,
        fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    const atmosphere = new THREE.Mesh(
      track(new THREE.SphereGeometry(1, 48, 32)),
      atmosphereMaterial,
    );
    atmosphere.scale.setScalar(GLOBE_EARTH_RADIUS * ATMOSPHERE_RADIUS_FACTOR);
    tiltGroup.add(atmosphere);

    // 云层：真实云图独立球壳，差速自转。
    const cloudSpinGroup = new THREE.Group();
    tiltGroup.add(cloudSpinGroup);
    const cloudMaterial = track(
      new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.85, depthWrite: false }),
    );
    const cloudMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(1, 48, 32)),
      cloudMaterial,
    );
    cloudMesh.scale.setScalar(GLOBE_EARTH_RADIUS * CLOUD_RADIUS_FACTOR);
    cloudSpinGroup.add(cloudMesh);

    // 国界：177 国边界线合并为单一 LineSegments（G20）；高亮单独建线。
    const borderGroup = new THREE.Group();
    spinGroup.add(borderGroup);
    let borderSegments: THREE.LineSegments | null = null;
    let highlightSegments: THREE.LineSegments | null = null;
    const rebuildHighlight = (iso2: string | null) => {
      if (highlightSegments) {
        borderGroup.remove(highlightSegments);
        highlightSegments.geometry.dispose();
        (highlightSegments.material as THREE.Material).dispose();
        highlightSegments = null;
      }
      if (!iso2 || !countriesRef.current) return;
      const country = countriesRef.current.find((c) => c.iso2 === iso2);
      if (!country) return;
      const positions = countryBorderPositions(country, GLOBE_EARTH_RADIUS * 1.01);
      if (positions.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({ color: HIGHLIGHT_COLOR, transparent: true, opacity: 0.9 });
      highlightSegments = new THREE.LineSegments(geo, mat);
      borderGroup.add(highlightSegments);
    };
    highlightRef.current = { rebuild: rebuildHighlight };

    /* ---------------- 轨道与卫星 ---------------- */
    const clickable: THREE.Object3D[] = [];
    const orbits: OrbitRuntime[] = [];
    const maxPopulatedRadius = globePopulatedRadius(liveRef.current.layers);

    for (const layer of liveRef.current.layers) {
      const group = new THREE.Group();
      group.rotation.x = layer.tiltX;
      group.rotation.z = layer.tiltZ;
      worldGroup.add(group);
      // 轨道线：细管 Torus（tube 为配置值）。
      const orbitGeo = track(new THREE.TorusGeometry(layer.radius, Math.max(0.005, layer.tube), 8, 160));
      const orbitMat = track(
        new THREE.MeshBasicMaterial({ color: new THREE.Color(layer.color), transparent: true, opacity: layer.opacity, depthWrite: false }),
      );
      const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
      orbitRing.rotation.x = Math.PI / 2;
      group.add(orbitRing);

      const runtime: OrbitRuntime = { layer, group, angleOffset: 0, members: [] };
      if (layer.members.length === 0) {
        // 空轨（T4/T5 预留）：只画细轨 + 4 个微型信标。
        for (let k = 0; k < EMPTY_TRACK_BEACONS; k++) {
          const angle = (k / EMPTY_TRACK_BEACONS) * Math.PI * 2 + orbits.length;
          const beacon = new THREE.Mesh(
            track(new THREE.SphereGeometry(0.14, 12, 8)),
            track(new THREE.MeshBasicMaterial({ color: new THREE.Color(layer.color), transparent: true, opacity: 0.55 })),
          );
          beacon.position.set(layer.radius * Math.cos(angle), 0, layer.radius * Math.sin(angle));
          group.add(beacon);
        }
      } else {
        layer.members.forEach((member, i) => {
          const angleDeg = goldenAnglePosition(i, layer.phase);
          const angle = THREE.MathUtils.degToRad(angleDeg);
          const pivot = new THREE.Group();
          pivot.position.set(layer.radius * Math.cos(angle), 0, layer.radius * Math.sin(angle));
          pivot.userData.baseAngle = angle;
          group.add(pivot);
          let core: THREE.Object3D;
          if (member.group === "cex") {
            // CEX：八面体 + 太阳能板（Box）。
            const coreGroup = new THREE.Group();
            const octa = new THREE.Mesh(
              track(new THREE.OctahedronGeometry(0.28, 0)),
              track(new THREE.MeshStandardMaterial({ color: new THREE.Color(member.color), roughness: 0.35, metalness: 0.55, emissive: new THREE.Color(member.color), emissiveIntensity: 0.25 })),
            );
            octa.userData = { kind: "platform", slug: member.slug };
            coreGroup.add(octa);
            const panel = new THREE.Mesh(
              track(new THREE.BoxGeometry(0.95, 0.03, 0.4)),
              track(new THREE.MeshStandardMaterial({ color: 0x1a2340, roughness: 0.4, metalness: 0.6 })),
            );
            panel.userData = { kind: "platform", slug: member.slug };
            coreGroup.add(panel);
            core = coreGroup;
            clickable.push(octa, panel);
          } else {
            const sphere = new THREE.Mesh(
              track(new THREE.SphereGeometry(0.24, 24, 16)),
              track(new THREE.MeshStandardMaterial({ color: new THREE.Color(member.color), roughness: 0.4, metalness: 0.35, emissive: new THREE.Color(member.color), emissiveIntensity: 0.25 })),
            );
            sphere.userData = { kind: "platform", slug: member.slug };
            core = sphere;
            clickable.push(sphere);
          }
          pivot.add(core);
          // Logo 精灵：标志本体 + 细品牌色环（3D 内不烤文字）。
          // 失败回 null：精灵缺席，不伪造字母码。
          void loadLogoTexture(member.logoUrl).then((tex) => {
            if (!tex || disposed) return;
            const img = tex.image as { width?: number; height?: number } | undefined;
            const size = logoSpriteSize(img?.width ?? 0, img?.height ?? 0);
            const spriteMat = track(
              new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
            );
            const sprite = new THREE.Sprite(spriteMat);
            sprite.scale.set(size.w, size.h, 1);
            sprite.position.y = 0.62;
            sprite.userData = { kind: "platform", slug: member.slug };
            pivot.add(sprite);
            clickable.push(sprite);
            const ringMat = track(
              new THREE.SpriteMaterial({
                map: ringTexture(member.color, size.w / size.h),
                transparent: true,
                depthWrite: false,
                opacity: 0.9,
              }),
            );
            const ring = new THREE.Sprite(ringMat);
            ring.scale.set(size.w * 1.1, size.h * 1.1, 1);
            ring.position.y = 0.62;
            pivot.add(ring);
          });
          runtime.members.push({ member, pivot, core });
        });
      }
      orbits.push(runtime);
    }

    // 预留：流星 / 星链挂载组（交互 lane 接入；本舞台不实现实体）。
    const extrasGroup = new THREE.Group();
    worldGroup.add(extrasGroup);
    if (extrasGroupRef) extrasGroupRef.current = extrasGroup;
    const meteorGroup = new THREE.Group();
    const starlinkGroup = new THREE.Group();
    extrasGroup.add(meteorGroup, starlinkGroup);
    clickable.push(earthMesh);

    /* ---------------- 贴图加载（K5-B）：WebP 主用 + JPG/PNG 回退；512 预览占位首绘；
       日间首屏，其余真懒加载（idle 分批逐张，云层最后）；单张失败单张降级 ---------------- */
    const textureLoader = new THREE.TextureLoader();
    const loadTexture = async (url: string, srgb: boolean): Promise<THREE.Texture | null> => {
      try {
        const tex = await textureLoader.loadAsync(url);
        if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return track(tex);
      } catch {
        return null;
      }
    };
    // WebP 优先，失败回退原 JPG/PNG；两张都失败返回 null（调用方只降级该张）。
    const loadTextureWithFallback = async (
      kind: GlobeTextureKind,
      srgb: boolean,
    ): Promise<THREE.Texture | null> => {
      for (const url of globeTextureCandidates(kind, textures, textureFallbacks)) {
        const tex = await loadTexture(url, srgb);
        if (tex) return tex;
      }
      return null;
    };
    let cancelLazyLoad: (() => void) | null = null;
    // 首帧就绪（4c 追加④）：日间贴图上屏的首帧后通知父组件撤掉骨架；
    // dayAttempted 是贴图全失败时的兜底（日间加载尝试结束后也通知，不永久留骨架）。
    // 声明须在贴图加载 IIFE 之前（IIFE 内赋值，TS 禁止先用后声明）。
    let readyFired = false;
    let dayAttempted = false;
    void (async () => {
      // 1. 日间 512 预览先绘占位（20,066 字节），到手即写 dayMap 首绘。
      const dayPreview = await loadTexture(texturePreviews.day, true);
      if (disposed) return;
      if (dayPreview) {
        earthUniforms.dayMap.value = dayPreview;
        earthUniforms.hasDay.value = 1;
      }
      // 2. 日间全尺寸 WebP 到位后替换预览；WebP 失败回退原 JPG。
      const day = await loadTextureWithFallback("day", true);
      if (disposed) return;
      if (day) {
        earthUniforms.dayMap.value = day;
        earthUniforms.hasDay.value = 1;
      }
      // 日间加载尝试结束（成败都算）：首帧就绪的兜底条件，见主循环。
      dayAttempted = true;
      // 3. 其余四张真懒加载：首绘后 requestIdleCallback 分批逐张拉（云层最后），不用 Promise.all 齐发。
      const applyLazy = (kind: GlobeTextureKind, tex: THREE.Texture) => {
        if (kind === "night") {
          earthUniforms.nightMap.value = tex;
          earthUniforms.hasNight.value = 1;
        } else if (kind === "water") {
          earthUniforms.waterMap.value = tex;
          earthUniforms.hasWater.value = 1;
        } else if (kind === "clouds") {
          cloudMaterial.map = tex;
          cloudMaterial.needsUpdate = true;
        } else {
          earthUniforms.normalMap.value = tex;
          earthUniforms.hasNormal.value = 1;
        }
      };
      cancelLazyLoad = loadGlobeTexturesLazily(
        GLOBE_LAZY_TEXTURE_ORDER,
        async (kind) => {
          if (disposed) return;
          const tex = await loadTextureWithFallback(kind, kind === "night" || kind === "clouds");
          if (disposed || !tex) return;
          applyLazy(kind, tex);
        },
        scheduleIdleTask,
      );
    })();

    /* ---------------- 国界数据：TopoJSON 转 GeoJSON，单一 LineSegments ---------------- */
    void (async () => {
      try {
        const res = await fetch(topojsonUrl);
        if (!res.ok || disposed) return;
        const topology = (await res.json()) as Parameters<typeof topojsonToCountries>[0];
        const list = topojsonToCountries(topology);
        if (disposed) return;
        const positions = borderLinePositions(list, GLOBE_EARTH_RADIUS * 1.001);
        const geo = track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const mat = track(
          new THREE.LineBasicMaterial({ color: BORDER_COLOR, transparent: true, opacity: BORDER_OPACITY }),
        );
        borderSegments = new THREE.LineSegments(geo, mat);
        borderGroup.add(borderSegments);
        setCountries(list);
      } catch {
        // 国界加载失败：地球照常渲染，不全站报错。
      }
    })();

    /* ---------------- 相机适配（polish-1）：宽高比适配取景，只容纳有成员的最外层轨道 ---------------- */
    const fitDistance = (maxRadius: number) =>
      globeFitDistance(
        maxRadius,
        (container.clientWidth || 1) / (container.clientHeight || 1),
        camera.fov,
      );
    const state = {
      elapsed: 0,
      /** 星空闪烁独立时钟（D-4-08）：自转冻结时照常推进，不随 elapsed 冻结。 */
      starTime: 0,
      viewDistance: fitDistance(maxPopulatedRadius),
      viewDir,
      /** polish-4 缩放（D-4-01/02）：目标值由滚轮/捏合/双击改，当前值每帧指数趋近目标值。 */
      zoomTarget: 1,
      zoomCurrent: 1,
      /** 最近一次用户旋转交互（拖动/捏合/惯性）的 performance.now()；静置约 3 秒后恢复自转。 */
      lastInteractionAt: Number.NEGATIVE_INFINITY,
      visible: true,
      inView: true,
      raf: 0,
      disposed: false,
    };
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    /* ---------------- 交互：拖拽旋转 / 固定镜头拖拽旋转 / 点选（照搬太阳系） ---------------- */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragStart: { x: number; y: number } | null = null;
    let dragged = false;
    let lastX = 0;
    let lastY = 0;
    // polish-4 多指与惯性状态（D-4-04/05/06/07）：pointers 跟踪全部按下指针；
    // pinchStart 为双指捏合/滚转基线；velY/velX 为拖拽余速（松手惯性用）；
    // pendingTapTimer 延迟点选以区分双击。
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchStart: { dist: number; angle: number; zoomTarget: number } | null = null;
    let velY = 0;
    let velX = 0;
    let lastMoveAt = 0;
    let inertiaActive = false;
    let lastTapAt: number | null = null;
    let pendingTapTimer: ReturnType<typeof setTimeout> | null = null;
    // 滚轮手势模式（4e）：同一手势内锁定，由第一 tick 落点决定；指针移动即新手势。
    let wheelMode: GlobeWheelMode | null = null;
    let lastWheelAt = 0;
    let lastScrollY = window.scrollY;
    let lastWheelX = 0;
    let lastWheelY = 0;
    const clearPendingTap = () => {
      if (pendingTapTimer !== null) {
        clearTimeout(pendingTapTimer);
        pendingTapTimer = null;
      }
    };
    // 悬停去重：同一命中对象只回调一次，移出/换对象才再回调。
    let lastHoverKey: string | null = null;
    const emitHover = (hit: { kind: string; slug?: string; iso2?: string } | null, e: PointerEvent) => {
      const live = liveRef.current;
      if (!live.onHoverObject) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const key = hit ? `${hit.kind}:${hit.slug ?? hit.iso2 ?? ""}` : null;
      if (key === lastHoverKey) return;
      lastHoverKey = key;
      if (!hit) {
        live.onHoverObject(null);
        return;
      }
      if (hit.kind === "platform" || hit.kind === "starlink" || hit.kind === "meteor") {
        live.onHoverObject({ kind: hit.kind, slug: hit.slug, x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else if (hit.kind === "country" && hit.iso2) {
        live.onHoverObject({ kind: "country", iso2: hit.iso2, x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        live.onHoverObject(null);
      }
    };
    const tmpPoint = new THREE.Vector3();
    // raycast 顺序：流星 > 星链 > 卫星 > 地球。
    const pick = (e: PointerEvent): { kind: string; slug?: string; iso2?: string } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meteorHits = raycaster.intersectObjects(meteorGroup.children, true);
      if (meteorHits.length > 0) {
        const data = (meteorHits[0].object.userData ?? {}) as { meteorId?: string };
        if (typeof data.meteorId === "string") return { kind: "meteor", slug: data.meteorId };
      }
      const starlinkHits = raycaster.intersectObjects(starlinkGroup.children, true);
      if (starlinkHits.length > 0) {
        const data = (starlinkHits[0].object.userData ?? {}) as { slug?: string };
        if (typeof data.slug === "string") return { kind: "starlink", slug: data.slug };
      }
      const satelliteHits = raycaster.intersectObjects(clickable, false);
      for (const hit of satelliteHits) {
        const data = (hit.object.userData ?? {}) as { kind?: string; slug?: string };
        if (data.kind === "platform" && typeof data.slug === "string") {
          return { kind: "platform", slug: data.slug };
        }
        if (data.kind === "earth") break;
      }
      const earthHits = raycaster.intersectObject(earthMesh, false);
      if (earthHits.length > 0) {
        const local = earthMesh.worldToLocal(tmpPoint.copy(earthHits[0].point));
        const { lat, lon } = vec3ToLatLon(local.x, local.y, local.z);
        const country = countriesRef.current ? findCountry(countriesRef.current, lat, lon) : null;
        if (country?.iso2) return { kind: "country", iso2: country.iso2 };
      }
      return null;
    };
    // 点选回调（polish-4：由 pointerup 经 250ms 延迟或双击即时调用；选中永不改 zoomTarget）。
    const fireSelect = (e: PointerEvent) => {
      const hit = pick(e);
      if (!hit) return;
      const live = liveRef.current;
      if (hit.kind === "platform" && hit.slug) live.onSelectPlatform?.(hit.slug);
      else if (hit.kind === "country" && hit.iso2) live.onSelectCountry?.(hit.iso2);
      else if (hit.kind === "meteor" && hit.slug) live.onSelectMeteor?.(hit.slug);
      else if (hit.kind === "starlink" && hit.slug) live.onSelectStarlink?.(hit.slug);
    };
    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // 第二指落下：结束单指拖拽，进入捏合/滚转；待定的点选取消（双指不是点选）。
        clearPendingTap();
        dragStart = null;
        pinchStart = null;
        inertiaActive = false;
        velY = 0;
        velX = 0;
        return;
      }
      if (pointers.size > 2) return;
      dragStart = { x: e.clientX, y: e.clientY };
      dragged = false;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = 0;
      velX = 0;
      inertiaActive = false;
      lastMoveAt = performance.now();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // 双指：捏合（距离比值驱动缩放）+ 滚转（twist 角绕视线轴）可同时进行，互不冲突。
        const pts = [...pointers.values()];
        const a = pts[0];
        const b = pts[1];
        if (!a || !b) return;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        if (!pinchStart) {
          pinchStart = { dist, angle, zoomTarget: state.zoomTarget };
          dragged = true;
          return;
        }
        const bounds = globeZoomBounds(fitDistance(maxPopulatedRadius), camera.aspect, camera.fov);
        state.zoomTarget = clampZoomFactor(
          globePinchZoomFactor(pinchStart.zoomTarget, pinchStart.dist, dist),
          bounds,
        );
        const twist = globeTwistDelta(pinchStart.angle, angle);
        // 滚转手性（polish-4-twist，4d FAIL 回归）：指针角 atan2 用 y 向下屏幕坐标，
        // 顺时针手指得正角；rotateOnWorldAxis 绕朝向相机的视线轴正角在屏幕上呈逆时针，
        // 故取反，地球才跟手指同向转。
        if (twist !== 0) applyViewRoll(rollGroup, -twist);
        pinchStart.angle = angle;
        dragged = true;
        state.lastInteractionAt = performance.now();
        return;
      }
      if (!dragStart) {
        const hit = pick(e);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
        emitHover(hit, e);
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.abs(e.clientX - dragStart.x) + Math.abs(e.clientY - dragStart.y) > 6) {
        dragged = true;
        clearPendingTap();
      }
      // polish-4c：画布上单指拖动一律旋转地球（主会话 2026-12-05 定夺）；旧规则
      // |dx| < |dy|*1.2 时纵向滑动交给页面滚动已删（4b §6.1.1：纵向/≥40° 斜向被吞）。
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastMoveAt) / 1000, 0.008), 0.1);
      lastMoveAt = now;
      const dRotY = dx * 0.005;
      const dRotX = dy * 0.002;
      worldGroup.rotation.y += dRotY;
      worldGroup.rotation.x = clamp(worldGroup.rotation.x + dRotX, -0.55, 0.55);
      // 余速：指数平滑估计抬起时角速度，供松手惯性用。
      velY = velY * 0.7 + (dRotY / dt) * 0.3;
      velX = velX * 0.7 + (dRotX / dt) * 0.3;
      state.lastInteractionAt = now;
    };
    const onPointerUp = (e: PointerEvent) => {
      const wasPinch = pointers.size === 2;
      // 先算抬起后剩余指针数（delete 本身不改变 TS 对 Map.size 的窄化，故先取数）。
      const remainingAfterUp = pointers.size - 1;
      pointers.delete(e.pointerId);
      if (wasPinch) {
        pinchStart = null;
        if (remainingAfterUp === 1) {
          // 双指剩单指：转为单指拖拽（不触发点选）。
          const rest = [...pointers.values()][0];
          if (!rest) {
            dragStart = null;
            state.lastInteractionAt = performance.now();
            return;
          }
          dragStart = { x: rest.x, y: rest.y };
          dragged = true;
          lastX = rest.x;
          lastY = rest.y;
          lastMoveAt = performance.now();
        } else {
          dragStart = null;
        }
        state.lastInteractionAt = performance.now();
        return;
      }
      if (pointers.size > 0) {
        dragStart = null;
        return;
      }
      if (dragStart && !dragged) {
        const now = performance.now();
        const hit = pick(e);
        if (isDoubleTap(now, lastTapAt)) {
          // 双击恒缩放（polish-4c 追加修复，2026-12-05）：无论命中与否都切换缩放档；
          // 单击仍走 250ms 延迟点选。旧 D-4-05“落在可选中对象上只走点选”已废——
          // 地球中心几乎恒命中国家，双击地球永不缩放（#13 生产复验：390px 双击中心
          // 直径不变，changedFrac 0.0481 仅自转漂移；捏合缩放已通，缩放机本身无问题）。
          lastTapAt = null;
          clearPendingTap();
          const bounds = globeZoomBounds(fitDistance(maxPopulatedRadius), camera.aspect, camera.fov);
          state.zoomTarget = clampZoomFactor(
            state.zoomTarget > 0.85 ? GLOBE_DOUBLE_TAP_ZOOM_FACTOR : 1,
            bounds,
          );
        } else {
          // 疑似单击：延迟 250ms 再发点选，等第二击落下以区分双击；无命中则不发回调。
          lastTapAt = now;
          if (hit) {
            clearPendingTap();
            pendingTapTimer = setTimeout(() => {
              pendingTapTimer = null;
              fireSelect(e);
            }, GLOBE_TAP_DELAY_MS);
          }
        }
      } else if (dragStart && dragged) {
        // 松手惯性：余速足够才滑行。
        if (Math.abs(velY) > GLOBE_INERTIA_STOP_SPEED || Math.abs(velX) > GLOBE_INERTIA_STOP_SPEED) {
          inertiaActive = true;
        }
        state.lastInteractionAt = performance.now();
      }
      dragStart = null;
    };
    const onPointerCancel = (e: PointerEvent) => {
      // pointercancel（如手势中断、系统接管）等情况：清掉该指针，不触发点选/惯性。
      // polish-4c 起 touch-action 为 none，纵向滑动不再被浏览器接管滚页面。
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStart = null;
      if (pointers.size === 0) dragStart = null;
    };
    const onPointerLeave = () => {
      lastHoverKey = null;
      liveRef.current.onHoverObject?.(null);
      // 鼠标拖出画布：按松手处理（余速足够则惯性滑行），避免 dragStart 残留冻结自转。
      if (dragStart && dragged) {
        if (Math.abs(velY) > GLOBE_INERTIA_STOP_SPEED || Math.abs(velX) > GLOBE_INERTIA_STOP_SPEED) {
          inertiaActive = true;
        }
        state.lastInteractionAt = performance.now();
      }
      dragStart = null;
      pointers.clear();
      pinchStart = null;
    };
    // 桌面滚轮缩放（D-4-03）：canvas 上监听 { passive: false } + preventDefault，
    // deltaY 指数映射到 zoomFactor 目标值（下滚拉远、上滚拉近）。
    // 4e 修复（手势模式锁定 + 只认圆盘内落点）：
    // (a) 落点在圆盘（大气罩 + 10% 宽容）外时直接放行，页面照常滚动；
    // (b) 同一手势内模式锁定，由第一 tick 的落点决定：页面滚动时画布滑到指针下方，
    //     若每 tick 都按落点重判，滚页面手势中途会翻成缩放（zoomTarget 粘住不恢复，
    //     live 复验 265px→170px，滚回顶部也不恢复，只能 Reset）。
    //     锁定三信号（globeWheelGestureMode）：指针没动 + 页面自上一 tick 起滚过 +
    //     间隔 ≤10 秒 → 保持滚页面。时间阈值取 10 秒而非 500ms：慢渲染下 tick 间隔
    //     可达 5.8 秒（probe-4e-t2c），500ms 必误判；指针移动（切缩放意图）与页
    //     面滚不动（顶/底）时按落点重判，兜住 10 秒窗口。已知局限：滚页面手势结束
    //     后 10 秒内、指针不动、页面又被键盘等方式滚过，再在圆盘上滚轮会先滚一次
    //     页面（随后按落点重判为缩放）；实测中用户切缩放总会移鼠标，影响极小。
    // 圆盘上滚轮仍缩放（4a 功能保留）；圆盘上滚轮不滚页面（D-4-03 已知代价，范围
    // 由整画布收窄到圆盘）。
    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      const rect = renderer.domElement.getBoundingClientRect();
      const discR =
        globeDiscScreenRadius(
          rect.height,
          state.viewDistance,
          camera.fov,
          GLOBE_ATMOSPHERE_RADIUS,
        ) * 1.1;
      const overDisc =
        discR > 0 &&
        Math.hypot(
          e.clientX - rect.left - rect.width / 2,
          e.clientY - rect.top - rect.height / 2,
        ) <= discR;
      const gapMs = wheelMode === null ? 0 : now - lastWheelAt;
      const scrollMoved = window.scrollY !== lastScrollY;
      const moved =
        wheelMode !== null &&
        Math.hypot(e.clientX - lastWheelX, e.clientY - lastWheelY) > 4;
      lastWheelAt = now;
      lastScrollY = window.scrollY;
      lastWheelX = e.clientX;
      lastWheelY = e.clientY;
      wheelMode = globeWheelGestureMode(wheelMode, gapMs, scrollMoved, moved, overDisc);
      if (wheelMode === "scroll") return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const bounds = globeZoomBounds(fitDistance(maxPopulatedRadius), camera.aspect, camera.fov);
      state.zoomTarget = clampZoomFactor(state.zoomTarget * Math.exp(delta * 0.0012), bounds);
    };
    const el = renderer.domElement;
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerCancel);
    el.addEventListener("pointerleave", onPointerLeave);
    el.addEventListener("wheel", onWheel, { passive: false });

    const onVisibility = () => {
      state.visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      state.inView = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    /* ---------------- 主循环 ---------------- */
    const clock = new THREE.Clock();
    const animate = () => {
      if (state.disposed) return;
      state.raf = requestAnimationFrame(animate);
      if (!state.visible || !state.inView) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const live = liveRef.current;
      const nowMs = performance.now();
      // 惯性滑行（D-4-07）：松手后按抬起时余速在 worldGroup 上指数衰减滑行，与自转不冲突。
      if (inertiaActive && !dragStart && pointers.size === 0) {
        const stepY = globeInertiaStep(velY, dt);
        const stepX = globeInertiaStep(velX, dt);
        worldGroup.rotation.y += stepY.delta;
        worldGroup.rotation.x = clamp(worldGroup.rotation.x + stepX.delta, -0.55, 0.55);
        velY = stepY.velocity;
        velX = stepX.velocity;
        state.lastInteractionAt = nowMs;
        if (Math.abs(velY) < GLOBE_INERTIA_STOP_SPEED && Math.abs(velX) < GLOBE_INERTIA_STOP_SPEED) {
          inertiaActive = false;
          velY = 0;
          velX = 0;
        }
      }
      // 拖动/惯性期间冻结自转 elapsed 推进，静置约 3 秒后恢复；转速与绝对时间驱动不动。
      // 星空闪烁用独立时钟 starTime，不随自转冻结而冻结（D-4-08）。
      const interacting =
        dragStart !== null ||
        pointers.size === 2 ||
        inertiaActive ||
        nowMs - state.lastInteractionAt < GLOBE_SPIN_RESUME_DELAY_MS;
      if (!reducedMotion && !live.paused) {
        state.starTime += dt;
        if (!interacting) state.elapsed += dt;
      }

      // 太阳方向：prop 覆盖优先，否则按当前 UTC 时间算直射点。
      const sun = live.sunDirectionProp ?? sunDirection(new Date());
      earthUniforms.sunDirection.value.set(sun.x, sun.y, sun.z);
      sunLight.position.set(sun.x * 100, sun.y * 100, sun.z * 100);

      if (!reducedMotion && !live.paused) {
        // 绝对时间驱动，避免帧率波动累积误差；云层差速自转更容易被肉眼识别。
        spinGroup.rotation.y = (state.elapsed * EARTH_ROT_SPEED) % (Math.PI * 2);
        cloudSpinGroup.rotation.y = (state.elapsed * CLOUD_ROT_SPEED) % (Math.PI * 2);
        // 轨道公转：speed 为弧度/帧 @60fps，换算为弧度/秒。
        for (const orbit of orbits) {
          orbit.angleOffset += orbit.layer.speed * 60 * dt;
          for (const { pivot } of orbit.members) {
            const base = (pivot.userData.baseAngle as number) ?? 0;
            const angle = base + orbit.angleOffset;
            pivot.position.set(
              orbit.layer.radius * Math.cos(angle),
              0,
              orbit.layer.radius * Math.sin(angle),
            );
          }
        }
      }

      // 用户主动缩放（polish-4，D-4-01/02）：镜头距离 = fitDistance × zoomFactor，
      // 当前值每帧向目标值指数趋近；选中平台永不改 zoomTarget，故选中不推镜头。
      // 滚轮在画布上不再滚页面（D-4-03 已知代价，画布外仍可滚页面）。
      const zoomBounds = globeZoomBounds(fitDistance(maxPopulatedRadius), camera.aspect, camera.fov);
      state.zoomTarget = clampZoomFactor(state.zoomTarget, zoomBounds);
      state.zoomCurrent = dampZoomFactor(state.zoomCurrent, state.zoomTarget, dt);
      state.viewDistance = fitDistance(maxPopulatedRadius) * state.zoomCurrent;
      camera.position.copy(state.viewDir).multiplyScalar(state.viewDistance);
      camera.lookAt(0, 0, 0);
      for (const material of starMaterials) material.uniforms.uTime.value = state.starTime;
      renderer.render(scene, camera);
      // 首帧就绪（4c 追加④）：日间贴图已上屏（或日间加载已尝试完）即通知一次。
      if (!readyFired && (earthUniforms.hasDay.value === 1 || dayAttempted)) {
        readyFired = true;
        live.onReady?.();
      }
    };
    if (reducedMotion) {
      // 只渲染一帧静态画面。
      animate();
      cancelAnimationFrame(state.raf);
    } else {
      state.raf = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      state.disposed = true;
      cancelLazyLoad?.();
      cancelAnimationFrame(state.raf);
      resizeObserver.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerCancel);
      el.removeEventListener("pointerleave", onPointerLeave);
      el.removeEventListener("wheel", onWheel);
      clearPendingTap();
      if (highlightSegments) {
        highlightSegments.geometry.dispose();
        (highlightSegments.material as THREE.Material).dispose();
      }
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // 忽略重复释放。
        }
      }
      renderer.dispose();
      if (extrasGroupRef) extrasGroupRef.current = null;
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // layers 只在挂载时传入（父组件在取数完成后才挂载舞台）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" aria-hidden="true" />;
}

