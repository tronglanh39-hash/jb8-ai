import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * 首页卡顿修复回归测试（2026-12-01，home-lag lane）：
 *  1) 轮播静态化：单份列表、无 marquee、箭头 + 滚动贴合（见
 *     tests/p2-1-marquee-a11y.test.ts 的详细断言；此处只钉关键点）；
 *  2) /apps 与 /community 不再串行 await 取数：独立查询进 Promise.all
 *     批次，串行链从约 10 次 D1 往返缩到 2 批；
 *  3) getEffectiveRatings 的三路默认查询并行取（分开查是旧库兼容，
 *     并行不改变回退语义）。
 * 本文件只做静态断言；耗时对比见生产 curl 实测（汇报）与本地 dev 复核。
 */
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const count = (s: string, sub: string) => (s.match(new RegExp(sub, "g")) ?? []).length;

describe("轮播静态化关键点（home-lag）", () => {
  it("LogoTrack 单份列表 + 箭头，无 marquee", () => {
    const track = read("components/LogoTrack.tsx");
    expect(track.match(/platforms\.map\(/g) ?? []).toHaveLength(1);
    expect(track).toContain("scrollBy");
    expect(track).not.toContain("marquee");
    expect(read("app/globals.css")).not.toContain("marquee");
    expect(read("app/[locale]/rtl.css")).not.toContain("marquee");
  });
});

describe("/apps 不再串行取数（home-lag）", () => {
  it("文案/分类/全平台/榜单配置进批 1，评分/奖励/点击/更新/榜单进批 2", () => {
    const page = read("app/[locale]/apps/page.tsx");
    expect(page).toContain("批 1");
    expect(page).toContain("批 2");
    expect(count(page, "Promise\\.all")).toBeGreaterThanOrEqual(3);
    // 旧串行链已拆掉：这几处不再单独 await。
    expect(page).not.toContain("const all = await getPlatforms(locale);");
    expect(page).not.toContain("const displayMap = await getCategoryDisplayMap(db, locale, dict);");
    expect(page).not.toContain("const config = db ? await getLeaderboardConfig(db) : null;");
    expect(page).not.toContain("ratings = await getEffectiveRatings");
    expect(page).not.toContain("browseClicks = await getClickCounts");
  });

  it("两区展示值覆盖并行做", () => {
    const page = read("app/[locale]/apps/page.tsx");
    expect(page).toContain("applyPlatformDisplayOverrides(db, recommended)");
    expect(page).toContain("applyPlatformDisplayOverrides(db, browseItems)");
  });
});

describe("/community 不再串行取数（home-lag）", () => {
  it("词典与文案并行，导航分类/横幅/官方帖/帖子列表进同一批", () => {
    const page = read("app/[locale]/community/page.tsx");
    expect(page).toContain("批 2");
    expect(count(page, "Promise\\.all")).toBeGreaterThanOrEqual(3);
    expect(page).not.toContain("const texts = await getSiteTexts(getDb(), locale);");
    expect(page).not.toContain("const dictionary = await getDictionary(locale);");
    expect(page).not.toContain("const official = db ? await listOfficialPosts");
    expect(page).not.toContain("let posts = db ? await listPublishedPosts");
  });
});

describe("getEffectiveRatings 三路默认查询并行（home-lag）", () => {
  it("三列仍分开查（旧库缺列兼容），但进同一 Promise.all", () => {
    const lib = read("lib/ratings.ts");
    expect(lib).toContain("SELECT slug, default_rating FROM platforms");
    expect(lib).toContain("SELECT slug, default_review_count FROM platforms");
    expect(lib).toContain("SELECT slug, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms");
    expect(lib).toContain("const [defaultRatings, defaultCounts, defaultStars] = await Promise.all([");
  });
});
