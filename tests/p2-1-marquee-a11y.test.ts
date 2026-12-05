import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * 静态轨道回归测试（2026-12-01 首页卡顿修复 home-lag，取代跑马灯 P2-1）：
 *  1) 单份列表：不再渲染复制列表，读屏与键盘只遇到一份平台链接；
 *  2) 默认静止：globals.css / rtl.css 里不再有 marquee 动画，卡片点按时
 *     位置稳定，不点错（此前跑马灯在点击瞬间把卡片移出指针下方，
 *     mousedown 与 mouseup 落在两张不同卡片上，点击丢失/点错）；
 *  3) 手动滚动：轨道全端 overflow-x-auto + 两侧箭头按钮（scrollBy），
 *     滚动贴合卡片边界；
 *  4) prefers-reduced-motion 下箭头/滑动不做平滑滚动。
 * 本文件只做静态断言；真实浏览器行为由主会话做云端浏览器复测。
 */
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("静态轨道：单份列表（home-lag）", () => {
  it("LogoTrack 只渲染一次 platforms.map，无复制列表、无 decorative 副本", () => {
    const track = read("components/LogoTrack.tsx");
    expect(track.match(/platforms\.map\(/g) ?? []).toHaveLength(1);
    expect(track).not.toContain("decorative");
    // aria-hidden 只剩两处：两个箭头按钮里的装饰性箭头字形；不再有
    // 屏蔽读屏的复制列表容器。
    expect(track.match(/aria-hidden="true"/g) ?? []).toHaveLength(2);
  });

  it("LogoTrack 只在首页使用，九语言 / RTL 共用同一组件", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("<LogoTrack");
  });
});

describe("静态轨道：默认静止，无 marquee 动画（home-lag）", () => {
  it("globals.css 与 rtl.css 不再含 marquee 动画", () => {
    expect(read("app/globals.css")).not.toContain("marquee");
    expect(read("app/[locale]/rtl.css")).not.toContain("marquee");
    expect(read("app/globals.css")).not.toContain("@keyframes marquee");
    expect(read("app/globals.css")).not.toContain("animation: marquee");
  });

  it("滚动贴合卡片边界：.logo-track 有 scroll-snap-type", () => {
    const css = read("app/globals.css");
    expect(css).toContain(".logo-track {");
    expect(css).toContain("scroll-snap-type: x proximity");
  });
});

describe("静态轨道：手动滚动 + 箭头（home-lag）", () => {
  it("轨道全端 overflow-x-auto，箭头用 scrollBy 滚动一屏、到头禁用", () => {
    const track = read("components/LogoTrack.tsx");
    expect(track).toContain("overflow-x-auto");
    expect(track).toContain("scrollBy");
    expect(track).toContain('aria-label="Scroll partners backward"');
    expect(track).toContain('aria-label="Scroll partners forward"');
    expect(track).toContain("disabled={!canPrev}");
    expect(track).toContain("disabled={!canNext}");
  });

  it("桌面 LTR 下轨道可横向滚动、两侧淡出遮罩保留", () => {
    const css = read("app/[locale]/rtl.css");
    expect(css).toContain('[dir="ltr"] .logo-track.h-scroll');
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("mask-image: linear-gradient(");
  });
});

describe("静态轨道 prefers-reduced-motion（home-lag）", () => {
  it("减动效下箭头/滑动不做平滑滚动", () => {
    const css = read("app/[locale]/rtl.css");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".h-scroll");
    expect(reduced).toContain("scroll-behavior: auto");
  });
});
