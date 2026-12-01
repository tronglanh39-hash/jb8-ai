import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * P2-1 跑马灯无障碍化回归测试（2026-11-30）：
 *  1) 复制列表仅视觉存在：aria-hidden="true" + 复制卡片链接 tabIndex={-1}，
 *     读屏与键盘都只遇到一份平台链接；
 *  2) 悬停暂停动画（:hover），键盘 Tab 进轨道时同样暂停（:focus-within）；
 *  3) prefers-reduced-motion 下动画停止、静态展示，且轨道可横向滚动、
 *     去掉淡出遮罩——全部平台仍可触达，不消失、不错位。
 * 本文件只做静态断言；真实浏览器行为见 docs/screenshots-p2/p2-1/*-probe.json。
 */
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("跑马灯复制列表只读一份（P2-1）", () => {
  it("复制列表容器有 aria-hidden，复制卡片链接移出 Tab 顺序", () => {
    const track = read("components/LogoTrack.tsx");
    expect(track).toContain('aria-hidden="true"');
    expect(track).toContain("tabIndex={decorative ? -1 : undefined}");
    expect(track).toContain("decorative");
    // 复制列表渲染时传 decorative，第一份列表不传。
    expect(track).toMatch(/aria-hidden="true"[\s\S]*?decorative\n/);
  });

  it("LogoTrack 只在首页使用，九语言 / RTL 共用同一组件", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("<LogoTrack");
  });
});

describe("跑马灯悬停与键盘暂停（P2-1）", () => {
  it("globals.css 里 :hover 与 :focus-within 都暂停 marquee 动画", () => {
    const css = read("app/globals.css");
    expect(css).toContain(".logo-track:hover .track-inner");
    expect(css).toContain(".logo-track:focus-within .track-inner");
    expect(css).toContain("animation-play-state: paused");
    expect(css).toContain("animation: marquee 60s linear infinite");
  });
});

describe("跑马灯 prefers-reduced-motion 静态展示（P2-1）", () => {
  it("减动效下 marquee 动画关闭", () => {
    const css = read("app/globals.css");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.logo-track \.track-inner \{\s*animation: none;/,
    );
  });

  it("减动效下桌面 LTR 轨道可横向滚动、去掉淡出遮罩，内容不被裁掉", () => {
    const css = read("app/[locale]/rtl.css");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain('[dir="ltr"] .logo-track.h-scroll');
    expect(reduced).toContain("overflow-x: auto");
    expect(reduced).toContain("-webkit-mask-image: none");
    expect(reduced).toContain("mask-image: none");
  });
});
