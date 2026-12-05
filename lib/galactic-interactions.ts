/**
 * GALACTIC ATLAS — 流星/粒子/交互纯逻辑（任务 C）。
 *
 * 纯逻辑模块，无 WebGL / DOM / React 依赖（可被 vitest 在 node 环境
 * 直接断言）：流星调度、冷却、并发、飞行数学、拖拽判定、首页判定、
 * 聚拢点位、事件总线（内存内 emitter，不用 window.CustomEvent，
 * 故 node 环境也可测；MeteorEngine 与 InteractionController 同包
 * 共享同一模块实例）。
 *
 * 复用口径（CTO 裁定：不建第三套流星系统）：
 * - 飞行时长 METEOR_DURATION_MS = 1800ms，直接取 @/lib/solar-system
 *   的太阳系常量（每 5 分钟一颗、飞 1.8 秒的计时模型同款）；
 * - 流星间隔取 galactic.config.ts 各档的 meteorIntervalMs
 *   （low 120s / med 60s / high 30s），再加 ±30% 随机抖动；
 * - 手动冷却 10 秒，与地球仪 meteor.ts 的 METEOR_MANUAL_COOLDOWN_MS
 *   同值（两处一致，用户点 Logo / 提交搜索后 10 秒内不再触发新流星）；
 * - 拖拽判定“位移 >6px 判为拖拽”沿用太阳系 onPointerMove 同款阈值。
 *
 * 流星三类（用户规范）：welcome（首次进入一次）、ambient（普通，
 * 受控随机）、galactic（银河，较亮、紫色）、interaction（交互触发，
 * 点 Logo / 提交搜索）。并发上限 1 颗（单精灵复用，太阳系同款）。
 */
import { seededRandom } from "@/lib/galactic";

/** 流星种类。 */
export type GalacticMeteorKind = "welcome" | "ambient" | "galactic" | "interaction";

/** 交互特效种类（事件总线上传递的动作）。 */
export type GalacticEffectKind = "meteor" | "ring" | "gather" | "disperse" | "burst";

/** 交互事件来源（调试与日志用，不做门控）。 */
export type GalacticEffectSource =
  | "welcome"
  | "ambient"
  | "logo"
  | "search-focus"
  | "search-submit"
  | "manual";

/** 事件总线上的交互事件。nx/ny 为相对 galactic 容器的归一化坐标
 *（0=左/顶缘，1=右/底缘；ny 可 <0，表示触发点在容器上方，如页眉 Logo，
 *引擎渲染时把环心钳到容器顶缘内）。 */
export interface GalacticEffectEvent {
  kind: GalacticEffectKind;
  /** 流星种类（kind === "meteor" 时必填）。 */
  meteorKind?: GalacticMeteorKind;
  nx: number;
  ny: number;
  /** 颜色键（ring / burst / gather 时；只取 GALAXY_COLORS 的键）。 */
  colorKey?: "gold" | "starIce" | "dex" | "cex" | "eco";
  source: GalacticEffectSource;
}

/** 手动触发冷却（毫秒）：点 Logo / 提交搜索后 10 秒内不再触发新流星
 *（与地球仪 meteor.ts 的 METEOR_MANUAL_COOLDOWN_MS 同值）。 */
export const GALACTIC_MANUAL_COOLDOWN_MS = 10_000;
/** 首次进入欢迎流星延迟（毫秒）：等 Hero 入场淡入完成后再飞。 */
export const GALACTIC_WELCOME_DELAY_MS = 1_200;
/** 并发上限：同一时刻最多 1 颗流星在飞（单精灵复用，太阳系同款）。 */
export const GALACTIC_MAX_CONCURRENT_METEORS = 1;
/** 环境流星间隔抖动：基础间隔 × [0.7, 1.3]。 */
export const GALACTIC_AMBIENT_JITTER_MIN = 0.7;
export const GALACTIC_AMBIENT_JITTER_MAX = 1.3;
/** 环境流星中银河类的占比（其余为普通类）。 */
export const GALACTIC_GALACTIC_CHANCE = 0.3;
/** 拖拽判定阈值（像素）：|dx|+|dy| > 6 判为拖拽，轻触不触发交互
 *（太阳系 onPointerMove 同款阈值）。 */
