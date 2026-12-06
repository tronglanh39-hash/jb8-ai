/**
 * I1：7 家赌场优先展示（2026-11-28 04:49 用户决定）实测。
 * 目标顺序（BK8 下架后 15 家口径；BK8 下架由 I2 组做，migration-037，
 * 静态种子已为 43 家）：
 *   优先 7 家：shuffle、bc-game、stake、betfury、rainbet、duelbits、gamdom
 *   其余 8 家：thrill、betpanda、cloudbet、dexsport、roobet、rollbit、
 *     sportsbet、fortunejack（按原相对顺序顺延）
 *   BK8：静态种子已无此行；migration-036 的 bk8=160 行只作用于
 *   036 先于 037 应用时仍存在的旧行（拨到赌场末尾），037 先行时为
 *   no-op，本文件以插桩行验证两种部署顺序都安全。
 *
 * 内存 D1（node:sqlite）：d1-schema（fake-d1）+ migration-003/008/017
 * （评分读路径要用的表与列）+ seedIfEmpty（43 家平台）→ 先把赌场
 * sort_order 复原为旧种子值（模拟线上 D1 迁移前状态）→ 应用
 * migration-036 两遍（幂等）→ 应用 migration-040 一次（默认评分分布，
 * 2026-11-28 06:21 用户决定：优先 7 家 4.8 分 / 27 条 / 22×5★+5×4★，
 * 其余在营项目 4.5 分 / 22 条 / 12×5★+10×4★；040 的 ALTER 只可执行
 * 一次，故此处只应用一遍，不像 036 那样应用两遍）→ 应用 migration-050
 * 的 ALTER 建列部分（W-D 方案 A 2026-11-30：只建 default_stars_3/2/1 三列，
 * 不执行 050 的 UPDATE 回填；040 时代的两列行 3/2/1 星为 NULL，读路径按 0 计，
 * 前台有效评分改为 35 人模拟默认——P0-2 的“<5 条 → 评价不足”断言已按方案 A 更新）。
 * 只用本地库，不动线上 D1。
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

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: unknown[] };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

/** 优先 7 家（用户决定顺序）。 */
const PRIORITY = ["shuffle", "bc-game", "stake", "betfury", "rainbet", "duelbits", "gamdom"];
/** 其余 8 家（原相对顺序顺延）。 */
const REST = ["thrill", "betpanda", "cloudbet", "dexsport", "roobet", "rollbit", "sportsbet", "fortunejack"];
/** BK8 下架后 15 家目标顺序。 */
const TARGET15 = [...PRIORITY, ...REST];
/** 迁移前旧顺序（旧种子值对应的数组顺序，不含 BK8）。 */
const OLD15 = [
  "bc-game", "stake", "shuffle", "thrill", "betfury", "betpanda", "rainbet",
  "cloudbet", "dexsport", "roobet", "duelbits", "rollbit", "gamdom", "sportsbet", "fortunejack",
];
/** 旧种子 sort_order（lib/d1.ts 按旧数组顺序逐分类重编号 10/20/…）。 */
const OLD_SORT: Record<string, number> = {
  "bc-game": 10, stake: 20, shuffle: 30, thrill: 40, bk8: 50, betfury: 60,
  betpanda: 70, rainbet: 80, cloudbet: 90, dexsport: 100, roobet: 110,
  duelbits: 120, rollbit: 130, gamdom: 140, sportsbet: 150, fortunejack: 160,
};
/** 迁移后目标 sort_order（16 家，含待下架 BK8）。 */
const NEW_SORT: Record<string, number> = {
  shuffle: 10, "bc-game": 20, stake: 30, betfury: 40, rainbet: 50,
  duelbits: 60, gamdom: 70, thrill: 80, betpanda: 90, cloudbet: 100,
  dexsport: 110, roobet: 120, rollbit: 130, sportsbet: 140, fortunejack: 150, bk8: 160,
};

type CasinoRow = { slug: string; sort_order: number };
function casinoOrder(): string[] {
  return (
    db
      .prepare(
        "SELECT slug FROM platforms WHERE category = 'casino' AND deleted_at IS NULL ORDER BY sort_order, slug",
      )
      .all() as CasinoRow[]
  ).map((r) => r.slug);
}
function casinoSort(): Map<string, number> {
  return new Map(
    (
      db
        .prepare("SELECT slug, sort_order FROM platforms WHERE category = 'casino'")
        .all() as CasinoRow[]
    ).map((r) => [r.slug, r.sort_order]),
  );
}

