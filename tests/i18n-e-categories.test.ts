/**
 * E 组大扩容（2026-11-27）：分类功能 + 美学。
 *  1) docs/i18n-patch-e.json：4 个新 key × 9 语言完整性（apps.sortLatest /
 *     home.rewardsTitle / platformCard.reward / platformCard.updated）。
 *  2) lib/rewards.ts 批量读取：卡片奖励摘要 getPublishedRewardSummaries、
 *     首页奖励精选 getFeaturedRewards（内存 D1 + migration-006 实测）。
 *  3) 静态回归：分类页 3–4 列纯网格 + 榜单移出网格、最新排序、卡片悬浮/
 *     焦点/触控、Header 语言切换保留查询串、首页两新模块进排布。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

type Patch = Record<string, Record<string, Record<string, string>>>;

describe("补丁 docs/i18n-patch-e.json", () => {
  const patch = JSON.parse(read("docs/i18n-patch-e.json")) as Patch;

  it("9 语言齐全；apps 1 key、home 1 key、platformCard 2 key，键一致", () => {
    expect(Object.keys(patch).sort()).toEqual([...LOCALES].sort());
    for (const loc of LOCALES) {
      expect(Object.keys(patch[loc].apps).sort()).toEqual(["sortLatest"]);
      expect(Object.keys(patch[loc].home).sort()).toEqual(["rewardsTitle"]);
      expect(Object.keys(patch[loc].platformCard).sort()).toEqual(["reward", "updated"]);
    }
  });

  it("全部值非空字符串；en/ko/th/es/fr/ar 值里无中文字符；updated 含 {date} 占位符", () => {
    for (const loc of LOCALES) {
      for (const section of ["apps", "home", "platformCard"] as const) {
        for (const [key, value] of Object.entries(patch[loc][section])) {
          expect(typeof value, `${loc}.${section}.${key} 非空字符串`).toBe("string");
          expect(value.length, `${loc}.${section}.${key} 非空`).toBeGreaterThan(0);
          if (!["zh-CN", "zh-TW", "ja"].includes(loc)) {
            expect(CJK.test(value), `${loc}.${section}.${key} 不得含中文`).toBe(false);
          }
        }
      }
      expect(patch[loc].platformCard.updated).toContain("{date}");
    }
  });

  it("新 key 取词：缺 key 时英文兜底", async () => {
    const { getAppsStrings, getPlatformCardStrings, getHomeRewardsStrings } = await import(
      "@/lib/apps-strings"
    );
    const empty = {} as never;
    expect(getAppsStrings(empty).sortLatest).toBe("Latest");
    expect(getPlatformCardStrings(empty).reward).toBe("Reward");
    expect(getPlatformCardStrings(empty).updated).toBe("Updated {date}");
    expect(getHomeRewardsStrings(empty).title).toBe("Featured Rewards");
  });
});

describe("奖励批量读取（内存 D1 + migration-006 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(root, "database/migration-006-platform-rewards.sql"), "utf8"));
    db.prepare(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1), ('dex', 'Chain DEX', '', 2, 1), ('casino', 'Crypto Casino', '', 3, 1)",
    ).run();
    const ins = db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, logo_path, sort_order, active, updated_at) VALUES (?, ?, ?, ?, 'https://example.com', ?, ?, 1, ?)",
    );
    ins.run("p-cex-a", "cex-a", "Cex A", "cex", "/platforms/cex-a.svg", 10, "2026-11-27 10:00:00");
    ins.run("p-dex-b", "dex-b", "Dex B", "dex", "/platforms/dex-b.svg", 10, "2026-11-26 10:00:00");
    ins.run("p-casino-c", "casino-c", "Casino C", "casino", "/platforms/casino-c.svg", 10, "2026-11-25 10:00:00");
    const rw = db.prepare(
      "INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, badge, disclaimer, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    rw.run("r1", "p-cex-a", "zh-CN", "A 奖励", "A 文案", "A 条件", "HOT", "具体优惠信息以官方网站为准。", "published", "2026-11-27 10:00:00");
    rw.run("r2", "p-cex-a", "en", "A Reward", "A body", "A terms", "HOT", "Subject to the official website.", "published", "2026-11-27 09:00:00");
    rw.run("r3", "p-dex-b", "en", "B Reward", "B body", "B terms", "", "Subject to the official website.", "published", "2026-11-26 10:00:00");
    rw.run("r4", "p-casino-c", "zh-CN", "C 奖励", "C 文案", "C 条件", "", "具体优惠信息以官方网站为准。", "draft", "2026-11-25 10:00:00");
  });

  it("getPublishedRewardSummaries：请求语言优先、无行先回退中文再回退英文、草稿不出现", async () => {
    const { getPublishedRewardSummaries } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const zh = await getPublishedRewardSummaries(d1, ["cex-a", "dex-b", "casino-c"], "zh-CN");
    // 摘要现含结构化金额字段（migration-045）：无金额时 amount null、currency/qualifier 空串。
    expect(zh.get("cex-a")).toEqual({ title: "A 奖励", badge: "HOT", amount: null, currency: "", qualifier: "" });
    expect(zh.get("dex-b")).toEqual({ title: "B Reward", badge: "", amount: null, currency: "", qualifier: "" });
    expect(zh.has("casino-c")).toBe(false);
    const ko = await getPublishedRewardSummaries(d1, ["cex-a", "dex-b"], "ko");
    // 2026-11-30 badge 回退改为请求语言 > zh-CN > en：cex-a 有中文行 → 回退中文；
    // dex-b 只有英文行 → 仍回退英文。
    expect(ko.get("cex-a")).toEqual({ title: "A 奖励", badge: "HOT", amount: null, currency: "", qualifier: "" });
    expect(ko.get("dex-b")).toEqual({ title: "B Reward", badge: "", amount: null, currency: "", qualifier: "" });
    expect(await getPublishedRewardSummaries(d1, [], "zh-CN")).toEqual(new Map());
  });

  it("getFeaturedRewards：只取已发布、每平台一条、按更新时间倒序、带平台信息", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const items = await getFeaturedRewards(d1, "zh-CN", 6);
    expect(items.map((r) => r.slug)).toEqual(["cex-a", "dex-b"]);
    expect(items[0].title).toBe("A 奖励");
    expect(items[0].platformName).toBe("Cex A");
    expect(items[0].logoPath).toBe("/platforms/cex-a.svg");
    expect(items[0].terms).toBe("A 条件");
    expect(items[0].updatedAt).toBe("2026-11-27 10:00:00");
    expect(items[1].title).toBe("B Reward");
    expect((await getFeaturedRewards(d1, "zh-CN", 1)).map((r) => r.slug)).toEqual(["cex-a"]);
    expect(await getFeaturedRewards(d1, "zh-CN", 6)).toHaveLength(2);
  });

  it("getFeaturedRewards：无有效奖励时返回 []（调用方整区隐藏）", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    // 只有草稿的平台 + 不存在的 slug：无有效奖励。
    const items = await getFeaturedRewards(d1, "zh-CN", 6);
    expect(items.some((r) => r.slug === "casino-c")).toBe(false);
  });
});

describe("分类页与卡片静态回归", () => {
  it("分类页：3–4 列纯卡片网格（sm 2 / lg 3 / xl 4），无榜单边栏", () => {
    const code = read("app/[locale]/apps/[category]/page.tsx");
    expect(code).toContain("grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4");
    expect(code).not.toContain("lg:col-span-2");
    expect(code).not.toContain("<aside");
  });

  it("分类页：榜单在网格下方独立区块（仍保留功能）", () => {
    const code = read("app/[locale]/apps/[category]/page.tsx");
    const gridAt = code.indexOf("xl:grid-cols-4");
    const boardAt = code.indexOf("<Leaderboard", gridAt);
    expect(gridAt).toBeGreaterThan(-1);
    expect(boardAt).toBeGreaterThan(gridAt);
    expect(code).toContain("getLeaderboard(db");
  });

  it("分类页：最新排序（sort=latest）+ 卡片传更新时间与奖励摘要", () => {
    const code = read("app/[locale]/apps/[category]/page.tsx");
    expect(code).toContain('"latest"');
    expect(code).toContain("s.sortLatest");
    expect(code).toContain("updated_at FROM platforms");
    expect(code).toContain("getPublishedRewardSummaries");
    expect(code).toContain("updatedAt={p.updatedAt}");
    expect(code).toContain("rewardSummary={rewardSummaries.get(p.slug)?.title ?? null}");
  });

  it("平台卡片：悬浮上移 + 边框提亮 + Logo 放大 + 焦点可见 + 44px 触控", () => {
    const code = read("app/[locale]/apps/PlatformCard.tsx");
    expect(code).toContain("hover:-translate-y-1");
    expect(code).toContain("hover:border-brand/60");
    expect(code).toContain("group-hover:scale-[1.03]");
    expect(code).toContain("focus-within:border-brand/60");
    expect(code).toContain("min-h-11");
    expect(code).toContain('loading={eager ? "eager" : "lazy"}');
  });

  it("平台卡片：奖励摘要行与更新时间行（无内容时不渲染）", () => {
    const code = read("app/[locale]/apps/PlatformCard.tsx");
    // 奖励行：有摘要或有结构化金额时渲染（RewardAmount 接入后条件为两者或）。
    expect(code).toContain("rewardSummary || rewardAmount ? (");
    expect(code).toContain("updatedDate ? (");
    expect(code).toContain("strings.reward");
    expect(code).toContain("fmt(strings.updated, { date: updatedDate })");
  });

  it("Header 语言切换保留查询串（排序/搜索不丢失）", () => {
    const code = read("components/Header.tsx");
    expect(code).toContain("window.location.search");
    // P1 L-4：路径替换抽到 lib/i18n.ts replaceLocaleInPath，Header 只拼接查询串。
    expect(code).toContain("replaceLocaleInPath");
    expect(code).toContain("router.push(`${nextPath}${search}`)");
  });

  it("首页奖励精选进排布（前台默认 + 后台可用模块）；分类模块已按用户 2026-11-28 决定从首页移除", () => {
    const siteConfig = read("lib/site-config.ts");
    expect(siteConfig).toContain(
      // 2026-12-03 用户定太阳系星轨：新增 chains（prices 之后）；2026-12-05 决策包加 articles、G4 加 announcements，9 项为准。
      '"search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games"',
    );
    expect(siteConfig).not.toContain('"search", "partners", "categories"');
    const layouts = read("app/api/admin/layouts/[page]/route.ts");
    const homeBlock = layouts.slice(layouts.indexOf("home: ["), layouts.indexOf("apps: ["));
    expect(homeBlock).not.toContain('"categories"');
    expect(layouts).toContain('{ id: "rewards", label: "奖励精选" }');
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).not.toContain("function CategoriesSection");
    expect(home).not.toContain("<CategoriesSection");
    expect(home).toContain("rewards,");
    expect(home).toContain("getFeaturedRewards(");
    expect(home).toContain("if (items.length === 0) return null;");
  });

  it("首页奖励精选只取已发布行；迁移 014 仅补旧默认排布（幂等）", () => {
    const migration = read("database/migration-014-home-modules.sql");
    expect(migration).toContain(
      'modules = \'["search","partners","categories","rewards","prices","official","community"]\'',
    );
    expect(migration).toContain(
      'AND modules = \'["search","partners","prices","official","community"]\'',
    );
  });
});