export const GALACTIC_DRAG_THRESHOLD_PX = 6;
/** 聚拢粒子数（搜索框聚焦时向搜索框收拢的星点数）。 */
export const GALACTIC_GATHER_PARTICLES = 48;
/** Logo 星环扩散时长（毫秒）。 */
export const GALACTIC_RING_DURATION_MS = 1_100;
/** 搜索提交能量扩散时长（毫秒）。 */
export const GALACTIC_BURST_DURATION_MS = 900;
/** 流星最大不透明度（与太阳系流星同款：sin(πt) × 0.65）。 */
export const GALACTIC_METEOR_MAX_OPACITY = 0.65;
/** Logo 星环最大半径（世界单位；Hero 可见高约 62，约 1/2.4 屏高）。 */
export const GALACTIC_RING_MAX_RADIUS = 26;
/** 搜索能量扩散最大半径（世界单位；比 Logo 环大一圈）。 */
export const GALACTIC_BURST_MAX_RADIUS = 42;
/** 聚拢簇半径（世界单位；星点收拢后围绕搜索框中心的簇半径）。 */
export const GALACTIC_GATHER_CLUSTER_RADIUS = 7;

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** easeOutQuint（太阳系绽放同款缓动：起步快、收尾慢）。 */
export function easeOutQuint(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 5);
}

/** smoothstep（聚拢因子的平滑插值）。 */
export function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/**
 * 环境流星下次间隔：基础间隔 × [0.7, 1.3] 随机抖动
 *（受控随机：同一档位每次间隔不同，但始终落在可预期区间内）。
 */
export function nextAmbientIntervalMs(baseMs: number, rand: () => number): number {
  const jitter =
    GALACTIC_AMBIENT_JITTER_MIN +
    rand() * (GALACTIC_AMBIENT_JITTER_MAX - GALACTIC_AMBIENT_JITTER_MIN);
  return Math.round(baseMs * jitter);
}

/** 环境流星种类抽取：30% 银河类（较亮、紫色），70% 普通类。 */
export function pickAmbientKind(rand: () => number): "ambient" | "galactic" {
  return rand() < GALACTIC_GALACTIC_CHANCE ? "galactic" : "ambient";
}

/** 手动触发是否在冷却内（lastManualAtMs 为 null 表示从未手动触发过）。 */
export function isManualCooling(nowMs: number, lastManualAtMs: number | null): boolean {
  if (lastManualAtMs === null) return false;
  return nowMs - lastManualAtMs < GALACTIC_MANUAL_COOLDOWN_MS;
}

/** 手动触发冷却剩余毫秒（0 表示可触发）。 */
export function manualCooldownLeftMs(nowMs: number, lastManualAtMs: number | null): number {
  if (lastManualAtMs === null) return 0;
  return Math.max(0, GALACTIC_MANUAL_COOLDOWN_MS - (nowMs - lastManualAtMs));
}

export interface MeteorLaunchCheck {
  /** 距上次发射已过毫秒数。 */
  elapsedMs: number;
  /** 本次发射间隔（毫秒）。 */
  cadenceMs: number;
  /** 已有流星在飞（不叠加发射，并发上限 1）。 */
  active: boolean;
  /** 用户点了暂停（冻结）。 */
  paused: boolean;
  /** 页面切后台（document.hidden）。 */
  hidden: boolean;
  /** 舞台离开视口。 */
  inView: boolean;
}

/** 是否应发射下一颗流星（冻结 / 已有在飞 / 未到间隔均不发射；
 *与地球仪 meteor.ts 的 shouldLaunchMeteor 同款判定形状）。 */
export function shouldLaunchMeteor(check: MeteorLaunchCheck): boolean {
  if (check.active || check.paused || check.hidden || !check.inView) return false;
  return check.elapsedMs >= check.cadenceMs;
}

