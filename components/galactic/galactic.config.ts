/**
 * GALACTIC ATLAS — 银河背景三档强度配置（任务 A）。
 *
 * 规范 §6 / 审计第 6 节：三档 low / med / high，各档定星点数、星云透明度、
 * 旋臂亮度、流星频率、粒子数；切换方式为客户端读查询参数
 * `?galaxy=low|med|high`（staging 预览用），默认 med；三档共用同一套
 * 代码，只换配置。不改服务端、不写 D1。
 *
 * CTO 裁定（2026-12-04）：M10 方案一——银河只做 Hero 环境背景 + 导航
 * 语言，太阳系保留为唯一链详情模块；本配置不含任何链节点数据。
 * M14——分类色与星云色在 app/globals.css @theme 集中定义为 token，
 * 此处 GALAXY_COLORS 与之同值，改动须两边同步
 *（tests/galactic-background.test.ts 断言一致）。
 */

export type GalaxyIntensity = "low" | "med" | "high";

export interface GalaxyTierConfig {
  intensity: GalaxyIntensity;
  /** 远层星点数（小、暗，铺满视野） */
  farStars: number;
  /** 中层星点数（中等亮度） */
  midStars: number;
  /** 近层亮星数（带辉光，装饰性） */
  nearStars: number;
  /** 环境尘埃粒子数（极淡，紫色微光） */
  dust: number;
  /** 星云精灵不透明度（0-1；上限 0.30，保前景文字对比度） */
  nebulaOpacity: number;
  /** 银河核心辉光不透明度（0-1） */
  coreGlowOpacity: number;
  /** 旋臂亮度系数（0-1；内臂亮、外臂淡） */
  armBrightness: number;
  /** 星云精灵数量（沿两条旋臂分布） */
  nebulae: number;
  /** 环境漂移角速度（弧度/秒；整组星海绕视线缓慢旋转） */
  driftSpeed: number;
  /** 亮星闪烁开关（false = 静态，低端档省电） */
  twinkle: boolean;
  /** 像素比上限（低端设备降分辨率） */
  pixelRatioCap: number;
  /** 流星间隔（毫秒；任务 C 保留字段，任务 A 不使用） */
  meteorIntervalMs: number;
}

export const GALAXY_INTENSITY_CONFIG: Record<GalaxyIntensity, GalaxyTierConfig> = {
  low: {
    intensity: "low",
    farStars: 600,
    midStars: 180,
    nearStars: 24,
    dust: 150,
    nebulaOpacity: 0.1,
    coreGlowOpacity: 0.12,
    armBrightness: 0.5,
    nebulae: 3,
    driftSpeed: 0.002,
    twinkle: false,
    pixelRatioCap: 1,
    meteorIntervalMs: 120_000,
  },
  med: {
    intensity: "med",
    farStars: 1400,
    midStars: 450,
    nearStars: 56,
    dust: 400,
    nebulaOpacity: 0.16,
    coreGlowOpacity: 0.2,
    armBrightness: 0.75,
    nebulae: 5,
    driftSpeed: 0.004,
    twinkle: true,
    pixelRatioCap: 1.5,
    meteorIntervalMs: 60_000,
  },
  high: {
    intensity: "high",
    farStars: 2600,
    midStars: 800,
    nearStars: 110,
    dust: 800,
    nebulaOpacity: 0.24,
    coreGlowOpacity: 0.3,
    armBrightness: 1,
    nebulae: 7,
    driftSpeed: 0.007,
    twinkle: true,
    pixelRatioCap: 2,
    meteorIntervalMs: 30_000,
  },
};

/** 默认强度：med（沉浸感与文字可读性的平衡点，待三档实拍对比后由 CTO 定终版）。 */
export const DEFAULT_GALAXY_INTENSITY: GalaxyIntensity = "med";

/**
 * 解析 ?galaxy= 查询参数。非法值、空值、缺省一律回退 med；
 * 大小写不敏感（?galaxy=HIGH 与 ?galaxy=high 等价）。
 */
export function parseGalaxyParam(value: string | null | undefined): GalaxyIntensity {
  const v = value?.trim().toLowerCase();
  if (v === "low" || v === "med" || v === "high") return v;
  return DEFAULT_GALAXY_INTENSITY;
}

export interface GalaxyDeviceEnv {
  /** navigator.deviceMemory（GB，Chrome 系）；未提供视为未知，不降档 */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency（逻辑核数）；未提供视为未知，不降档 */
  hardwareConcurrency?: number;
  /** matchMedia("(prefers-reduced-motion: reduce)") */
  reducedMotion?: boolean;
  /** navigator.connection.saveData（省流量模式） */
  saveData?: boolean;
}

/**
 * 低端自动降档：deviceMemory ≤ 4GB 或 hardwareConcurrency ≤ 2 核或
 * 省流量模式时降一档（high→med、med→low）；low 不再降。
 * 任意一项未知时不因该项降档（不臆测设备性能）。
 * 注：4 核是普通桌面/中端手机的常见配置，不是低端——2026-12-04
 * Playwright 实测：4 核沙箱误触发 ≤4 阈值，med/high 各被降一档，
 * 故核数阈值收紧到 ≤2（双核及以下才算低端）。
 */
export function resolveGalaxyIntensity(
  requested: GalaxyIntensity,
  env: GalaxyDeviceEnv,
): GalaxyIntensity {
  const order: GalaxyIntensity[] = ["low", "med", "high"];
  let idx = order.indexOf(requested);
  if (idx < 0) idx = order.indexOf(DEFAULT_GALAXY_INTENSITY);
  const lowEnd =
    (env.deviceMemory !== undefined && env.deviceMemory <= 4) ||
    (env.hardwareConcurrency !== undefined && env.hardwareConcurrency <= 2) ||
    env.saveData === true;
  if (lowEnd && idx > 0) idx -= 1;
  return order[idx];
}

/** 减弱动效时只渲染一帧静态星图（与 SolarSystemStage 同款纪律）。 */
export function shouldRenderStatic(env: GalaxyDeviceEnv): boolean {
  return env.reducedMotion === true;
}

/**
 * 银河画布色值（十六进制小写，与 app/globals.css @theme 的
 * --color-galaxy-* token 同值；改动须两边同步）。
 * 用途：CEX 蓝 / DEX 紫 / 链生态青绿 / 特殊交互淡金（任务 B/C 导航语言
 * 与交互响应色）+ 星云三色 + 星体高光冰蓝。
 */
export const GALAXY_COLORS = {
  cex: "#3b82f6",
  dex: "#a78bfa",
  eco: "#2dd4bf",
  gold: "#e8c97a",
  nebulaViolet: "#7c5cff",
  nebulaIndigo: "#4a5fd6",
  nebulaBlue: "#3b82c4",
  starIce: "#bfe3ff",
} as const;

/** 星云精灵沿旋臂的颜色循环（紫罗兰 → 靛蓝 → 蓝，与规范 §1 色彩方向一致）。 */
export const NEBULA_ARM_COLORS: readonly string[] = [
  GALAXY_COLORS.nebulaViolet,
  GALAXY_COLORS.nebulaIndigo,
  GALAXY_COLORS.nebulaBlue,
] as const;
