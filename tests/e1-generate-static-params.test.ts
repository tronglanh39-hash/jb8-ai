/**
 * E1 跟进（2026-12-03）：generateStaticParams 静态预生成。
 * 首页与平台详情页此前无 generateStaticParams，路由为 ƒ Dynamic，
 * 客户端预取只取到 loading.tsx 边界，前进导航每次现算 1–2 秒（部署 #5 后实测仍有骨架屏）。
 * 断言：① 两页均导出 generateStaticParams；② 首页覆盖 10 语言；
 * ③ 详情页覆盖 10 语言 × 种子平台（除已关闭的 CoinEx）；④ revalidate=60 与 E1 Suspense 隔离均在位。
 * ⑤ 行情 fetch 带 30 秒缓存：无缓存选项的 fetch 默认 no-store，会把首页拖成动态，
 * 即使加了 generateStaticParams 构建仍为 ƒ（首轮构建证实），故必须给 fetch 加缓存。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PLATFORMS } from "../lib/data/platforms";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

const HOME = "app/[locale]/(home)/page.tsx";
const DETAIL = "app/[locale]/platform/[slug]/page.tsx";
const MARKET = "lib/market.ts";

describe("E1 跟进 generateStaticParams", () => {
  it("种子平台 43 家（含已关闭的 coinex），无重复 slug", () => {
    expect(PLATFORMS).toHaveLength(43);
    const slugs = PLATFORMS.map((p) => p.slug);
    expect(slugs).toContain("coinex");
    expect(new Set(slugs).size).toBe(43);
  });

  it("首页导出 generateStaticParams，覆盖 10 语言", () => {
    const src = read(HOME);
    expect(src).toContain("export async function generateStaticParams()");
    expect(src).toMatch(/LOCALES\.map\(\(locale\) => \(\{\s*locale\s*\}\)\)/);
    expect(src).toContain("export const revalidate = 60;");
  });

  it("详情页导出 generateStaticParams，排除已下线平台（coinex、sportsbet）", () => {
    const src = read(DETAIL);
    expect(src).toContain("export async function generateStaticParams()");
    // D 修复（2026-12-03）：按 active 过滤，coinex 与 sportsbet 均不预生成（42 → 41 家，420 → 410 路）
    expect(src).toContain("PLATFORMS.filter((p) => p.active)");
    expect(src).not.toContain('p.slug !== "coinex"');
    expect(src).toMatch(
      /LOCALES\.flatMap\(\(locale\) => slugs\.map\(\(slug\) => \(\{\s*locale,\s*slug\s*\}\)\)\)/,
    );
    expect(src).toContain("export const revalidate = 60;");
  });

  it("首页 AdSlot 隔离仍在位（未动）", () => {
    const home = read(HOME);
    expect(home).toMatch(/<Suspense fallback=\{null\}>\s*<AdSlot slot="E"/);
  });

  it("GSP 根治（2026-12-03）：详情页渲染路径无动态 API，不再包 Suspense", () => {
    const detail = read(DETAIL);
    // 动态洞已根除：页内不再出现 headers()/cookies()/getCurrentUser 调用
    //（注释除外：去注释后断言，避免历史注释误触发）。
    const code = detail.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toContain("headers()");
    expect(code).not.toContain("cookies()");
    expect(code).not.toContain("getCurrentUser");
    expect(code).not.toContain("EvaluationArticleSection");
    expect(code).not.toContain("ReviewSectionWithSession");
    expect(code).not.toContain("Suspense");
    // pageUrl 取静态站址 SITE_URL；EvaluationArticle 与 ReviewSection 直接渲染。
    expect(detail).toContain("const pageUrl = `${SITE_URL}/${locale}/platform/${platform.slug}`;");
    expect(detail).toMatch(/<EvaluationArticle\s/);
    expect(detail).toMatch(/<ReviewSection\s/);
  });

  it("行情 fetch 带 30 秒缓存，否则首页无法静态预生成", () => {
    const src = read(MARKET);
    expect(src).toMatch(/next:\s*\{\s*revalidate:\s*30\s*\}/);
  });
});
