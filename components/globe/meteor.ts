/**
 * 地球仪交互 lane 纯函数：流星双引擎（G13）计时与轮播逻辑。
 * 无 DOM / three / React 依赖，可由 vitest 直接单测。
 *
 * 两组独立计时器：赌场组每 30 秒一颗，按 14 家顺序轮播；
 * 亚洲组每 90 秒一颗，徽章用 Top-5 亚洲赌场文章黑金封面。
 * 两段点击：一点停驻 + 金色锁定环 + DOM 浮层提示，二点站内跳转
 * 并 POST /api/track/click（赌场组），跳转后流星清除，不续飞。
 * 冻结（暂停 / 切后台 / 离开视口）期间计时器暂停，不叠加发射。
 */

/** 赌场组发射间隔（毫秒）。 */
export const CASINO_METEOR_CADENCE_MS = 30_000;
/** 亚洲组发射间隔（毫秒）。 */
export const ASIAN_METEOR_CADENCE_MS = 90_000;
/** 手动“发射流星”按钮冷却（毫秒）。 */
export const METEOR_MANUAL_COOLDOWN_MS = 10_000;
/** 手动发射被同组在飞流星拒绝时，按钮显示“飞行中，稍后再试”的时长（毫秒）。 */
export const METEOR_MANUAL_BUSY_MS = 2_000;
/** 单颗流星飞行时长（毫秒，基准时长；实际每颗按独立速度因子缩放，位置再经缓动映射）。 */
export const METEOR_FLIGHT_MS = 5_200;
/** 每颗流星独立速度因子范围：飞行时长 = METEOR_FLIGHT_MS / speedFactor。 */
export const METEOR_SPEED_FACTOR_MIN = 0.8;
export const METEOR_SPEED_FACTOR_MAX = 1.25;

/** 每颗流星独立速度因子（0.8–1.25 均匀随机；可注 random 供测试确定性取数）。 */
export function meteorSpeedFactor(random: () => number = Math.random): number {
  const r = Math.min(1, Math.max(0, random()));
  return METEOR_SPEED_FACTOR_MIN + r * (METEOR_SPEED_FACTOR_MAX - METEOR_SPEED_FACTOR_MIN);
}

/**
 * 飞行进度缓动（easeInOutCubic）：先加速后减速，位置按缓动后进度取，
 * 避免线性匀速的机械感。progress 本身仍线性推进（满 1 即结束）。
 */
export function easeMeteorProgress(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}
/** 流星组类型。 */
export type MeteorKind = "casino" | "asian";

/** 亚洲组目标文章 slug。 */
export const ASIAN_ARTICLE_SLUG = "top-5-asian-online-casinos-2026";
/** 亚洲组目标文章站内路径。 */
export function asianArticlePath(locale: string): string {
  return `/${locale}/articles/${ASIAN_ARTICLE_SLUG}`;
}

/** 赌场组轮播：上一颗下标 → 下一颗下标（14 家顺序循环）。 */
export function nextCasinoIndex(prev: number, total: number = 14): number {
  if (!Number.isFinite(prev) || prev < 0) return 0;
  return (Math.floor(prev) + 1) % Math.max(1, total);
}

/** 流星飞行起点 / 终点（世界坐标，相机前方空间，原型口径）。 */
export const METEOR_START = { x: 11.5, y: 4.8, z: 20 };
export const METEOR_END = { x: -11.5, y: -3.6, z: 20 };

/** 飞行进度 t（0–1）→ 位置（起点→终点线性插值）。起止点可传缩放后的路径，
 * 不传时沿用旧版固定起止点（与旧测试兼容）。 */
export function meteorPositionAt(
  t: number,
  start: { x: number; y: number; z: number } = METEOR_START,
  end: { x: number; y: number; z: number } = METEOR_END,
): { x: number; y: number; z: number } {
  const k = Math.min(1, Math.max(0, t));
  return {
    x: start.x + (end.x - start.x) * k,
    y: start.y + (end.y - start.y) * k,
    z: start.z + (end.z - start.z) * k,
  };
}

/**
 * 流星路径随取景缩放（polish-2a，修 F-6b-1 真回归）。
 * 根因：polish-1 把相机距离从 56.46 拉近到约 27.69（桌面），而 METEOR_START/END
 * 是按旧距离 56.46 取景时框定的固定世界坐标；相机拉近后整条路径投影到画布之外
 * （新取景下投影 y 为 977-1339，画布底边 816）。
 * 修法：起止点按当前 fitDistance 缩放。相机距离与路径点同比例缩放时，投影方向
 * 不变（相似变换），新取景下的 NDC 与旧取景下逐点相等，故桌面复现 lane 6 全通
 * 的旧投影；窄屏（390px，fitDistance 约 46）下终点 NDC x 会贴到 -0.99，另加
 * NDC 0.85 钳制（等比收小整条路径），保证整条路径含徽章精灵都在视口内。
 * 相机模型须与 GlobeStage.tsx 的 state 保持一致：视线方向 (0.32, 0.42, 0.84)，
 * 视场角 42 度，目标原点；任一改动须同步改这里与探针投影模型。
 */

