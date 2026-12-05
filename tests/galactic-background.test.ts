/**
 * GALACTIC ATLAS 任务 A — 银河背景配置与降级断言。
 *
 * 只测纯逻辑模块 galactic.config.ts（不挂 WebGL、不碰 DOM）：
 * 三档配置断言 + 查询参数解析 + 低端自动降档 + 减弱动效静态 +
 * CSS token 同步（GALAXY_COLORS 与 app/globals.css @theme 同值）。
 * 组件本身（GalaxyBackground.tsx）由 cf:preview 三档实拍验证
 *（桌面 1440 + 手机 390，截图见检查点）。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GALAXY_INTENSITY,
  GALAXY_COLORS,
  GALAXY_INTENSITY_CONFIG,
  parseGalaxyParam,
  resolveGalaxyIntensity,
  shouldRenderStatic,
  type GalaxyIntensity,
} from "@/components/galactic/galactic.config";

const TIERS: GalaxyIntensity[] = ["low", "med", "high"];

describe("三档强度配置", () => {
  it("三档齐全，默认 med", () => {
    for (const tier of TIERS) {
      expect(GALAXY_INTENSITY_CONFIG[tier].intensity).toBe(tier);
    }
    expect(DEFAULT_GALAXY_INTENSITY).toBe("med");
  });

  it("星点数 / 尘埃数随强度严格递增", () => {
    const counts = TIERS.map((t) => GALAXY_INTENSITY_CONFIG[t]);
    for (const key of ["farStars", "midStars", "nearStars", "dust"] as const) {
      expect(counts[0][key]).toBeLessThan(counts[1][key]);
      expect(counts[1][key]).toBeLessThan(counts[2][key]);
      expect(counts[0][key]).toBeGreaterThan(0);
    }
  });

  it("星云不透明度随强度递增且上限 0.30（保前景文字对比度）", () => {
    expect(GALAXY_INTENSITY_CONFIG.low.nebulaOpacity).toBeLessThan(
      GALAXY_INTENSITY_CONFIG.med.nebulaOpacity,
    );
    expect(GALAXY_INTENSITY_CONFIG.med.nebulaOpacity).toBeLessThan(
      GALAXY_INTENSITY_CONFIG.high.nebulaOpacity,
    );
    for (const tier of TIERS) {
      const c = GALAXY_INTENSITY_CONFIG[tier];
      expect(c.nebulaOpacity).toBeGreaterThan(0);
      expect(c.nebulaOpacity).toBeLessThanOrEqual(0.3);
      expect(c.coreGlowOpacity).toBeGreaterThan(0);
      expect(c.coreGlowOpacity).toBeLessThanOrEqual(0.3);
      expect(c.armBrightness).toBeGreaterThan(0);
      expect(c.armBrightness).toBeLessThanOrEqual(1);
    }
  });

  it("漂移速度克制（≤0.01 rad/s），像素比上限 ≤2，流星间隔为正", () => {
    for (const tier of TIERS) {
      const c = GALAXY_INTENSITY_CONFIG[tier];
      expect(c.driftSpeed).toBeGreaterThan(0);
      expect(c.driftSpeed).toBeLessThanOrEqual(0.01);
      expect(c.pixelRatioCap).toBeGreaterThanOrEqual(1);
      expect(c.pixelRatioCap).toBeLessThanOrEqual(2);
      expect(c.meteorIntervalMs).toBeGreaterThan(0);
      expect(c.nebulae).toBeGreaterThanOrEqual(3);
    }
    // 低端档不闪烁（省电）；中高档闪烁。
    expect(GALAXY_INTENSITY_CONFIG.low.twinkle).toBe(false);
    expect(GALAXY_INTENSITY_CONFIG.med.twinkle).toBe(true);
    expect(GALAXY_INTENSITY_CONFIG.high.twinkle).toBe(true);
  });
});

describe("?galaxy= 参数解析", () => {
  it("三档直通，大小写不敏感", () => {
    expect(parseGalaxyParam("low")).toBe("low");
    expect(parseGalaxyParam("med")).toBe("med");
    expect(parseGalaxyParam("high")).toBe("high");
    expect(parseGalaxyParam("HIGH")).toBe("high");
    expect(parseGalaxyParam(" Low ")).toBe("low");
  });

  it("非法值 / 空值 / 缺省一律回退 med", () => {
    expect(parseGalaxyParam(null)).toBe("med");
    expect(parseGalaxyParam(undefined)).toBe("med");
    expect(parseGalaxyParam("")).toBe("med");
    expect(parseGalaxyParam("ultra")).toBe("med");
    expect(parseGalaxyParam("0")).toBe("med");
  });
});

describe("低端自动降档", () => {
  it("健康设备不降档", () => {
    expect(resolveGalaxyIntensity("high", { deviceMemory: 8, hardwareConcurrency: 8 })).toBe("high");
    expect(resolveGalaxyIntensity("med", {})).toBe("med");
    expect(resolveGalaxyIntensity("low", { deviceMemory: 16 })).toBe("low");
  });

  it("内存 ≤4GB 或核数 ≤2 或省流量时降一档；4 核不降档", () => {
    expect(resolveGalaxyIntensity("high", { deviceMemory: 4 })).toBe("med");
    expect(resolveGalaxyIntensity("med", { deviceMemory: 2 })).toBe("low");
    expect(resolveGalaxyIntensity("high", { hardwareConcurrency: 4 })).toBe("high");
    expect(resolveGalaxyIntensity("high", { hardwareConcurrency: 2 })).toBe("med");
    expect(resolveGalaxyIntensity("med", { hardwareConcurrency: 2 })).toBe("low");
    expect(resolveGalaxyIntensity("high", { saveData: true })).toBe("med");
  });

  it("low 不再降；未知项不臆测降档", () => {
    expect(resolveGalaxyIntensity("low", { deviceMemory: 1, hardwareConcurrency: 1 })).toBe("low");
    expect(resolveGalaxyIntensity("high", { deviceMemory: undefined })).toBe("high");
    expect(resolveGalaxyIntensity("high", { saveData: false })).toBe("high");
  });
});

describe("减弱动效降级", () => {
  it("prefers-reduced-motion 时只渲染静态帧", () => {
    expect(shouldRenderStatic({ reducedMotion: true })).toBe(true);
    expect(shouldRenderStatic({ reducedMotion: false })).toBe(false);
    expect(shouldRenderStatic({})).toBe(false);
  });
});

describe("CSS token 同步（GALAXY_COLORS 与 globals.css @theme 同值）", () => {
  it("每个色值都在 app/globals.css 里出现", () => {
    const cssPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../app/globals.css",
    );
    const css = readFileSync(cssPath, "utf8");
    const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    for (const [name, hex] of Object.entries(GALAXY_COLORS)) {
      expect(css.toLowerCase()).toContain(hex.toLowerCase());
      expect(css).toContain(`--color-galaxy-${kebab(name)}`);
    }
  });
});
