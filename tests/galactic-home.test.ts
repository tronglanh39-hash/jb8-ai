/**
 * GALACTIC ATLAS 任务 D — 首页整合纯逻辑断言。
 *
 * 只测纯逻辑模块 lib/galactic-hero.ts（不挂 WebGL、不碰 DOM）：
 * 移动端强度封顶 + 生效强度解析 + 后台动效开关 + 滚动淡出曲线。
 * 画布挂载本身（GalacticHero.tsx）由 preview 实拍验证
 *（桌面 1440 + 手机 390，截图见检查点）。
 */
import { describe, expect, it } from "vitest";
import {
  GALACTIC_MOBILE_MAX_WIDTH,
  capIntensityForMobile,
  defaultIntensityForViewport,
  heroFadeOpacity,
  isLogoAnimationEnabled,
  resolveHeroIntensity,
} from "@/lib/galactic-hero";

describe("移动端强度封顶", () => {
  it("窄屏 high 封顶为 med", () => {
    expect(capIntensityForMobile("high", 390)).toBe("med");
    expect(capIntensityForMobile("high", GALACTIC_MOBILE_MAX_WIDTH - 1)).toBe("med");
  });

  it("窄屏 low/med 不变", () => {
    expect(capIntensityForMobile("med", 390)).toBe("med");
    expect(capIntensityForMobile("low", 390)).toBe("low");
  });

  it("桌面端三档均不受影响", () => {
    expect(capIntensityForMobile("high", 1440)).toBe("high");
    expect(capIntensityForMobile("med", 1440)).toBe("med");
    expect(capIntensityForMobile("low", 1440)).toBe("low");
    // 断点本身（768）不算窄屏。
    expect(capIntensityForMobile("high", GALACTIC_MOBILE_MAX_WIDTH)).toBe("high");
  });
});

describe("视口默认强度（任务 E 定论：桌面 med / 窄屏 low）", () => {
  it("窄屏默认 low", () => {
    expect(defaultIntensityForViewport(390)).toBe("low");
    expect(defaultIntensityForViewport(GALACTIC_MOBILE_MAX_WIDTH - 1)).toBe("low");
  });

  it("桌面默认 med", () => {
    expect(defaultIntensityForViewport(1440)).toBe("med");
    // 断点本身（768）不算窄屏。
    expect(defaultIntensityForViewport(GALACTIC_MOBILE_MAX_WIDTH)).toBe("med");
  });
});

describe("生效强度解析", () => {
  it("桌面 ?galaxy=high 仍为 high", () => {
    expect(resolveHeroIntensity("?galaxy=high", 1440)).toBe("high");
  });

  it("手机 ?galaxy=high 封顶为 med", () => {
    expect(resolveHeroIntensity("?galaxy=high", 390)).toBe("med");
  });

  it("缺省/非法参数回视口默认：桌面 med", () => {
    expect(resolveHeroIntensity("", 1440)).toBe("med");
    expect(resolveHeroIntensity("?galaxy=bogus", 1440)).toBe("med");
  });

  it("缺省/非法参数回视口默认：窄屏 low", () => {
    expect(resolveHeroIntensity("", 390)).toBe("low");
    expect(resolveHeroIntensity("?galaxy=bogus", 390)).toBe("low");
    expect(resolveHeroIntensity("?foo=bar", 390)).toBe("low");
  });

  it("显式参数优先于视口默认", () => {
    expect(resolveHeroIntensity("?galaxy=low", 1440)).toBe("low");
    expect(resolveHeroIntensity("?galaxy=med", 390)).toBe("med");
  });

  it("参数大小写不敏感", () => {
    expect(resolveHeroIntensity("?galaxy=HIGH", 1440)).toBe("high");
    expect(resolveHeroIntensity("?galaxy=Low", 390)).toBe("low");
  });
});

describe("后台动效开关", () => {
  it("data-logo-animation=off 时星环不触发", () => {
    expect(isLogoAnimationEnabled("off")).toBe(false);
  });

  it("on / 缺失 / 其他值默认开", () => {
    expect(isLogoAnimationEnabled("on")).toBe(true);
    expect(isLogoAnimationEnabled(null)).toBe(true);
    expect(isLogoAnimationEnabled(undefined)).toBe(true);
    expect(isLogoAnimationEnabled("")).toBe(true);
  });
});

describe("滚动淡出曲线", () => {
  it("Hero 顶缘未滚出视口时不透明度为 1", () => {
    expect(heroFadeOpacity(100, 600)).toBe(1);
    expect(heroFadeOpacity(0, 600)).toBe(1);
  });

  it("可见比例一半时不透明度为 0.5", () => {
    expect(heroFadeOpacity(-300, 600)).toBeCloseTo(0.5, 10);
  });

  it("可见比例四分之一时不透明度为 0.25", () => {
    expect(heroFadeOpacity(-450, 600)).toBeCloseTo(0.25, 10);
  });

  it("完全滚出时为 0", () => {
    expect(heroFadeOpacity(-600, 600)).toBe(0);
    expect(heroFadeOpacity(-900, 600)).toBe(0);
  });

  it("退化高度不崩", () => {
    expect(heroFadeOpacity(-10, 0)).toBe(1);
  });
});