/** 旧取景距离：METEOR_START/END 取景框定时的相机距离（旧式 23.4 * 1.9 + 12）。 */
export const METEOR_REFERENCE_DISTANCE = 56.46;
/** 流星路径投影须留在视口内的 NDC 上限（含徽章精灵余量）。 */
export const METEOR_NDC_LIMIT = 0.85;
/** 相机视场角（度，与 GlobeStage.tsx 的 PerspectiveCamera(42) 一致）。 */
export const METEOR_FOV_DEG = 42;
/** 相机视线方向（未归一化，与 GlobeStage.tsx 的 state.viewDir 一致）。 */
export const METEOR_VIEW_DIR = { x: 0.32, y: 0.42, z: 0.84 };

/** 世界点 → 相机空间 NDC（纯函数，复现 lane 6/6b 探针的 project 模型）。 */
export function projectMeteorNdc(
  point: { x: number; y: number; z: number },
  viewDistance: number,
  aspect: number,
): { x: number; y: number; zc: number } {
  const len = Math.hypot(METEOR_VIEW_DIR.x, METEOR_VIEW_DIR.y, METEOR_VIEW_DIR.z);
  const vx = METEOR_VIEW_DIR.x / len;
  const vy = METEOR_VIEW_DIR.y / len;
  const vz = METEOR_VIEW_DIR.z / len;
  // 相机位置 = 视线方向 * 距离；前向 = -视线方向。
  const cx = vx * viewDistance;
  const cy = vy * viewDistance;
  const cz = vz * viewDistance;
  const fx = -vx;
  const fy = -vy;
  const fz = -vz;
  // 右向量 = 前向 x 世界上向量；上向量 = 右向量 x 前向。
  let rx = fy * 0 - fz * 1;
  let ry = fz * 0 - fx * 0;
  let rz = fx * 1 - fy * 0;
  const rl = Math.hypot(rx, ry, rz);
  rx /= rl;
  ry /= rl;
  rz /= rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const dx = point.x - cx;
  const dy = point.y - cy;
  const dz = point.z - cz;
  const zc = dx * fx + dy * fy + dz * fz;
  const xc = dx * rx + dy * ry + dz * rz;
  const yc = dx * ux + dy * uy + dz * uz;
  const tanHalf = Math.tan((METEOR_FOV_DEG / 2) * (Math.PI / 180));
  return { x: xc / (zc * tanHalf * aspect), y: yc / (zc * tanHalf), zc };
}

/** 当前取景距离 → 流星路径起止点（按 fitDistance 缩放 + NDC 钳制）。 */
export function meteorPathForDistance(
  viewDistance: number,
  aspect: number,
): {
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
  scale: number;
} {
  const safeDistance =
    Number.isFinite(viewDistance) && viewDistance > 0
      ? viewDistance
      : METEOR_REFERENCE_DISTANCE;
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1230 / 598;
  let scale = safeDistance / METEOR_REFERENCE_DISTANCE;
  const scaled = (s: number) => ({
    start: { x: METEOR_START.x * s, y: METEOR_START.y * s, z: METEOR_START.z * s },
    end: { x: METEOR_END.x * s, y: METEOR_END.y * s, z: METEOR_END.z * s },
  });
  const outOfView = (s: number): boolean => {
    const p = scaled(s);
    for (const pt of [p.start, p.end]) {
      const ndc = projectMeteorNdc(pt, safeDistance, safeAspect);
      if (!(ndc.zc > 0) || Math.abs(ndc.x) > METEOR_NDC_LIMIT || Math.abs(ndc.y) > METEOR_NDC_LIMIT) {
        return true;
      }
    }
    return false;
  };
  // 窄屏下按 fitDistance 缩放仍可能贴边（如 390px 终点 NDC x -0.99）：等比收小直至入框。
  let guard = 0;
  while (outOfView(scale) && scale > 0.1 && guard < 40) {
    scale *= 0.95;
    guard += 1;
  }
  const p = scaled(scale);
  return { start: p.start, end: p.end, scale };
}

export interface MeteorLaunchCheck {
  /** 距上次同组发射已过毫秒数。 */
  elapsedMs: number;
  /** 本组发射间隔（毫秒）。 */
  cadenceMs: number;
  /** 本组已有流星在飞或已锁定（不叠加发射）。 */
  active: boolean;
  /** 用户点了暂停（冻结）。 */
  paused: boolean;
  /** 页面切后台（document.hidden）。 */
  hidden: boolean;
  /** 舞台离开视口。 */
  inView: boolean;
}

/** 是否应发射下一颗流星（冻结 / 已有在飞 / 未到间隔均不发射）。 */
export function shouldLaunchMeteor(check: MeteorLaunchCheck): boolean {
  if (check.active || check.paused || check.hidden || !check.inView) return false;
  return check.elapsedMs >= check.cadenceMs;
}

/** 手动发射是否在冷却内。 */
export function meteorManualCooling(nowMs: number, lastManualAtMs: number | null): boolean {
  if (lastManualAtMs === null) return false;
  return nowMs - lastManualAtMs < METEOR_MANUAL_COOLDOWN_MS;
}

/** 手动发射冷却剩余毫秒（0 表示可发射）。 */
export function meteorManualCooldownLeftMs(nowMs: number, lastManualAtMs: number | null): number {
  if (lastManualAtMs === null) return 0;
  return Math.max(0, METEOR_MANUAL_COOLDOWN_MS - (nowMs - lastManualAtMs));
}
