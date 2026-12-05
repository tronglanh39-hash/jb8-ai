/**
 * 平台数对账（换色 C 队列 D，2026-12-03）回归测试。
 *
 * 事实源：生产 D1 platforms 在线 49 行（CEX 14 + DEX 13 + Betting 14 + Fun 8），
 * /apps 读 D1 显示“共 49 个平台”。错的是 /api/health 数的静态注册表 43 家
 *（含已下线的 coinex、sportsbet，缺 8 趣站），43 = 49 − 8 + 2。
 * 修法（CTO 裁定 A + C + GSP 减至 41 家）：health 改数 D1 在线 COUNT，
 * D1 不可用回退注册表 active 数并注明来源；注册表 coinex、sportsbet 置
 * active:false；详情页 GSP 枚举去掉 sportsbet（42 → 41 家，420 → 410 路）。
 * 不做 B：不补 8 趣站进注册表。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PLATFORMS } from "@/lib/data/platforms";
import { LOCALES } from "@/lib/i18n";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("平台数对账 D", () => {
  it("静态注册表：coinex 与 sportsbet 为 active:false，其余 41 家为 active:true", () => {
    const bySlug = new Map(PLATFORMS.map((p) => [p.slug, p]));
    expect(PLATFORMS.length).toBe(43);
    expect(bySlug.get("coinex")?.active).toBe(false);
    expect(bySlug.get("sportsbet")?.active).toBe(false);
    expect(PLATFORMS.filter((p) => p.active).length).toBe(41);
    expect(PLATFORMS.filter((p) => !p.active).map((p) => p.slug).sort()).toEqual([
      "coinex",
      "sportsbet",
    ]);
  });

  it("health 路由：D1 在线 COUNT 为主，回退注册表 active 数并注明来源", () => {
    const src = read("app/api/health/route.ts");
    expect(src).toContain("SELECT COUNT(*) AS n FROM platforms WHERE active = 1 AND deleted_at IS NULL");
    expect(src).toContain("platformsSource");
    expect(src).toContain('"d1"');
    expect(src).toContain('"registry"');
    // 回退数注册表 active 数，不再数全表长度
    expect(src).toContain("PLATFORMS.filter((p) => p.active).length");
    expect(src).not.toContain("PLATFORMS.length");
  });

  it("详情页 GSP：只枚举 active 平台，sportsbet 与 coinex 均不预生成", () => {
    const src = read("app/[locale]/platform/[slug]/page.tsx");
    expect(src).toContain("PLATFORMS.filter((p) => p.active)");
    expect(src).not.toContain('p.slug !== "coinex"');
    // 41 家 × 10 语种 = 410 路
    expect(PLATFORMS.filter((p) => p.active).length * LOCALES.length).toBe(410);
  });

  it("详情页注释不再称 43 家与生产一致", () => {
    const src = read("app/[locale]/platform/[slug]/page.tsx");
    expect(src).not.toContain("43 家与生产一致");
    expect(src).toContain("41 家 active");
    expect(src).toContain("49 家");
  });
});