/** 迁移前快照（复原旧值后、应用 migration-036 前）。 */
let beforeOrder: string[] = [];
const beforeContent = new Map<string, string>();

describe("I1：7 家赌场优先展示 migration-036（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql")); // platform_rating_adjustments 表
    db.exec(read("database/migration-008-default-rating.sql")); // default_rating 列
    db.exec(read("database/migration-017-default-ratings.sql")); // default_review_count 列
    const { seedIfEmpty } = await import("@/lib/d1");
    await seedIfEmpty(makeD1(db)); // 43 家平台（静态种子已无 BK8，先复原旧值）
    // 本文件建模 2026-11-28 状态：当时 sportsbet 尚在营；2026-12-03 下线后
    // 种子不再把它写成 active=1（lane platform-active-fallback-fix），此处
    // 显式恢复当时的在营状态，只为复原迁移前夹具。
    db.prepare("UPDATE platforms SET active = 1 WHERE slug = 'sportsbet'").run();
    // 逐条改回旧值会撞 (category, sort_order) 唯一索引（新值是旧值的重排），
    // 故与 migration-036 同款两步法：先整体偏移，再逐家定值。
    db.prepare("UPDATE platforms SET sort_order = sort_order + 1000000 WHERE category = 'casino'").run();
    for (const [slug, sort] of Object.entries(OLD_SORT)) {
      db.prepare("UPDATE platforms SET sort_order = ? WHERE slug = ?").run(sort, slug);
    }
    beforeOrder = casinoOrder();
    for (const r of db
      .prepare(
        "SELECT slug, tagline, description, official_url, affiliate_url, featured FROM platforms WHERE category = 'casino'",
      )
      .all() as Array<Record<string, unknown>>) {
      beforeContent.set(
        String(r.slug),
        JSON.stringify([r.tagline, r.description, r.official_url, r.affiliate_url, r.featured]),
      );
    }
    // 迁移本身：应用两遍，验证幂等。
    db.exec(read("database/migration-036-casino-priority-20261128.sql"));
    db.exec(read("database/migration-036-casino-priority-20261128.sql"));
    // 默认评分分布（migration-040，2026-11-28 06:21 用户决定）：只应用一次。
    // 040 的 ALTER TABLE ADD COLUMN 无 IF NOT EXISTS 守卫，重复执行会在
    // 第二条 ALTER 报错退出，故不像 036 那样应用两遍；UPDATE 部分本身是
    // 绝对值赋值、重复执行结果不变（A 组已在
    // tests/ratings-default-distribution-20261128.test.ts 验过 UPDATE 幂等）。
    db.exec(read("database/migration-040-default-rating-distribution-20261128.sql"));
    // W-D 方案 A：只应用 migration-050 的 ALTER 建列（不执行其 UPDATE 回填），
    // 使 default_stars_3/2/1 列存在；040 时代的两列行 3/2/1 星为 NULL，
    // 读路径按 0 计（兼容口径），040 回填值 22/5、12/10 保持不变。
    const mig050 = read("database/migration-050-rating-default-stars-20261130.sql");
    db.exec(mig050.slice(0, mig050.indexOf("-- 优先 7 家")));
    // 后台登录（PATCH 改序用；与 tests/admin-api.test.ts 同款流程）。
    const setup = await import("@/app/api/admin/setup/route");
    const s = await call(setup.GET());
    expect(s.body.ok).toBe(true);
    const created = await call(
      setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("静态种子：赌场数组顺序与静态 sortOrder 即目标顺序（新库种子与静态回退一致）；BK8 已下线，不在种子内", async () => {
    const { PLATFORMS } = await import("@/lib/data/platforms");
    expect(PLATFORMS).toHaveLength(43);
    expect(PLATFORMS.some((p) => p.slug === "bk8")).toBe(false);
    const casino = PLATFORMS.filter((p) => p.category === "casino");
    expect(casino.map((p) => p.slug)).toEqual(TARGET15);
    expect(casino.map((p) => p.sortOrder)).toEqual(TARGET15.map((s) => NEW_SORT[s]));
  });

  it("迁移前为旧顺序；迁移后（两遍）15 家为目标顺序；BK8 旧行两种部署顺序下都安全", () => {
    expect(beforeOrder.filter((s) => s !== "bk8")).toEqual(OLD15);
    expect(casinoOrder()).toEqual(TARGET15);
    const sort = casinoSort();
    for (const slug of TARGET15) expect(sort.get(slug)).toBe(NEW_SORT[slug]);
    // 部署顺序探针：036 先于 037 时，库里仍有 BK8 旧行。把 15 家复原为
    // 旧值（两步偏移避唯一索引冲突），插回 BK8 旧行（50），再跑一遍 036：
    db.prepare("UPDATE platforms SET sort_order = sort_order + 1000000 WHERE category = 'casino' AND deleted_at IS NULL").run();
    for (const [slug, sort] of Object.entries(OLD_SORT)) {
      if (slug === "bk8") continue;
      db.prepare("UPDATE platforms SET sort_order = ? WHERE slug = ?").run(sort, slug);
    }
    db.prepare(
      "INSERT INTO platforms (id, slug, name, category, official_url, sort_order) VALUES ('seed_bk8', 'bk8', 'BK8', 'casino', 'https://www.bk8.com', 50)",
    ).run();
    db.exec(read("database/migration-036-casino-priority-20261128.sql"));
    expect(casinoSort().get("bk8")).toBe(160);
    expect(casinoOrder()).toEqual([...TARGET15, "bk8"]);
    db.prepare("UPDATE platforms SET active = 0, deleted_at = datetime('now') WHERE slug = 'bk8'").run();
    expect(casinoOrder()).toEqual(TARGET15);
    const bk8 = db
      .prepare("SELECT active, deleted_at FROM platforms WHERE slug = 'bk8'")
      .get() as { active: number; deleted_at: string | null };
    expect(bk8.active).toBe(0);
    expect(bk8.deleted_at).not.toBeNull();
  });

  it("迁移只改 sort_order：内容、链接、featured 一字不动", () => {
    for (const r of db
      .prepare(
        "SELECT slug, tagline, description, official_url, affiliate_url, featured FROM platforms WHERE category = 'casino' AND deleted_at IS NULL",
      )
      .all() as Array<Record<string, unknown>>) {
      expect(JSON.stringify([r.tagline, r.description, r.official_url, r.affiliate_url, r.featured])).toBe(
        beforeContent.get(String(r.slug)),
      );
    }
  });

  it("分类页默认排序（方案 A：有效评分 → 真实评价数 → sort_order）：无真实评价时全部取 35 人模拟默认（优先 7 家 4.8/27、其余 4.5/22），顺序仍为目标顺序，前 7 位仍为优先 7 家且顺序一致，其余 8 家在后", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { getEffectiveRatings } = await import("@/lib/ratings");
    const d1 = makeD1(db);
    const list = await getPlatforms("zh-CN", "casino");
    expect(list.map((p) => p.slug)).toEqual(TARGET15);
    const ratings = await getEffectiveRatings(d1, TARGET15);
    // 方案 A：migration-040 默认分布（显式星数推导 4.8/27、4.5/22）在真实评价
    // <5 条时作为 35 人模拟默认参与前台评分与排序；15 家均无 approved 真实评价。
    for (const slug of PRIORITY) {
      expect(ratings.get(slug)).toEqual({ rating: 4.8, reviewCount: 27 });
    }
    for (const slug of REST) {
      expect(ratings.get(slug)).toEqual({ rating: 4.5, reviewCount: 22 });
    }
    // 与 app/[locale]/apps/[category]/page.tsx 默认 sort=rating 同款比较器
    //（新 tiebreak：有效评分 → 真实评价数 → sort_order）。
    const items = list.map((p) => ({
      ...p,
      rating: ratings.get(p.slug)?.rating ?? null,
      reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
    }));
    items.sort(
      (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviewCount - a.reviewCount || a.sortOrder - b.sortOrder,
    );
    expect(items.map((p) => p.slug)).toEqual(TARGET15);
    expect(items.slice(0, 7).map((p) => p.slug)).toEqual(PRIORITY);
    expect(items.slice(7).map((p) => p.slug)).toEqual(REST);
  });

  it("默认评分分布（migration-040 库值仍在，方案 A 起作为 35 人模拟默认影响前台分布）：优先 7 家库值 5★=22、4★=5，其余 8 家 5★=12、4★=10；前台分布 0 条真实评价时取显式星数分布", async () => {
    const { getRatingDistribution } = await import("@/lib/ratings");
    const d1 = makeD1(db);
    // 库值直查：显式星数两列确已按 040 落库（评分/条数由星数推导写入）。
    for (const slug of PRIORITY) {
      const row = db
        .prepare(
          "SELECT default_rating AS rating, default_review_count AS count, default_stars_5 AS s5, default_stars_4 AS s4 FROM platforms WHERE slug = ?",
        )
        .get(slug) as { rating: number; count: number; s5: number; s4: number };
      expect(row).toEqual({ rating: 4.8, count: 27, s5: 22, s4: 5 });
      // 方案 A：无 approved 真实评价时前台分布取显式星数分布（22/5）。
      expect(await getRatingDistribution(d1, slug)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
    }
    for (const slug of REST) {
      const row = db
        .prepare(
          "SELECT default_rating AS rating, default_review_count AS count, default_stars_5 AS s5, default_stars_4 AS s4 FROM platforms WHERE slug = ?",
        )
        .get(slug) as { rating: number; count: number; s5: number; s4: number };
      expect(row).toEqual({ rating: 4.5, count: 22, s5: 12, s4: 10 });
      // 关键：(4.5, 22) 按分拆会是 11/11，显式星数必须是 12/10（库值口径保留）。
      expect(await getRatingDistribution(d1, slug)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 10, 5: 12 });
    }
  });

  it("展示点击数：分类页 items 经 applyPlatformDisplayOverrides 后 displayClicks 全部落在 300–1200、每家不同，且真实 clicks 不受影响", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { getClickCounts } = await import("@/lib/leaderboard");
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const { seededDisplayClicks } = await import("@/lib/display-views");
    const d1 = makeD1(db);
    // 真实点击事件（platform_clicks 去重实数，周口径）：shuffle 3 次
    //（v1 今天 + v1 昨天 + v2 今天）、bc-game 1 次（v9 今天），其余 0 次。
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const click = db.prepare(
      "INSERT INTO platform_clicks (id, platform_slug, click_type, viewer_hash, day) VALUES (?, ?, 'card', ?, ?)",
    );
    click.run("i1c-1", "shuffle", "v1", today);
    click.run("i1c-2", "shuffle", "v1", yesterday);
    click.run("i1c-3", "shuffle", "v2", today);
    click.run("i1c-4", "bc-game", "v9", today);
    try {
      const list = await getPlatforms("zh-CN", "casino");
      expect(list.map((p) => p.slug)).toEqual(TARGET15);
      const clicks = await getClickCounts(d1, TARGET15, "week");
      expect(clicks.get("shuffle")).toBe(3);
      expect(clicks.get("bc-game")).toBe(1);
      expect(clicks.get("stake")).toBe(0);
      // 与 app/[locale]/apps/[category]/page.tsx 同款组装：真实 clicks 先
      // 挂上，展示字段置 0 后由 applyPlatformDisplayOverrides 填种子值。
      const items = list.map((p) => ({
        ...p,
        clicks: clicks.get(p.slug) ?? 0,
        views: 0,
        hotness: 0,
        displayClicks: 0,
      }));
      const clicksBefore = new Map(items.map((p) => [p.slug, p.clicks]));
      await applyPlatformDisplayOverrides(d1, items);
      const displayValues = items.map((p) => p.displayClicks);
      for (const p of items) {
        expect(Number.isInteger(p.displayClicks)).toBe(true);
        expect(p.displayClicks).toBeGreaterThanOrEqual(300);
        expect(p.displayClicks).toBeLessThanOrEqual(1200);
        // 无手动锁定时展示点击数即按 slug 生成的种子默认值。
        expect(p.displayClicks).toBe(seededDisplayClicks(p.slug));
        // 真实 clicks 一字不动：展示值绝不污染真实点击统计与 sort=clicks。
        expect(p.clicks).toBe(clicksBefore.get(p.slug));
        // 浏览量与热度同为种子默认值 300–1200（H1/H1b 口径，本文件只验区间）。
        expect(p.views).toBeGreaterThanOrEqual(300);
        expect(p.views).toBeLessThanOrEqual(1200);
        expect(p.hotness).toBeGreaterThanOrEqual(300);
        expect(p.hotness).toBeLessThanOrEqual(1200);
      }
      expect(new Set(displayValues).size).toBe(15);
      expect(items.find((p) => p.slug === "shuffle")?.clicks).toBe(3);
      expect(items.find((p) => p.slug === "bc-game")?.clicks).toBe(1);
    } finally {
      db.exec("DELETE FROM platform_clicks WHERE id LIKE 'i1c-%'");
    }
  });

  it("真实评价接管：bc-game 插一条 approved 5★ 后分布 1×5★、有效评分仍为模拟默认 4.8/27（<5 条），其他平台同样取模拟默认；删除后恢复模拟默认", async () => {
    const { getEffectiveRating, getEffectiveRatings, getRatingDistribution } = await import("@/lib/ratings");
    const d1 = makeD1(db);
    // 模拟线上 BC.GAME 唯一真实评价（用户“555”，2026-11-25，approved 5★；线上该行已于 P0-2 驳回，此处仅作夹具）。
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('i1-r1', 'bc-game', 5, '遭够了兄弟们', '555', 'approved')",
    );
    try {
      expect(await getEffectiveRating(d1, "bc-game")).toEqual({ rating: 4.8, reviewCount: 27 });
      expect(await getRatingDistribution(d1, "bc-game")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 });
      const batch = await getEffectiveRatings(d1, ["bc-game", "shuffle", "thrill"]);
      expect(batch.get("bc-game")).toEqual({ rating: 4.8, reviewCount: 27 });
      // 其他平台不受影响，同样取模拟默认（方案 A：默认值参与前台评分）。
      expect(batch.get("shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
      expect(batch.get("thrill")).toEqual({ rating: 4.5, reviewCount: 22 });
      expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
    } finally {
      db.exec("DELETE FROM platform_reviews WHERE id = 'i1-r1'");
    }
    // 删除后回到模拟默认（真实评价接管是可逆的，不锁死默认值）。
    expect(await getEffectiveRating(d1, "bc-game")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "bc-game")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
  });

  it("首页轮播：赌场段前 7 位为优先 7 家，整段 15 家为目标顺序，且 7 家是轮播最前 7 张卡", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { getHomeCarouselCategories } = await import("@/lib/site-config");
    const d1 = makeD1(db);
    expect(await getHomeCarouselCategories(d1)).toEqual(["cex", "dex", "casino"]);
    const platforms = await getPlatforms("zh-CN");
    const cats = await getHomeCarouselCategories(d1);
    // 与 app/[locale]/(home)/page.tsx 同款过滤：只留后台配置的分类，顺序即 getPlatforms 顺序。
    const carousel = platforms.filter((p) => cats.includes(p.category));
    const casinoSegment = carousel.filter((p) => p.category === "casino");
    expect(casinoSegment.map((p) => p.slug)).toEqual(TARGET15);
    expect(carousel.slice(0, 7).map((p) => p.slug)).toEqual(PRIORITY);
  });

  it("后台改顺序后前台生效：PATCH thrill sort_order=15 置顶到第 2 位，改回 80 后恢复目标顺序", async () => {
    const patch = await import("@/app/api/admin/platforms/[id]/route");
    const { getPlatforms } = await import("@/lib/content");
    const moved = await call(
      patch.PATCH(json({ sort_order: 15 }, "PATCH"), ctx({ id: "seed_thrill" })),
    );
    expect(moved.status).toBe(200);
    expect((moved.body.data as { sort_order: number }).sort_order).toBe(15);
    const afterMove = (await getPlatforms("zh-CN", "casino")).map((p) => p.slug);
    expect(afterMove).toEqual([
      "shuffle", "thrill", "bc-game", "stake", "betfury", "rainbet", "duelbits", "gamdom",
      "betpanda", "cloudbet", "dexsport", "roobet", "rollbit", "sportsbet", "fortunejack",
    ]);
    const back = await call(
      patch.PATCH(json({ sort_order: 80 }, "PATCH"), ctx({ id: "seed_thrill" })),
    );
    expect(back.status).toBe(200);
    expect((await getPlatforms("zh-CN", "casino")).map((p) => p.slug)).toEqual(TARGET15);
    const audits = db
      .prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'platform.update' AND entity_id = 'seed_thrill'")
      .get() as { n: number };
    expect(audits.n).toBe(2);
  });
});
