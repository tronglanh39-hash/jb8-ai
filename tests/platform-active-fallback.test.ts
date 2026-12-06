/**
 * 平台下线回退口径修复回归测试（2026-12-06 lane platform-active-fallback-fix）。
 *
 * 背景：注册表仅 coinex / sportsbet 两家 active=false（生产 D1 active=0，
 * 其中 sportsbet 另有 deleted_at）；但两处模式会把它们复活：
 *  1) lib/content.ts staticPlatforms 只按 category 过滤——D1 不可用回退静态时
 *     列表含下线平台（2026-12-05 D1 日读量撞线时站上已走过静态回退）；
 *  2) lib/d1.ts seedIfEmpty 把平台 active 硬编码写 1——空库播种复活下线平台。
 * 断言：
 *  1) 静态回退（无 D1 绑定）：getPlatforms/getHomeData 列表 41 家在营，不含
 *     coinex/sportsbet；分类计数 cex 14 / dex 13 / casino 14；
 *  2) 静态单条：getPlatform('coinex'/'sportsbet') 为 null（与 D1 模式 d1Platform
 *     的 active=1 过滤一致，详情页走 notFound），在营平台仍可解析；
 *  3) 空库播种：seedIfEmpty 后 43 行，coinex/sportsbet active=0，其余 active=1；
 *  4) 注册表条目本身保留（历史引用）：lib/data/platforms 的 getPlatform 仍能
 *     查到两家（仅存在性判断用，不进前台列表）。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";

// 无 D1 绑定：getDb() 返回 null，lib/content.ts 全部走静态回退。
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: {} }),
}));

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

const DELISTED = ["coinex", "sportsbet"];

describe("静态回退列表不含下线平台", () => {
  it("getPlatforms 全量 41 家在营，不含 coinex/sportsbet", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { PLATFORMS } = await import("@/lib/data/platforms");
    const all = await getPlatforms("zh-CN");
    expect(all.length).toBe(PLATFORMS.filter((p) => p.active).length);
    expect(all.length).toBe(41);
    expect(all.every((p) => p.active)).toBe(true);
    const slugs = all.map((p) => p.slug);
    for (const s of DELISTED) expect(slugs).not.toContain(s);
  });

  it("分类计数：cex 14 / dex 13 / casino 14", async () => {
    const { getPlatforms } = await import("@/lib/content");
    expect((await getPlatforms("en", "cex")).length).toBe(14);
    expect((await getPlatforms("en", "dex")).length).toBe(13);
    expect((await getPlatforms("en", "casino")).length).toBe(14);
    expect((await getPlatforms("en", "cex")).map((p) => p.slug)).not.toContain("coinex");
    expect((await getPlatforms("en", "casino")).map((p) => p.slug)).not.toContain("sportsbet");
  });

  it("getHomeData 回退平台列表同样不含下线平台", async () => {
    const { getHomeData } = await import("@/lib/content");
    const { platforms } = await getHomeData("zh-CN");
    expect(platforms.length).toBe(41);
    expect(platforms.map((p) => p.slug)).not.toContain("coinex");
    expect(platforms.map((p) => p.slug)).not.toContain("sportsbet");
  });
});

describe("静态单条查询与 D1 口径一致", () => {
  it("下线 slug 返回 null（详情页走 notFound），在营 slug 正常解析", async () => {
    const { getPlatform } = await import("@/lib/content");
    expect(await getPlatform("zh-CN", "coinex")).toBeNull();
    expect(await getPlatform("zh-CN", "sportsbet")).toBeNull();
    expect((await getPlatform("zh-CN", "binance"))?.slug).toBe("binance");
    expect((await getPlatform("zh-CN", "stake"))?.slug).toBe("stake");
  });
});

describe("空库播种不复活下线平台", () => {
  it("seedIfEmpty 后 coinex/sportsbet active=0，其余 active=1", async () => {
    const { makeD1 } = await import("./fake-d1");
    const { seedIfEmpty } = await import("@/lib/d1");
    const { PLATFORMS } = await import("@/lib/data/platforms");
    const mem = new DatabaseSync(":memory:");
    mem.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    await seedIfEmpty(makeD1(mem));
    const rows = mem
      .prepare("SELECT slug, active FROM platforms ORDER BY slug")
      .all() as Array<{ slug: string; active: number }>;
    expect(rows.length).toBe(PLATFORMS.length);
    expect(rows.length).toBe(43);
    const bySlug = new Map(rows.map((r) => [r.slug, r.active]));
    for (const s of DELISTED) expect(bySlug.get(s)).toBe(0);
    for (const p of PLATFORMS.filter((x) => x.active)) {
      expect(bySlug.get(p.slug)).toBe(1);
    }
  });
});

describe("注册表条目保留供历史引用", () => {
  it("lib/data/platforms 的 getPlatform 仍能查到两家（仅存在性判断，不进前台列表）", async () => {
    const { getPlatform } = await import("@/lib/data/platforms");
    expect(getPlatform("coinex")?.slug).toBe("coinex");
    expect(getPlatform("sportsbet")?.slug).toBe("sportsbet");
  });
});
