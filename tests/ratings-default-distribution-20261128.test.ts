/**
 * 默认评分分布 A 组实测（migration-040，2026-11-28 06:21 用户决定）。
 * 覆盖：
 * - 迁移 040：优先 7 家赌场 4.8 分 / 27 条 / 22×5★+5×4★；其余在营项目
 *   4.5 分 / 22 条 / 12×5★+10×4★；已下架（GMGN、BK8）不动；UPDATE 重复执行不变；
 * - 前台三处同一解析：getEffectiveRating / getEffectiveRatings / getRatingDistribution
 *   均走 resolvePlatformDefaults（显式星数推导评分/条数/分布）；
 * - 显式星数推导：星数与 rating/count 不一致时以星数为准；只设一列时回退按分拆分；
 * - 真实评价接管（插一条 approved 评价后取真实平均/条数/分布，删后回到默认值）；
 * - 手动锁定优先（锁定分覆盖默认分，评价数仍为默认条数，分布按手动分拆分）；
 * - 旧库缺列回退 5.0/10 条；
 * - 后台 API：GET 返回星数；POST 改星数/改评分互斥逻辑（星数胜出、只改评分清星数）、
 *   校验（缺一列/和为 0/越界/非整数/无原因均 400）、审计 before/after 含星数。
 * 内存 D1（node:sqlite）+ migration-008/017/040；后台 API 用 e-group 同款鉴权 mock。
 * W-D 方案 A（2026-11-30）：本文件只应用 migration-050 的 ALTER 建列部分
 * （不执行 050 的 UPDATE 回填），以验证 migration-040 时代的两列行
 * （22/5、12/10）在五档读路径下的兼容口径——3/2/1 星按 0 计，
 * 前台有效评分改为 35 人模拟默认（<5 条真实评价时取显式星数推导值），
 * P0-2 的“<5 条 → 评价不足”断言已按方案 A 更新；050 回填本身由
 * tests/w-d-rating-35.test.ts 覆盖。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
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

const { db, makeD1 } = await import("./fake-d1");
import {
  defaultDistribution,
  explicitStars,
  getEffectiveRating,
  getEffectiveRatings,
  getPlatformDefaults,
  getRatingDistribution,
  resolvePlatformDefaults,
} from "@/lib/ratings";

const d1 = makeD1(db);

const PRIORITY7 = ["shuffle", "bc-game", "stake", "betfury", "rainbet", "duelbits", "gamdom"];
const OTHERS = ["binance", "okx", "thrill"];

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body, text: JSON.stringify(body) };
};
const ctx = (params: { id: string }) => ({ params: Promise.resolve(params) });
const data = (b: Record<string, unknown>) => b.data as Record<string, unknown>;

type PlatformRow = {
  slug: string;
  default_rating: number | null;
  default_review_count: number | null;
  default_stars_5: number | null;
  default_stars_4: number | null;
  default_stars_3: number | null;
  default_stars_2: number | null;
  default_stars_1: number | null;
};
const platformRow = (slug: string) =>
  db.prepare("SELECT slug, default_rating, default_review_count, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE slug = ?").get(slug) as unknown as PlatformRow;

describe("A 组：migration-040 默认评分分布（lib 层）", () => {
  beforeAll(() => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES " +
        "('cex', 'CEX', '', 1, 1), ('casino', 'Casino', '', 2, 1)",
    );
    const insert = (id: string, slug: string, category: string, rating: number, count: number, active: number, deletedAt: string | null, sortOrder: number) => {
      db.exec(
        "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count, active, deleted_at, sort_order) VALUES " +
          `('${id}', '${slug}', '${slug}', '${category}', 'https://example.com', ${rating}, ${count}, ${active}, ${deletedAt === null ? "NULL" : `'${deletedAt}'`}, ${sortOrder})`,
      );
    };
    let so = 10;
    for (const slug of PRIORITY7) insert(`a-${slug}`, slug, "casino", 5.0, 10, 1, null, so += 10);
    insert("a-binance", "binance", "cex", 5.0, 10, 1, null, 10);
    insert("a-okx", "okx", "cex", 5.0, 10, 1, null, 20);
    insert("a-thrill", "thrill", "casino", 5.0, 10, 1, null, so += 10);
    // 已下架行：改前给一个可识别的非默认值，验证迁移不动它们。
    insert("a-gmgn", "gmgn", "cex", 3.3, 7, 0, "2026-11-27 00:00:00", 30);
    insert("a-bk8", "bk8", "casino", 3.3, 7, 0, "2026-11-28 00:00:00", so += 10);
    // 只应用迁移 040 的 ALTER + UPDATE 部分（UPDATE 部分单独再执行一次验幂等）。
    const mig040 = fs.readFileSync(
      path.join(process.cwd(), "database/migration-040-default-rating-distribution-20261128.sql"),
      "utf8",
    );
    const alters = mig040.slice(0, mig040.indexOf("-- 优先 7 家"));
    const updates = mig040.slice(mig040.indexOf("-- 优先 7 家"), mig040.indexOf("-- ============"));
    db.exec(alters);
    db.exec(updates);
    db.exec(updates); // UPDATE 绝对值赋值：重复执行结果不变。
    // W-D 方案 A：只应用 migration-050 的 ALTER 建列（不执行其 UPDATE 回填），
    // 使 default_stars_3/2/1 列存在；040 时代的两列行 3/2/1 星为 NULL，
    // 读路径按 0 计（兼容口径），040 回填值 22/5、12/10 保持不变。
    const mig050 = fs.readFileSync(
      path.join(process.cwd(), "database/migration-050-rating-default-stars-20261130.sql"),
      "utf8",
    );
    db.exec(mig050.slice(0, mig050.indexOf("-- 优先 7 家")));
    db.exec(`CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
      id TEXT PRIMARY KEY,
      platform_slug TEXT NOT NULL,
      manual_rating REAL NOT NULL CHECK (manual_rating >= 0 AND manual_rating <= 5),
      reason TEXT NOT NULL,
      admin_id TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reverted_at TEXT,
      reverted_by TEXT NOT NULL DEFAULT ''
    )`);
    // 迁移后新增的行：星数与 rating/count 不一致时，验证解析以星数为准。
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count, default_stars_5, default_stars_4, sort_order) " +
        "VALUES ('a-stale', 'd-stale', 'Stale', 'cex', 'https://example.com', 5.0, 10, 22, 5, 40)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count, default_stars_5, default_stars_4, sort_order) " +
        "VALUES ('a-half', 'd-half', 'Half', 'cex', 'https://example.com', 4.5, 20, 10, NULL, 50)",
    );
  });

  it("迁移 040：优先 7 家 4.8/27/22/5；其余在营 4.5/22/12/10；已下架不动", async () => {
    for (const slug of PRIORITY7) {
      expect(platformRow(slug)).toEqual({
        slug,
        default_rating: 4.8,
        default_review_count: 27,
        default_stars_5: 22,
        default_stars_4: 5,
        default_stars_3: null,
        default_stars_2: null,
        default_stars_1: null,
      });
    }
    for (const slug of OTHERS) {
      expect(platformRow(slug)).toEqual({
        slug,
        default_rating: 4.5,
        default_review_count: 22,
        default_stars_5: 12,
        default_stars_4: 10,
        default_stars_3: null,
        default_stars_2: null,
        default_stars_1: null,
      });
    }
    expect(platformRow("gmgn")).toEqual({
      slug: "gmgn",
      default_rating: 3.3,
      default_review_count: 7,
      default_stars_5: null,
      default_stars_4: null,
      default_stars_3: null,
      default_stars_2: null,
      default_stars_1: null,
    });
    expect(platformRow("bk8")).toEqual({
      slug: "bk8",
      default_rating: 3.3,
      default_review_count: 7,
      default_stars_5: null,
      default_stars_4: null,
      default_stars_3: null,
      default_stars_2: null,
      default_stars_1: null,
    });
  });

  it("优先 7 家后台默认 4.8/27 且分布 22/5；其他默认 4.5/22 且分布 12/10（后台读取口径）；前台有效评分取 35 人模拟默认（三处同一解析，方案 A）", async () => {
    // 方案 A：无真实评价时前台取模拟默认（显式星数推导值），不再是 rating null。
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getEffectiveRating(d1, "bc-game")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: 4.5, reviewCount: 22 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
    // 后台仍能读到显式星数：binance 显式 12/10（关键：(4.5, 22) 按分拆会是 11/11，显式星数必须是 12/10）。
    expect(await getPlatformDefaults(d1, "binance")).toEqual({
      defaultRating: 4.5,
      defaultReviewCount: 22,
      defaultStars5: 12,
      defaultStars4: 10,
      defaultStars3: 0,
      defaultStars2: 0,
      defaultStars1: 0,
    });
    expect(defaultDistribution(4.5, 22)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 11, 5: 11 });
    const batch = await getEffectiveRatings(d1, ["shuffle", "binance", "thrill", "no-such"]);
    expect(batch.get("shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(batch.get("binance")).toEqual({ rating: 4.5, reviewCount: 22 });
    expect(batch.get("thrill")).toEqual({ rating: 4.5, reviewCount: 22 });
    expect(batch.get("no-such")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getPlatformDefaults(d1, "shuffle")).toEqual({
      defaultRating: 4.8,
      defaultReviewCount: 27,
      defaultStars5: 22,
      defaultStars4: 5,
      defaultStars3: 0,
      defaultStars2: 0,
      defaultStars1: 0,
    });
  });

  it("显式星数推导评分（后台读取口径保留）：星数与 rating/count 不一致时以星数为准；只设一列时回退按分拆分；前台有效评分取模拟默认（方案 A）", async () => {
    // d-stale：库里 rating 5.0/count 10 是旧值，星数 22/5 → 后台推导 4.8/27；
    // 前台（方案 A）：0 条真实评价 → 模拟默认 4.8/27、分布 22/5。
    expect(await getEffectiveRating(d1, "d-stale")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "d-stale")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
    // d-half：只设了 5 星一列 → 显式分布不生效，回退 (4.5, 20) 按分拆 10/10（后台口径）；
    // 前台无模拟默认 → 评价不足（rating null、全零分布）。
    expect(await getEffectiveRating(d1, "d-half")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getRatingDistribution(d1, "d-half")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect(
      resolvePlatformDefaults({ default_rating: 5, default_review_count: 10, default_stars_5: 12, default_stars_4: 10 }),
    ).toEqual({ defaultRating: 4.5, defaultReviewCount: 22, defaultStars5: 12, defaultStars4: 10, defaultStars3: 0, defaultStars2: 0, defaultStars1: 0 });
    expect(
      resolvePlatformDefaults({ default_rating: 4.5, default_review_count: 22, default_stars_5: null, default_stars_4: null }),
    ).toEqual({ defaultRating: 4.5, defaultReviewCount: 22, defaultStars5: null, defaultStars4: null, defaultStars3: null, defaultStars2: null, defaultStars1: null });
    expect(explicitStars(22, 5)).toEqual({ stars5: 22, stars4: 5, stars3: 0, stars2: 0, stars1: 0 });
    expect(explicitStars(12, 10)).toEqual({ stars5: 12, stars4: 10, stars3: 0, stars2: 0, stars1: 0 });
    expect(explicitStars(10, null)).toBeNull();
    expect(explicitStars(0, 0)).toBeNull();
    const { summarizeRatings } = await import("@/lib/reviews");
    // P0-2：后台默认值 opts 不再影响前台汇总，0 条 → 评价不足。
    expect(
      summarizeRatings([], { defaultRating: 4.5, defaultReviewCount: 22, defaultStars5: 12, defaultStars4: 10 }),
    ).toEqual({ average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  });

  it("真实评价接管：插 approved 评价后取真实条数/分布；< 5 条仍为模拟默认；删除后回到模拟默认", async () => {
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('a-r1', 'shuffle', 5, '很好', 'A', 'approved')",
    );
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 });
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('a-r2', 'shuffle', 4, '不错', 'B', 'approved')",
    );
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
    const batch = await getEffectiveRatings(d1, ["shuffle"]);
    expect(batch.get("shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    db.exec("DELETE FROM platform_reviews WHERE platform_slug = 'shuffle'");
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
  });

  it("手动锁定优先：锁定 4.2 分时评分 4.2、条数仍 27、分布按手动分拆分；停用后恢复默认", async () => {
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) " +
        "VALUES ('a-adj1', 'shuffle', 4.2, 'A 组实测锁定', 1)",
    );
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.2, reviewCount: 27 });
    // 手动分 4.2 / 27 条 → 5 星 5 条 + 4 星 22 条（round(0.2×27)=5）。
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 22, 5: 5 });
    const batch = await getEffectiveRatings(d1, ["shuffle"]);
    expect(batch.get("shuffle")).toEqual({ rating: 4.2, reviewCount: 27 });
    db.exec("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'a-adj1'");
    // 停用锁定后恢复自动：0 条真实评价 → 35 人模拟默认 4.8/27（方案 A）。
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 27 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 22 });
  });

  it("旧库缺列回退（后台读取口径保留）：无 default_* 列时 getPlatformDefaults 按 5.0/10 条；前台有效评分仍为评价不足", async () => {    const legacy = new DatabaseSync(":memory:");
    legacy.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    legacy.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    legacy.exec(
      "INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('legacy', 'legacy', 'Legacy', 'cex', 'https://example.com')",
    );
    legacy.exec(`CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
      id TEXT PRIMARY KEY, platform_slug TEXT NOT NULL, manual_rating REAL NOT NULL,
      reason TEXT NOT NULL, admin_id TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), reverted_at TEXT, reverted_by TEXT NOT NULL DEFAULT ''
    )`);
    const legacyD1 = makeD1(legacy);
    expect(await getPlatformDefaults(legacyD1, "legacy")).toEqual({
      defaultRating: 5,
      defaultReviewCount: 10,
      defaultStars5: null,
      defaultStars4: null,
      defaultStars3: null,
      defaultStars2: null,
      defaultStars1: null,
    });
    expect(await getEffectiveRating(legacyD1, "legacy")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getRatingDistribution(legacyD1, "legacy")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect((await getEffectiveRatings(legacyD1, ["legacy"])).get("legacy")).toEqual({ rating: null, reviewCount: 0 });
  });
});

describe("A 组：后台改默认星数（API 层）", () => {
  const PLATFORM_ID = "a-dist";

  async function loginAsAdmin() {
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.GET());
    const created = await call(
      setup.POST(json({ email: "a-dist-admin@test.local", display_name: "A Dist Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const r = await call(login.POST(json({ email: "a-dist-admin@test.local", password: "Test1234" })));
    expect(r.status).toBe(200);
  }

  beforeAll(async () => {
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES ('a-dist', 'a-dist', 'Dist', 'cex', 'https://example.com', 900)",
    );
    // a-dist 在 lib 层 beforeAll 之后插入，手工补一次迁移 040 的“其余在营”拨值。
    db.exec(
      "UPDATE platforms SET default_rating = 4.5, default_review_count = 22, default_stars_5 = 12, default_stars_4 = 10 WHERE id = 'a-dist'",
    );
    await loginAsAdmin();
  });

  it("GET 返回默认星数（12/10）与推导后的评分/条数（4.5/22）", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const before = await call(ratingAdmin.GET(req(""), ctx({ id: PLATFORM_ID })));
    expect(before.status).toBe(200);
    expect(data(before.body).defaultRating).toBe(4.5);
    expect(data(before.body).defaultReviewCount).toBe(22);
    expect(data(before.body).defaultStars5).toBe(12);
    expect(data(before.body).defaultStars4).toBe(10);
    expect(data(before.body).defaultStars3).toBeNull();
    expect(data(before.body).defaultStars2).toBeNull();
    expect(data(before.body).defaultStars1).toBeNull();
  });

  it("POST 改五档星数 30/3/1/1/0 → 落库 4.8/35/30/3/1/1/0（后台口径），前台即刻跟随模拟默认（0 条真实评价 → 4.8/35），审计 before/after 含五档星数", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(json({ action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, stars1: 0, reason: "A 组实测改星数" }), ctx({ id: PLATFORM_ID })),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultRating).toBe(4.8);
    expect(data(set.body).defaultReviewCount).toBe(35);
    expect(data(set.body).defaultStars5).toBe(30);
    expect(data(set.body).defaultStars4).toBe(3);
    expect(data(set.body).defaultStars3).toBe(1);
    expect(data(set.body).defaultStars2).toBe(1);
    expect(data(set.body).defaultStars1).toBe(0);
    expect(platformRow("a-dist")).toEqual({
      slug: "a-dist",
      default_rating: 4.8,
      default_review_count: 35,
      default_stars_5: 30,
      default_stars_4: 3,
      default_stars_3: 1,
      default_stars_2: 1,
      default_stars_1: 0,
    });
    expect(await getEffectiveRating(d1, "a-dist")).toEqual({ rating: 4.8, reviewCount: 35 });
    const auditRow = db
      .prepare("SELECT before_json, after_json FROM audit_logs WHERE action = 'platform_rating.default' AND entity_id = 'a-dist' ORDER BY created_at DESC LIMIT 1")
      .get() as unknown as { before_json: string; after_json: string };
    const before = JSON.parse(auditRow.before_json) as Record<string, unknown>;
    const after = JSON.parse(auditRow.after_json) as Record<string, unknown>;
    expect(before.default_stars_5).toBe(12);
    expect(before.default_stars_4).toBe(10);
    expect(before.default_stars_3).toBeNull();
    expect(before.default_stars_2).toBeNull();
    expect(before.default_stars_1).toBeNull();
    expect(after.default_stars_5).toBe(30);
    expect(after.default_stars_4).toBe(3);
    expect(after.default_stars_3).toBe(1);
    expect(after.default_stars_2).toBe(1);
    expect(after.default_stars_1).toBe(0);
    expect(after.default_rating).toBe(4.8);
    expect(after.default_review_count).toBe(35);
  });

  it("互斥：星数与 rating/reviewCount 同发时星数胜出（推导值覆盖附带值）", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(
        json({ action: "default", stars5: 24, stars4: 7, stars3: 2, stars2: 1, stars1: 1, rating: 5.0, reviewCount: 99, reason: "A 组实测星数胜出" }),
        ctx({ id: PLATFORM_ID }),
      ),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultRating).toBe(4.5);
    expect(data(set.body).defaultReviewCount).toBe(35);
    expect(platformRow("a-dist").default_review_count).toBe(35);
  });

  it("只改评分/条数不提供星数 → 五列星数清为 NULL，改回按分拆分布", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(json({ action: "default", rating: 4.2, reason: "A 组实测只改评分清星数" }), ctx({ id: PLATFORM_ID })),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultStars5).toBeNull();
    expect(data(set.body).defaultStars4).toBeNull();
    expect(data(set.body).defaultStars3).toBeNull();
    expect(data(set.body).defaultStars2).toBeNull();
    expect(data(set.body).defaultStars1).toBeNull();
    expect(platformRow("a-dist")).toEqual({
      slug: "a-dist",
      default_rating: 4.2,
      default_review_count: 35,
      default_stars_5: null,
      default_stars_4: null,
      default_stars_3: null,
      default_stars_2: null,
      default_stars_1: null,
    });
    // 4.2/35 条按分拆：round(0.2×35)=7 条 5 星 + 28 条 4 星（后台分布口径保留）；
    // 前台 0 条真实评价且无显式星数 → 分布全 0、评分 null（“暂无评分”）。
    expect(await getRatingDistribution(d1, "a-dist")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect(await getEffectiveRating(d1, "a-dist")).toEqual({ rating: null, reviewCount: 0 });
  });

  it("校验：只给一列星数/缺一档/总和 ≠35/越界/非整数/无原因均 400，库值不变", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const before = platformRow("a-dist");
    const cases: Record<string, unknown>[] = [
      { action: "default", stars5: 22, reason: "A 组实测缺一列" },
      { action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, reason: "A 组实测缺一档" },
      { action: "default", stars5: 22, stars4: 5, stars3: 0, stars2: 0, stars1: 0, reason: "A 组实测总和 27≠35" },
      { action: "default", stars5: 0, stars4: 0, stars3: 0, stars2: 0, stars1: 0, reason: "A 组实测和为零" },
      { action: "default", stars5: 101, stars4: 0, stars3: 0, stars2: 0, stars1: 0, reason: "A 组实测越界" },
      { action: "default", stars5: 30.5, stars4: 3, stars3: 1, stars2: 1, stars1: 0, reason: "A 组实测非整数" },
      { action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, stars1: 0 },
    ];
    for (const body of cases) {
      const r = await call(ratingAdmin.POST(json(body), ctx({ id: PLATFORM_ID })));
      expect(r.status).toBe(400);
    }
    expect(platformRow("a-dist")).toEqual(before);
  });
});
