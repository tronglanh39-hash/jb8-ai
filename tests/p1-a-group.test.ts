/**
 * P1 A 组（应用目录与平台页）实测：A-1 / A-2 / A-3 / A-5 / 遗留 1 / 遗留 2。
 * A-4 / A-6 / A-7 已作废 2026-11-30 / 遗留 3（详情页整页渲染）在 tests/p1-a-platform-page.test.ts。
 * 用 vitest + node:sqlite 内存 D1 替身；组件用 react-dom/server 静态渲染。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import { createHash } from "node:crypto";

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
    headers: async () => ({ get: () => null }),
  };
});

const { db, cookieJar } = await import("./fake-d1");
const { makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};

describe("A-1：计数模板拆分（countParts）", () => {
  it("按 {count} 拆前/数字/后三段；无占位符时整段作 after", async () => {
    const { countParts } = await import("@/lib/apps-strings");
    expect(countParts("{count} reviews", 22)).toEqual({ before: "", count: "22", after: " reviews" });
    expect(countParts("Hotness {count}", 1021)).toEqual({ before: "Hotness ", count: "1021", after: "" });
    expect(countParts("浏览", 5)).toEqual({ before: "", count: "5", after: "浏览" });
  });
});

describe("A-2：分类页排序（评分 → sort_order → 评价数，用户已定）", () => {
  it("同分时 sort_order 优先于评价数；评分 null 最低；clicks/latest/name 口径不变", async () => {
    const { sortPlatformItems } = await import("@/lib/platform-sort");
    const items = [
      { rating: 4.5, reviewCount: 100, clicks: 5, sortOrder: 30, updatedAt: "2026-01-01", name: "B" },
      { rating: 4.5, reviewCount: 3, clicks: 9, sortOrder: 10, updatedAt: "2026-01-03", name: "A" },
      { rating: null, reviewCount: 999, clicks: 99, sortOrder: 5, updatedAt: "2026-01-02", name: "C" },
      { rating: 4.8, reviewCount: 1, clicks: 1, sortOrder: 99, updatedAt: "2026-01-01", name: "D" },
    ];
    // 旧口径（评分 → 评价数 → sort_order）会把 B（100 条）排在 A（3 条）前面；
    // 新口径 A（sort_order 10）先于 B（sort_order 30）。
    expect(sortPlatformItems(items, "rating").map((p) => p.name)).toEqual(["D", "A", "B", "C"]);
    expect(sortPlatformItems(items, "clicks").map((p) => p.name)).toEqual(["C", "A", "B", "D"]);
    expect(sortPlatformItems(items, "latest").map((p) => p.name)).toEqual(["A", "C", "B", "D"]);
    expect(sortPlatformItems(items, "name").map((p) => p.name)).toEqual(["A", "B", "C", "D"]);
    // 同分同 sort_order 时评价数多的在前。
    const tie = [
      { rating: 4.5, reviewCount: 2, clicks: 0, sortOrder: 10, updatedAt: null, name: "X" },
      { rating: 4.5, reviewCount: 9, clicks: 0, sortOrder: 10, updatedAt: null, name: "Y" },
    ];
    expect(sortPlatformItems(tie, "rating").map((p) => p.name)).toEqual(["Y", "X"]);
  });
});

describe("A-3：榜单最小样本阈值", () => {
  it("阈值常量为 3；<3 不可展示，>=3 可展示", async () => {
    const { LEADERBOARD_MIN_CLICKS_TO_SHOW, isLeaderboardClickVisible } = await import("@/lib/leaderboard");
    expect(LEADERBOARD_MIN_CLICKS_TO_SHOW).toBe(3);
    expect(isLeaderboardClickVisible(2)).toBe(false);
    expect(isLeaderboardClickVisible(3)).toBe(true);
    expect(isLeaderboardClickVisible(7)).toBe(true);
    expect(isLeaderboardClickVisible(9)).toBe(true);
    expect(isLeaderboardClickVisible(1021)).toBe(true);
  });

  it("Leaderboard 渲染：小样本行隐藏数字（只显示排名 + 占位），达标行显示数字；最大点击 <10 时下方显示小样本说明", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { default: Leaderboard } = await import("@/components/Leaderboard");
    const strings = {
      title: "Click Leaderboard",
      rangeToday: "Today",
      rangeWeek: "This week",
      rangeMonth: "This month",
      rangeAria: "Time range",
      collapse: "Collapse",
      expand: "Expand",
      loading: "Loading…",
      noData: "No data yet",
      note: "Ranked by deduplicated clicks. Default range: {range}.",
      rankUp: "Up {count}",
      rankDown: "Down {count}",
      smallSample: "Sample too small to show",
      smallSampleNote: "Click sample is still small — numbers are for reference only.",
    };
    // 生产周榜口径：BC.GAME 7、Shuffle 5、Stake 2。
    const html = renderToStaticMarkup(
      createElement(Leaderboard, {
        locale: "en",
        initialItems: [
          { slug: "bc-game", name: "BC.GAME", clicks: 7 },
          { slug: "shuffle", name: "Shuffle", clicks: 5 },
          { slug: "stake", name: "Stake", clicks: 2 },
        ],
        initialRange: "week",
        defaultRange: "week",
        strings,
      }),
    );
    expect(html).toContain("BC.GAME");
    expect(html).toContain("Shuffle");
    expect(html).toContain("Stake");
    // 达标行：数字 7、5 出现。
    expect(html).toContain(">7<");
    expect(html).toContain(">5<");
    // 小样本行：数字 2 只出现一次（第 2 名的排名），不作点击数显示；
    // 显示占位 + aria-label。
    expect(html.split(">2<").length - 1).toBe(1);
    expect(html).toContain("Sample too small to show");
    // 最大点击 7 < 10：榜单下方显示可见的小样本说明。
    expect(html).toContain("Click sample is still small");
  });

  it("Leaderboard 渲染：最大点击 >=10 时不显示小样本说明", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { default: Leaderboard } = await import("@/components/Leaderboard");
    const strings = {
      title: "Click Leaderboard",
      rangeToday: "Today",
      rangeWeek: "This week",
      rangeMonth: "This month",
      rangeAria: "Time range",
      collapse: "Collapse",
      expand: "Expand",
      loading: "Loading…",
      noData: "No data yet",
      note: "Ranked by deduplicated clicks. Default range: {range}.",
      rankUp: "Up {count}",
      rankDown: "Down {count}",
      smallSample: "Sample too small to show",
      smallSampleNote: "Click sample is still small — numbers are for reference only.",
    };
    const html = renderToStaticMarkup(
      createElement(Leaderboard, {
        locale: "en",
        initialItems: [
          { slug: "bc-game", name: "BC.GAME", clicks: 12 },
          { slug: "shuffle", name: "Shuffle", clicks: 5 },
        ],
        initialRange: "week",
        defaultRange: "week",
        strings,
      }),
    );
    expect(html).toContain(">12<");
    expect(html).toContain(">5<");
    expect(html).not.toContain("Click sample is still small");
  });
});

describe("P0 遗留 1 + A-1：PlatformCard 数字区", () => {
  it("暂无评分只出现一次；数字与单位拆成独立元素并带 aria-label", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { default: PlatformCard } = await import("@/app/[locale]/apps/PlatformCard");
    const strings = {
      noRating: "No rating yet",
      noReviews: "No reviews yet",
      reviews: "{count} reviews",
      clicks: "{count} clicks",
      views: "{count} views",
      hotness: "Hotness {count}",
      viewDetails: "View details",
      brandAlt: "{name} brand logo",
      reward: "Reward",
      updated: "Updated {date}",
      adultOnly: "18+",
      insufficientReviews: "Not enough reviews",
      tagFallback: "Shown in English (translation pending)",
    };
    const platform = {
      slug: "stake",
      name: "Stake",
      tagline: "Crypto casino and sportsbook",
      description: "A well-known crypto entertainment platform.",
      logoPath: "/platforms/stake.svg",
      category: "casino",
      isAdult: false,
    };
    const insufficient = renderToStaticMarkup(
      createElement(PlatformCard, {
        locale: "en",
        platform,
        rating: null,
        reviewCount: 2,
        clicks: 643,
        views: 0,
        hotness: 1021,
        strings,
        categoryLabel: "Crypto Casino",
      }),
    );
    // W-D 评分规约（方案 A）：无评分时显示 strings.noRating（“暂无评分”），
    // 不再显示“评价不足”；同一卡片只出现一次（旧实现出现两次）。
    expect(insufficient.split("No rating yet").length - 1).toBe(1);
    expect(insufficient).not.toContain("Not enough reviews");
    // A-1：热度 1021 与点击 643 各自带 aria-label，不再粘成 "1021643"。
    expect(insufficient).toContain('aria-label="Hotness 1021"');
    expect(insufficient).toContain('aria-label="643 clicks"');
    expect(insufficient).not.toContain("1021643");
    // 有数字时：评分 4.5 与 22 条评价各自带 aria-label。
    const rated = renderToStaticMarkup(
      createElement(PlatformCard, {
        locale: "en",
        platform,
        rating: 4.5,
        reviewCount: 22,
        clicks: 643,
        views: 0,
        hotness: 0,
        strings,
        categoryLabel: "Crypto Casino",
      }),
    );
    expect(rated).toContain('aria-label="22 reviews"');
    expect(rated).toContain('aria-label="643 clicks"');
    expect(rated).toContain("4.5");
    expect(rated).not.toContain("Not enough reviews");
    // 30s：用例内动态 import PlatformCard 组件，全量并行负载下转换偶超默认 5s，断言本身不变。
  }, 30000);
});

describe("A-7 已作废（2026-11-30 用户纠正）：前台不再显示来源域名", () => {
  it("rewardSourceHostname 已删除；前台只显示核验日期，不渲染来源域名/链接", async () => {
    const rewards = await import("@/lib/rewards");
    expect("rewardSourceHostname" in rewards).toBe(false);
  });
});

describe("A-5：Turnstile 未配置时跳过校验", () => {
  it("无密钥时 verify 返回 configured:false；isTurnstileConfigured 为 false", async () => {
    const { verifyTurnstileToken, isTurnstileConfigured } = await import("@/lib/turnstile");
    expect(isTurnstileConfigured()).toBe(false);
    expect(await verifyTurnstileToken(null)).toEqual({ configured: false, ok: true });
    expect(await verifyTurnstileToken("any-token")).toEqual({ configured: false, ok: true });
  });
});

describe("P1 遗留 2：后台评分面板与前台同口径", () => {
  beforeAll(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
      id TEXT PRIMARY KEY, platform_slug TEXT NOT NULL,
      manual_rating REAL NOT NULL CHECK (manual_rating >= 0 AND manual_rating <= 5),
      reason TEXT NOT NULL, admin_id TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reverted_at TEXT, reverted_by TEXT NOT NULL DEFAULT ''
    )`);
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES " +
        "('seed_l2a', 'l2a', 'L2 A', 'cex', 'https://example.com/a', 10)," +
        "('seed_l2b', 'l2b', 'L2 B', 'cex', 'https://example.com/b', 20)," +
        "('seed_l2c', 'l2c', 'L2 C', 'cex', 'https://example.com/c', 30)",
    );
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('l2a1', 'l2a', 5, '很好', 'A', 'approved')," +
        "('l2a2', 'l2a', 4, '不错', 'B', 'approved')," +
        "('l2b1', 'l2b', 5, '很好', 'A', 'approved')," +
        "('l2b2', 'l2b', 4, '不错', 'B', 'approved')," +
        "('l2b3', 'l2b', 5, '很好', 'C', 'approved')," +
        "('l2b4', 'l2b', 4, '不错', 'D', 'approved')," +
        "('l2b5', 'l2b', 5, '很好', 'E', 'approved')," +
        "('l2c1', 'l2c', 5, '很好', 'A', 'approved')," +
        "('l2c2', 'l2c', 4, '不错', 'B', 'approved')",
    );
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, admin_id, active) VALUES " +
        "('l2adj', 'l2c', 3.7, '测试锁定', 'admin1', 1)",
    );
    // 管理员会话：直接插 admin_users + admin_sessions（guard 用）。
    db.exec(
      "INSERT OR IGNORE INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at) " +
        "VALUES ('admin-l2', 'admin-l2@test.local', 'Admin L2', 'x', 'y', 'super_admin', 'active', '2026-01-01T00:00:00.000Z')",
    );
    const hash = createHash("sha256").update("l2-admin-token").digest("hex");
    db.exec(
      "INSERT OR IGNORE INTO admin_sessions (id, user_id, token_hash, expires_at) VALUES " +
        `('sess-l2', 'admin-l2', '${hash}', '2099-01-01T00:00:00.000Z')`,
    );
    cookieJar.set("jb8_admin_session", "l2-admin-token");
  });

  it("GET：<5 条真实评价 → effectiveRating null、displayReviewCount 为真实数；与 getEffectiveRating 一致", async () => {
    const route = await import("@/app/api/admin/platforms/[id]/rating/route");
    const { getEffectiveRating } = await import("@/lib/ratings");
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
    const a = await call(route.GET(req(""), ctx("seed_l2a")));
    expect(a.status).toBe(200);
    // 后台 ok() 信封为 { ok:true, data }。
    const dataA = (a.body as unknown as { data: { effectiveRating: number | null; displayReviewCount: number; reviewCount: number } }).data;
    expect(dataA.effectiveRating).toBeNull();
    expect(dataA.displayReviewCount).toBe(2);
    expect(dataA.reviewCount).toBe(2);
    // 与前台 lib 口径逐项一致。
    expect(dataA.effectiveRating).toBe((await getEffectiveRating(d1, "l2a")).rating);
    expect(dataA.displayReviewCount).toBe((await getEffectiveRating(d1, "l2a")).reviewCount);
    // 5 条真实评价 → 真实平均分 4.6。
    const b = await call(route.GET(req(""), ctx("seed_l2b")));
    const dataB = (b.body as unknown as { data: { effectiveRating: number | null; displayReviewCount: number } }).data;
    expect(dataB.effectiveRating).toBe(4.6);
    expect(dataB.displayReviewCount).toBe(5);
    expect(dataB.effectiveRating).toBe((await getEffectiveRating(d1, "l2b")).rating);
    // 手动锁定 3.7 + 2 条真实评价 → 锁定分 + 真实条数。
    const c = await call(route.GET(req(""), ctx("seed_l2c")));
    const dataC = (c.body as unknown as { data: { effectiveRating: number | null; displayReviewCount: number; lockedManual: boolean } }).data;
    expect(dataC.effectiveRating).toBe(3.7);
    expect(dataC.displayReviewCount).toBe(2);
    expect(dataC.lockedManual).toBe(true);
  });
});
