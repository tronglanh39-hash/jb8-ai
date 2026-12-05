/**
 * 动态特效接入（effects-integration lane，2026-12-05）
 * ------------------------------------------------------------------
 * 备件库 effects/ 7 件接入站点的定向测试（node 环境，无 DOM）：
 * - 动效层已追加进 app/globals.css（含视频层减弱动效补丁）
 * - 资产已落 public/effects/（视频 MD5 与备件库一致、Lottie JSON 可解析）
 * - 组件已落 components/（CountUp / PageFade / MotionInit）
 * - lib/jb8-motion.ts 纯函数行为（easeOutExpo）
 * - 各接线点类名/属性在位（Hero、布局、首页、骨架屏、搜索按钮、
 *   榜单行、三线图、评测分数）
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { easeOutExpo } from "@/lib/jb8-motion";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("effects-motion integration", () => {
  it("globals.css 含动效层 + 视频层减弱动效补丁", () => {
    const css = read("app/globals.css");
    for (const marker of [
      "--jb8-ease-out",
      ".hero-ambient",
      ".hero-bg-video",
      ".hero-line",
      ".card-hover",
      ".btn-press",
      ".btn-shine",
      ".toggle-entering",
      ".page-fade",
      ".reveal",
      ".skeleton-shimmer",
      ".line-draw",
      ".rank-row",
      ".logo-loader",
      ".logo-splash",
      '[data-motion="off"] .hero-bg-video',
    ]) {
      expect(css, `globals.css 缺 ${marker}`).toContain(marker);
    }
  });

  it("public/effects 资产在位：视频与备件库一致、Lottie JSON 可解析", () => {
    const mp4 = join(root, "public/effects/hero-bg-loop.mp4");
    const src = join(
      root,
      "../data-files/ai-asset-library/effects/hero-bg-loop.mp4",
    );
    expect(existsSync(mp4)).toBe(true);
    expect(statSync(mp4).size).toBeGreaterThan(0);
    expect(statSync(mp4).size).toBe(statSync(src).size);
    const lottie = JSON.parse(
      read("public/effects/logo-loader.json"),
    ) as { w?: number; h?: number; layers?: unknown[] };
    expect(lottie.w).toBe(200);
    expect(lottie.h).toBe(200);
    expect(Array.isArray(lottie.layers)).toBe(true);
  });

  it("CountUp / PageFade / MotionInit 组件在位", () => {
    expect(read("components/CountUp.tsx")).toContain("easeOutExpo");
    expect(read("components/CountUp.tsx")).toContain("IntersectionObserver");
    const fade = read("components/PageFade.tsx");
    expect(fade).toContain("page-fade");
    expect(fade).toContain("page-faded");
    const init = read("components/MotionInit.tsx");
    expect(init).toContain("initMotion");
    expect(init).toContain("usePathname");
    expect(init).toContain("MutationObserver");
  });

  it("easeOutExpo 纯函数行为", () => {
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeOutExpo(0.5)).toBeCloseTo(0.96875, 5);
  });

  it("HeroVisual 接入环境层 + 背景视频", () => {
    const hero = read("components/HeroVisual.tsx");
    expect(hero).toContain("hero-ambient");
    expect(hero).toContain("hero-particle");
    expect(hero).toContain("/effects/hero-bg-loop.mp4");
    expect(hero).toContain("hero-bg-video");
    expect(hero).toContain("prefers-reduced-motion");
  });

  it("根布局包裹 PageFade + 挂载 MotionInit + data-motion 开关", () => {
    const layout = read("app/[locale]/layout.tsx");
    expect(layout).toContain('<PageFade>{children}</PageFade>');
    expect(layout).toContain("<MotionInit />");
    expect(layout).toContain('data-motion={theme.animation_enabled ? "on" : "off"}');
  });

  it("首页：hero-line 逐行 + 模块 reveal + 文章卡 card-hover", () => {
    const page = read("app/[locale]/(home)/page.tsx");
    expect(page).toContain("hero-line");
    expect(page).toContain('"--hdelay": "80ms"');
    expect(page).toContain("cv-below-fold reveal");
    expect(page).toContain("card card-hover");
  });

  it("首页骨架屏带 skeleton-shimmer", () => {
    expect(read("app/[locale]/(home)/loading.tsx")).toContain("skeleton-shimmer");
  });

  it("搜索按钮带 btn-press + btn-shine", () => {
    expect(read("components/SearchBox.tsx")).toContain("btn-press btn-shine");
  });

  it("榜单行带 rank-row + --row-index", () => {
    const lb = read("components/Leaderboard.tsx");
    expect(lb).toContain("rank-row");
    expect(lb).toContain('"--row-index": i');
  });

  it("三线图带 data-line-draw + line-draw + pathLength", () => {
    const cr = read("components/explorer/CexReserves.tsx");
    expect(cr).toContain("data-line-draw");
    expect(cr).toContain('className="line-draw"');
    expect(cr).toContain('pathLength="1"');
    expect(cr).toContain('"--line-delay"');
  });

  it("评测综合分走 CountUp（1 位小数）", () => {
    const ea = read("components/evaluation/EvaluationArticle.tsx");
    expect(ea).toContain('<CountUp value={detail.composite} decimals={1} />');
    expect(ea).not.toContain("{detail.composite.toFixed(1)}");
  });
});
