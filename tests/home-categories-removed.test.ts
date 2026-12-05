/**
 * 首页分类区块移除组（2026-11-28 用户决定 02:00）：
 * 首页「分类」四卡片区块（Crypto CEX / Chain DEX / Crypto Casino /
 * Fun Web）从首页移除；分类页 /[locale]/apps 与
 * /[locale]/apps/[category] 及 Web3 App 总览一律不动。
 *  1) 代码默认排布 DEFAULT_HOME_LAYOUT 不再含 categories；
 *  2) getHomeLayout 只保留已知模块名——D1 已发布排布或旧草稿里残留
 *     的 categories 在读出时即被丢弃，前台不渲染、不占位（不是 CSS 隐藏）；
 *  3) migration-025 把已知默认顺序的已发布 home 排布去掉 categories；
 *  4) 后台排布编辑的 home 可用模块去掉 categories（apps 页的 categories
 *     模块不受影响；/community 页已随趣社区下架删除，其排布页项同步移除）。
 * 趣社区下架阶段 2（2026-12-05）：已发布排布里的 community 模块位在读出时
 * 同样被丢弃（getHomeLayout 只保留 DEFAULT_HOME_LAYOUT 内的已知模块名），
 * 故本文件“只丢 categories、其余顺序保留”的期望数组不再含 community。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const NEW_ORDER = '["search","partners","prices","rewards","official","community"]';
const ORDER_020 = '["search","partners","categories","prices","rewards","official","community"]';
const ORDER_014 = '["search","partners","categories","rewards","prices","official","community"]';

beforeAll(() => {
  db.exec(
    `CREATE TABLE IF NOT EXISTS page_layouts (page TEXT PRIMARY KEY, modules TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  );
});

const setHome = (modules: string) =>
  db
    .prepare("INSERT OR REPLACE INTO page_layouts (page, modules, status) VALUES ('home', ?, 'published')")
    .run(modules);
const getHome = () =>
  (db.prepare("SELECT modules FROM page_layouts WHERE page = 'home'").get() as { modules: string }).modules;

describe("首页默认排布不再含分类模块", () => {
  it("DEFAULT_HOME_LAYOUT：九模块，search → partners → prices → chains → rewards → official → announcements → articles → games，无 categories", async () => {
    const { DEFAULT_HOME_LAYOUT } = await import("@/lib/site-config");
    expect([...DEFAULT_HOME_LAYOUT]).toEqual(["search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games"]);
    expect(DEFAULT_HOME_LAYOUT).not.toContain("categories");
    expect(DEFAULT_HOME_LAYOUT.indexOf("prices")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("rewards"));
  });

  it("getHomeLayout：无配置行时回默认（无 categories）", async () => {
    const { getHomeLayout } = await import("@/lib/site-config");
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
    expect(await getHomeLayout(makeD1(db))).toEqual(["search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games"]);
    expect(await getHomeLayout(null)).not.toContain("categories");
  });

  it("getHomeLayout：已发布排布里残留的 categories 在读出时被丢弃（代码层兜底）", async () => {
    const { getHomeLayout } = await import("@/lib/site-config");
    const d1 = makeD1(db);
    setHome(ORDER_020);
    expect(await getHomeLayout(d1)).toEqual(["search", "partners", "prices", "rewards", "official"]);
    setHome(ORDER_014);
    // 014 顺序本身是 rewards 在 prices 之前：只丢弃 categories，不重排。
    expect(await getHomeLayout(d1)).toEqual(["search", "partners", "rewards", "prices", "official"]);
    // 管理员自定义顺序里夹带的 categories 同样被丢弃，其余顺序保留。
    setHome('["search","partners","prices","categories","rewards","official","community"]');
    expect(await getHomeLayout(d1)).toEqual(["search", "partners", "prices", "rewards", "official"]);
    setHome(NEW_ORDER);
    expect(await getHomeLayout(d1)).toEqual(["search", "partners", "prices", "rewards", "official"]);
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
  });
});

describe("migration-025：已知默认顺序去掉 categories", () => {
  it("文件存在且目标顺序为六模块新默认", () => {
    const m024 = read("database/migration-025-remove-home-categories.sql");
    expect(m024).toContain(`modules = '${NEW_ORDER}'`);
    expect(m024).toContain(`AND modules = '${ORDER_020}'`);
    expect(m024).toContain(`AND modules = '${ORDER_014}'`);
  });

  it("migration-020 顺序 → 新顺序；migration-014 顺序 → 新顺序；幂等", () => {
    const m024 = read("database/migration-025-remove-home-categories.sql");
    setHome(ORDER_020);
    db.exec(m024);
    expect(getHome()).toBe(NEW_ORDER);
    db.exec(m024);
    expect(getHome()).toBe(NEW_ORDER);
    setHome(ORDER_014);
    db.exec(m024);
    expect(getHome()).toBe(NEW_ORDER);
    db.exec(m024);
    expect(getHome()).toBe(NEW_ORDER);
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
  });

  it("已自定义的排布迁移不动（沿用 014/020 惯例），但前台读出时仍丢弃 categories", async () => {
    const { getHomeLayout } = await import("@/lib/site-config");
    const m024 = read("database/migration-025-remove-home-categories.sql");
    const custom = '["search","partners","prices","categories","rewards","official","community"]';
    setHome(custom);
    db.exec(m024);
    expect(getHome()).toBe(custom);
    expect(await getHomeLayout(makeD1(db))).toEqual([
      "search",
      "partners",
      "prices",
      "rewards",
      "official",
    ]);
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
  });
});

describe("首页接线（静态）：分类区块彻底移除，其他模块不动", () => {
  it("首页不再渲染 CategoriesSection：组件定义、调用与卡片链接均已删除", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).not.toContain("function CategoriesSection");
    expect(home).not.toContain("<CategoriesSection");
    expect(home).not.toContain("const HOME_CATEGORY_ORDER");
    expect(home).not.toContain("const HOME_CATEGORY_NAME");
    expect(home).not.toContain("categories,");
    expect(home).not.toContain("`/apps/${slug}`");
    expect(home).not.toContain("/apps/${slug}");
    // 其余首页模块仍在：搜索 hero、轮播、价格、奖励精选、官方帖、游戏。
    expect(home).toContain("search: hero,");
    expect(home).toContain("partners,");
    expect(home).toContain("prices,");
    expect(home).toContain("rewards,");
    expect(home).toContain("official,");
    expect(home).toContain("games,");
    expect(home).toContain("getHomeCarouselCategories(getDb())");
    expect(home).toContain("getFeaturedRewards(getDb(), locale, 6, { categories: rewardCategories })");
  });

  it("后台排布编辑：home 可用模块去掉 categories；apps 的 categories 不动（/community 页已随趣社区下架删除）", () => {
    const layouts = read("app/api/admin/layouts/[page]/route.ts");
    const homeBlock = layouts.slice(layouts.indexOf("home: ["), layouts.indexOf("apps: ["));
    expect(homeBlock).not.toContain('"categories"');
    expect(homeBlock).toContain('{ id: "partners", label: "Partners 轮播" }');
    expect(homeBlock).toContain('{ id: "rewards", label: "奖励精选" }');
    expect(layouts).toContain('{ id: "categories", label: "类目卡片" }');
    // /community 排布页项已随页删除（不再有 community: [ … ] 块）。
    expect(layouts).not.toContain("community: [");
  });

  it("分类页与 Web3 App 总览不动：/apps 仍列分类、/[category] 仍按分类取平台", () => {
    const apps = read("app/[locale]/apps/page.tsx");
    expect(apps).toContain("categories");
    expect(apps).toContain("platform_categories");
    const category = read("app/[locale]/apps/[category]/page.tsx");
    expect(category).toContain("categoryLabel");
    expect(category.length).toBeGreaterThan(1000);
    // migration-003 的 apps / community 排布种子行不动。
    const m003 = read("database/migration-003-v38.sql");
    expect(m003).toContain(`('apps', '["categories","leaderboard","recommended"]', 'published')`);
    expect(m003).toContain(`('community', '["official","categories","posts"]', 'published')`);
  });
});