/** 飞行进度 t（0–1）→ 位置（起点→终点线性插值，太阳系同款）。 */
export function meteorPositionAt(
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const k = clamp01(t);
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** 飞行进度 t → 不透明度（两端淡入淡出，峰值 0.65，太阳系同款）。 */
export function meteorOpacityAt(t: number): number {
  return Math.sin(Math.PI * clamp01(t)) * GALACTIC_METEOR_MAX_OPACITY;
}

/** 飞行方向角（弧度）：流星精灵的旋转角（太阳系同款 atan2）。 */
export function meteorRotationAt(
  from: { x: number; y: number },
  to: { x: number; y: number },
): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/**
 * 是否首页路径：`/` 或单段 locale 根路径（/en、/zh-CN……）；
 * 其它路径（/en/explorer、/en/galaxy-preview 等）一律不是首页。
 * M9：Logo 星环只在首页生效，判断就用这个函数。
 */
export function isHomePath(pathname: string): boolean {
  const clean = pathname.split(/[?#]/)[0];
  const parts = clean.split("/").filter(Boolean);
  if (parts.length === 0) return true;
  if (parts.length === 1) return /^[a-z]{2}(-[A-Z]{2})?$/.test(parts[0]);
  return false;
}

/** 位移是否算轻触（未拖拽）：|dx|+|dy| ≤ 6px（太阳系同款阈值）。 */
export function isTapDisplacement(dx: number, dy: number): boolean {
  return Math.abs(dx) + Math.abs(dy) <= GALACTIC_DRAG_THRESHOLD_PX;
}

export interface MeteorEndpoints {
  from: { nx: number; ny: number };
  to: { nx: number; ny: number };
}

/**
 * 流星飞行起止点（归一化容器坐标）：对角斜飞，自上而下。
 * - ambient / galactic / welcome：起点在顶部边缘带随机取，终点在底部；
 * - interaction：起点在触发点附近（Logo / 搜索框，钳到顶部边缘带），
 *   终点斜向下方（随机左右）。
 * 随机源由调用方传入（引擎用 Math.random，测试用种子伪随机）。
 */
export function meteorEndpoints(
  kind: GalacticMeteorKind,
  rand: () => number,
  origin?: { nx: number; ny: number },
): MeteorEndpoints {
  const side = rand() < 0.5 ? -1 : 1;
  if (kind === "interaction" && origin) {
    const startNx = clamp(origin.nx, 0.05, 0.95);
    const startNy = clamp(origin.ny, -0.02, 0.1);
    return {
      from: { nx: startNx, ny: startNy },
      to: {
        nx: clamp(startNx + side * (0.35 + rand() * 0.3), -0.1, 1.1),
        ny: 0.75 + rand() * 0.3,
      },
    };
  }
  const startNx = 0.1 + rand() * 0.8;
  const startNy = -0.05 + rand() * 0.15;
  return {
    from: { nx: startNx, ny: startNy },
    to: {
      nx: clamp(startNx + side * (0.3 + rand() * 0.35), -0.1, 1.1),
      ny: 0.8 + rand() * 0.25,
    },
  };
}

/** 星环扩散进度 t → 不透明度（线性淡出，峰值 0.55）。 */
export function ringOpacityAt(t: number): number {
  return (1 - clamp01(t)) * 0.55;
}

/** 星环扩散进度 t → 半径（easeOutQuint 起步快、收尾慢）。 */
export function ringRadiusAt(t: number, maxRadius: number): number {
  return Math.max(0.05, easeOutQuint(t) * maxRadius);
}

export interface GatherPoint {
  /** 分散态归宿（归一化容器坐标，种子定死，刷新不跳变）。 */
  home: { nx: number; ny: number };
  /** 聚拢态偏移（单位圆盘内，乘簇半径后加到目标点上）。 */
  offset: { dx: number; dy: number };
}

/**
 * 聚拢点位（种子伪随机，同一 seed 每次调用完全相同）：
 * home 散布全容器（ny 避开顶/底缘），offset 落在单位圆盘内。
 */
export function gatherPointPositions(count: number, seed: number): GatherPoint[] {
  const rand = seededRandom(seed);
  const out: GatherPoint[] = [];
  for (let i = 0; i < count; i++) {
    const home = { nx: 0.03 + rand() * 0.94, ny: 0.05 + rand() * 0.9 };
    // 单位圆盘内均匀取点（开方修正半径分布）。
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    out.push({ home, offset: { dx: Math.cos(a) * r, dy: Math.sin(a) * r } });
  }
  return out;
}

/* ---------------- 事件总线（内存内 emitter） ---------------- */

/**
 * 交互事件总线：InteractionController 发、MeteorEngine 收。
 * 内存内 Set 实现，不用 window.CustomEvent——vitest node 环境
 * 也可直接断言订阅/派发/退订；两组件同包共享同一模块实例，
 * Task D 接线时只要同挂 HeroVisual 容器内即互通。
 */
export type GalacticEffectHandler = (event: GalacticEffectEvent) => void;

const handlers = new Set<GalacticEffectHandler>();

export function onGalacticEffect(handler: GalacticEffectHandler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function dispatchGalacticEffect(event: GalacticEffectEvent): void {
  for (const handler of [...handlers]) handler(event);
}

/** 测试用：清空全部订阅（各用例隔离）。 */
export function clearGalacticEffectHandlers(): void {
  handlers.clear();
}
