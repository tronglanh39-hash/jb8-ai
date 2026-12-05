/**
 * GALACTIC ATLAS — 首页整合纯逻辑（任务 D）。
 *
 * 只含可在 vitest node 环境直测的纯函数（不碰 DOM、不挂 WebGL）：
 * 移动端强度封顶、生效强度解析、后台动效开关判定、滚动淡出曲线。
 * 画布组件本身（GalacticHero.tsx）由 preview 实拍验证。
 */
import type { GalaxyIntensity } from "@/components/galactic/galactic.config";

/** 移动端窄屏阈值（Tailwind md 断点）：视口宽度小于此值视为手机。 */
export const GALACTIC_MOBILE_MAX_WIDTH = 768;

/**
 * 窄屏 high 封顶为 med。
 * high 档在 390px 宽屏上星点过密显吵（任务 A/B 实测结论），
 * low/med 不变；桌面端三档均不受影响（?galaxy=high 仍可验 high）。
 */
export function capIntensityForMobile(
  requested: GalaxyIntensity,
  viewportWidth: number,
): GalaxyIntensity {
  if (viewportWidth < GALACTIC_MOBILE_MAX_WIDTH && requested === "high") {
    return "med";
  }
  return requested;
}

/**
 * 视口默认强度（任务 E 定论）：桌面默认 med，窄屏默认 low。
 * 只在 ?galaxy= 参数缺省/非法时用；显式参数仍以参数为准。
 */
export function defaultIntensityForViewport(viewportWidth: number): GalaxyIntensity {
  return viewportWidth < GALACTIC_MOBILE_MAX_WIDTH ? "low" : "med";
}

/**
 * 解析当前生效强度：显式 ?galaxy= 参数优先，缺省/非法回视口默认
 *（桌面 med / 窄屏 low）→ 移动端封顶（窄屏 high→med）。
 * 低端自动降档不在此做——各画布组件内部 resolveGalaxyIntensity 再做
 *（deviceMemory / 核数 / 省流量），与本函数不重复。
 */
export function resolveHeroIntensity(search: string, viewportWidth: number): GalaxyIntensity {
  const param = new URLSearchParams(search).get("galaxy");
  const v = param?.trim().toLowerCase();
  const explicit: GalaxyIntensity | null =
    v === "low" || v === "med" || v === "high" ? v : null;
  const requested = explicit ?? defaultIntensityForViewport(viewportWidth);
  return capIntensityForMobile(requested, viewportWidth);
}

/**
 * 后台动效开关：布局根节点 data-logo-animation="off" 时 Logo 星环不触发。
 * 属性缺失或其他值默认开（fail open：开关未配置时交互正常生效）。
 */
export function isLogoAnimationEnabled(attrValue: string | null | undefined): boolean {
  return attrValue !== "off";
}

/**
 * 滚动淡出：Hero 顶缘滚出视口顶部后，银河层透明度随 Hero 可见比例
 * 线性降到 0；滚出首屏后各画布自身的 IntersectionObserver 停渲染。
 * rectTop 为 Hero 容器顶缘相对视口顶部的偏移（px），rectHeight 为容器高度。
 */
export function heroFadeOpacity(rectTop: number, rectHeight: number): number {
  if (rectHeight <= 0) return 1;
  if (rectTop >= 0) return 1;
  const visible = (rectTop + rectHeight) / rectHeight;
  if (visible <= 0) return 0;
  if (visible >= 1) return 1;
  return visible;
}
