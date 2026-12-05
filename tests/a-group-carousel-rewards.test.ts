/**
 * A 组（2026-11-27 23:28 用户决定）：轮播范围 + 首页顺序 + 奖励精选范围。
 *  1) 轮播只放博彩跟交易所：默认 cex / dex / casino（43 家，BK8 已于 2026-11-28 下线），Fun Web
 *     不进轮播；副标题为 {count} 模板、按实际在营数动态填充（现为“43 家”，F1 N04）。
 *  2) 实时行情放在奖励精选上面：DEFAULT_HOME_LAYOUT 里 prices 在
 *     rewards 之前；migration-020 只改仍为旧默认顺序的已发布排布。
 *  3) 奖励精选只放博彩跟交易所：getFeaturedRewards 默认排除 fun-web；
 *     无有效奖励时返回 []（调用方整区隐藏，现行行为保留）。
 *  后台对应：两组分类范围存 system_settings（home_carousel_categories /
 *  home_featured_reward_categories），/api/admin/settings 校验 + 审计 +
 *  revalidateHome；模块顺序由 /admin/content「排布编辑」调（已有能力）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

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

const { db, makeD1, cookieJar } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: unknown; error?: { code: string; message: string } };
  return { status: r.status, body };
};

beforeAll(async () => {
  db.exec(fs.readFileSync(path.join(root, "database/migration-006-platform-rewards.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(root, "database/migration-011-rewards-traceability.sql"), "utf8"));
  db.exec(
    `CREATE TABLE IF NOT EXISTS page_layouts (page TEXT PRIMARY KEY, modules TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  );
  db.prepare(
    "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1), ('dex', 'Chain DEX', '', 2, 1), ('casino', 'Crypto Casino', '', 3, 1), ('fun-web', 'Fun Web', '', 4, 1)",
  ).run();
  const ins = db.prepare(
    "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, logo_path, sort_order, active, updated_at) VALUES (?, ?, ?, ?, 'https://example.com', ?, ?, 1, ?)",
  );
  ins.run("p-cex-a", "cex-a", "Cex A", "cex", "/platforms/cex-a.svg", 10, "2026-11-27 10:00:00");
  ins.run("p-dex-b", "dex-b", "Dex B", "dex", "/platforms/dex-b.svg", 10, "2026-11-26 10:00:00");
  ins.run("p-casino-c", "casino-c", "Casino C", "casino", "/platforms/casino-c.svg", 10, "2026-11-25 10:00:00");
  ins.run("p-fun-f", "fun-f", "Fun F", "fun-web", "/platforms/fun-f.svg", 10, "2026-11-27 11:00:00");
  const rw = db.prepare(
    "INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, badge, disclaimer, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  rw.run("r1", "p-cex-a", "zh-CN", "A 奖励", "A 文案", "A 条件", "HOT", "具体优惠信息以官方网站为准。", "published", "2026-11-27 10:00:00");
  rw.run("r3", "p-dex-b", "en", "B Reward", "B body", "B terms", "", "Subject to the official website.", "published", "2026-11-26 10:00:00");
  rw.run("r5", "p-fun-f", "zh-CN", "F 奖励", "F 文案", "F 条件", "", "具体优惠信息以官方网站为准。", "published", "2026-11-27 11:00:00");
});

describe("轮播 / 奖励精选的分类配置解析", () => {
  it("严格解析：JSON 字符串与数组均可；非法值返回 null；空数组合法", async () => {
    const { parseHomeCategoryListStrict, parseHomeCategoryList } = await import("@/lib/site-config");
    expect(parseHomeCategoryListStrict('["cex","dex","casino"]')).toEqual(["cex", "dex", "casino"]);
    expect(parseHomeCategoryListStrict(["fun-web", "cex"])).toEqual(["cex", "fun-web"]);
    expect(parseHomeCategoryListStrict(["cex", "cex", "dex"])).toEqual(["cex", "dex"]);
    expect(parseHomeCategoryListStrict("[]")).toEqual([]);
    expect(parseHomeCategoryListStrict('["cex","unknown"]')).toBeNull();
    expect(parseHomeCategoryListStrict('{"cex":true}')).toBeNull();
    expect(parseHomeCategoryListStrict("not json")).toBeNull();
    expect(parseHomeCategoryListStrict("")).toBeNull();
    expect(parseHomeCategoryListStrict(null)).toBeNull();
    expect(parseHomeCategoryList("garbage", ["cex", "dex", "casino"])).toEqual(["cex", "dex", "casino"]);
    expect(parseHomeCategoryList(null, ["cex", "dex", "casino"])).toEqual(["cex", "dex", "casino"]);
    // NOTE 2026-12-02：本用例首个动态 import("@/lib/site-config") 会拉起 next/cache，机器满载时
    // 转换耗时可超默认 5s 超时（实测 14:47 两次超时，负载 8+）；断言本身未变，只放宽超时（仓库内 explorer-ton-round3/4、admin-v38 等用例同款 30000 做法）。
  }, 30000);

  it("默认值：无键时轮播与奖励精选均为 cex / dex / casino；存了值则读存值，损坏值回默认", async () => {
    const { getHomeCarouselCategories, getHomeFeaturedRewardCategories } = await import("@/lib/site-config");
    const d1 = makeD1(db);
    expect(await getHomeCarouselCategories(d1)).toEqual(["cex", "dex", "casino"]);
    expect(await getHomeFeaturedRewardCategories(d1)).toEqual(["cex", "dex", "casino"]);
    expect(await getHomeCarouselCategories(null)).toEqual(["cex", "dex", "casino"]);
    db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES ('home_carousel_categories', ?, datetime('now'))").run('["cex","fun-web"]');
    db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES ('home_featured_reward_categories', ?, datetime('now'))").run('{"bad":true}');
    expect(await getHomeCarouselCategories(d1)).toEqual(["cex", "fun-web"]);
    expect(await getHomeFeaturedRewardCategories(d1)).toEqual(["cex", "dex", "casino"]);
    db.prepare("DELETE FROM system_settings WHERE key IN ('home_carousel_categories', 'home_featured_reward_categories')").run();
    expect(await getHomeCarouselCategories(d1)).toEqual(["cex", "dex", "casino"]);
    // 同上：本用例也动态 import lib/site-config，-t 单跑时首个 import 同样可能超 5s，超时放宽至 30000。
  }, 30000);
});

describe("奖励精选分类过滤（内存 D1 实测）", () => {
  it("默认排除 fun-web：Fun F 有已发布奖励也不进精选", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const items = await getFeaturedRewards(d1, "zh-CN", 6);
    expect(items.map((r) => r.slug)).toEqual(["cex-a", "dex-b"]);
    expect(items.some((r) => r.category === "fun-web")).toBe(false);
  });

  it("显式传入含 fun-web 时才出现；空数组返回 []（整区隐藏）", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const all = await getFeaturedRewards(d1, "zh-CN", 6, { categories: ["cex", "dex", "casino", "fun-web"] });
    expect(all.map((r) => r.slug)).toEqual(["fun-f", "cex-a", "dex-b"]);
    expect(await getFeaturedRewards(d1, "zh-CN", 6, { categories: [] })).toEqual([]);
    expect(await getFeaturedRewards(d1, "zh-CN", 6, { categories: ["fun-web"] }).then((rs) => rs.map((r) => r.slug))).toEqual(["fun-f"]);
  });
});

describe("首页默认顺序：实时价格在奖励精选之上", () => {
  it("DEFAULT_HOME_LAYOUT：prices 在 rewards 之前（其间为 chains 星轨模块）；分类模块已按用户 2026-11-28 决定移除", async () => {
    const { DEFAULT_HOME_LAYOUT } = await import("@/lib/site-config");
    // 2026-12-03 用户定太阳系星轨：新增 chains（prices 之后）；2026-12-05 决策包加 articles、G4 加 announcements，9 项为准。
    expect([...DEFAULT_HOME_LAYOUT]).toEqual(["search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games"]);
    expect(DEFAULT_HOME_LAYOUT).not.toContain("categories");
    expect(DEFAULT_HOME_LAYOUT.indexOf("prices")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("rewards"));
  });

  it("migration-020：旧默认顺序 → 新顺序；幂等；已自定义的排布不动", () => {
    const m020 = read("database/migration-020-home-order-carousel-rewards.sql");
    expect(m020).toContain(`'["search","partners","categories","prices","rewards","official","community"]'`);
    expect(m020).toContain(`AND modules = '["search","partners","categories","rewards","prices","official","community"]'`);
    const get = () =>
      (db.prepare("SELECT modules FROM page_layouts WHERE page = 'home'").get() as { modules: string }).modules;
    // 旧五模块（migration-003 种子）→ 新七模块。
    db.prepare("INSERT OR REPLACE INTO page_layouts (page, modules, status) VALUES ('home', ?, 'published')").run('["search","partners","prices","official","community"]');
    db.exec(m020);
    expect(get()).toBe('["search","partners","categories","prices","rewards","official","community"]');
    db.exec(m020);
    expect(get()).toBe('["search","partners","categories","prices","rewards","official","community"]');
    // migration-014 产出的旧七模块顺序 → 新顺序。
    db.prepare("UPDATE page_layouts SET modules = ? WHERE page = 'home'").run('["search","partners","categories","rewards","prices","official","community"]');
    db.exec(m020);
    expect(get()).toBe('["search","partners","categories","prices","rewards","official","community"]');
    // 管理员已自定义的排布不动。
    db.prepare("UPDATE page_layouts SET modules = ? WHERE page = 'home'").run('["search","partners","prices","categories","rewards","official","community"]');
    db.exec(m020);
    expect(get()).toBe('["search","partners","prices","categories","rewards","official","community"]');
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
  });
});

describe("首页接线（静态）", () => {
  it("种子口径：静态平台 43 家均为 cex / dex / casino；Fun Web 6 站只在 platforms 表的 fun-web 行", async () => {
    const { PLATFORMS } = await import("@/lib/data/platforms");
    const web3 = PLATFORMS.filter((p) => ["cex", "dex", "casino"].includes(p.category));
    expect(PLATFORMS).toHaveLength(43);
    expect(web3).toHaveLength(43);
    expect(PLATFORMS.some((p) => p.category === "fun-web")).toBe(false);
    const funWebSeed = read("database/seed-fun-web.sql");
    const funWebRows = (funWebSeed.match(/INSERT OR REPLACE INTO platforms/g) ?? []).length;
    expect(funWebRows).toBe(6); // B 组 round-2：5 家成人视频 + ESLive；Brazzers/JavDB/OnlyFans 已软删除
    expect(funWebSeed.includes("'fun-web'")).toBe(true);
    // 首页轮播过滤与上面同一口径：43 + 6 → 43，无 fun-web。
    const { DEFAULT_HOME_CAROUSEL_CATEGORIES } = await import("@/lib/site-config");
    const all = [
      ...PLATFORMS.map((p) => ({ slug: p.slug, category: p.category })),
      ...["missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive"].map((slug) => ({ slug, category: "fun-web" as const })),
    ];
    const carousel = all.filter((p) => (DEFAULT_HOME_CAROUSEL_CATEGORIES as readonly string[]).includes(p.category));
    expect(all).toHaveLength(49);
    expect(carousel).toHaveLength(43);
    expect(carousel.some((p) => p.category === "fun-web")).toBe(false);
  });

  it("轮播只传过滤后的平台：LogoTrack 拿 carouselPlatforms；首页分类区块已移除（migration-025）", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("getHomeCarouselCategories(getDb())");
    expect(home).toContain("const carouselPlatforms = platforms.filter((p) => carouselCategories.includes(p.category));");
    expect(home).toContain("platforms={carouselPlatforms}");
    expect(home).not.toContain("function CategoriesSection");
    expect(home).not.toContain("<CategoriesSection");
    expect(home).not.toContain("categories,");
  });

  it("奖励精选传后台分类：RewardsSection 接 categories 并透传给 getFeaturedRewards；无奖励仍整区隐藏", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("getHomeFeaturedRewardCategories(getDb())");
    expect(home).toContain("getFeaturedRewards(getDb(), locale, 6, { categories: rewardCategories })");
    expect(home).toContain("if (items.length === 0) return null;");
  });

  it("后台排布编辑可调 prices / rewards 顺序（已有能力，未新增 API）", () => {
    const layouts = read("app/api/admin/layouts/[page]/route.ts");
    expect(layouts).toContain('{ id: "prices", label: "实时价格" }');
    expect(layouts).toContain('{ id: "rewards", label: "奖励精选" }');
    const admin = read("app/admin/content/page.tsx");
    expect(admin).toContain("HomeScopeCard");
    expect(admin).toContain("home_carousel_categories");
    expect(admin).toContain("home_featured_reward_categories");
    // NOTE 2026-12-02（管理端英文迁移 wave ③，content 页 13:56 完工）：两处中文标签已迁入词典，
    // 页面改走 t.scopeCarouselLabel / t.scopeFeaturedLabel，故断言改查词典接线 + 词典 zh 值（admin-high4 同款做法）。
    expect(admin).toContain("t.scopeCarouselLabel");
    expect(admin).toContain("t.scopeFeaturedLabel");
    const dict = read("lib/admin-i18n.ts");
    expect(dict).toContain('scopeCarouselLabel: "Partners 轮播包含的分类"');
    expect(dict).toContain('scopeFeaturedLabel: "奖励精选包含的分类"');
  });
});

describe("settings 写接口校验两新键（内存 D1 + 真实路由）", () => {
  beforeAll(async () => {
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    const login = await import("@/app/api/admin/auth/login/route");
    cookieJar.clear();
    await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  });

  it("非法分类值 400 不入库；合法值 200 入库且可读回", async () => {
    const settings = await import("@/app/api/admin/settings/route");
    const bad = await call(settings.PUT(json({ settings: { home_carousel_categories: '["cex","unknown"]' } }, "PUT")));
    expect(bad.status).toBe(400);
    const badJson = await call(settings.PUT(json({ settings: { home_featured_reward_categories: "not json" } }, "PUT")));
    expect(badJson.status).toBe(400);
    const okRes = await call(
      settings.PUT(json({ settings: { home_carousel_categories: '["cex","dex"]', home_featured_reward_categories: "[]" } }, "PUT")),
    );
    expect(okRes.status).toBe(200);
    const got = await call(settings.GET());
    const items = (got.body.data as { items: Array<{ key: string; value: string }> }).items;
    expect(items.find((s) => s.key === "home_carousel_categories")?.value).toBe('["cex","dex"]');
    expect(items.find((s) => s.key === "home_featured_reward_categories")?.value).toBe("[]");
    // 恢复默认（删键即默认），避免影响同文件其他测试。
    db.prepare("DELETE FROM system_settings WHERE key IN ('home_carousel_categories', 'home_featured_reward_categories')").run();
  });
});
