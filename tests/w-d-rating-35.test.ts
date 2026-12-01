/**
 * W-D 35 人模拟评分实测（方案 A，用户 2026-11-30 12:24 选定；
 * 规约见 docs/RATING_35_SPEC_20261130.md §3 方案 A、§5 清单第 5 项）。
 * 覆盖：
 * - 迁移 050：优先 7 家赌场 4.8 分 / 35 条 / 30×5★+3×4★+1×3★+1×2★+0×1★；
 *   其余在营项目 4.5 分 / 35 条 / 24×5★+7×4★+2×3★+1×2★+1×1★；
 *   已下架（GMGN、BK8）不动；UPDATE 重复执行不变；
 * - 两档分布验算：总和 35、加权均分与展示分一致（167/35→4.8、157/35→4.5）；
 * - 前台三处同一解析：getEffectiveRating / getEffectiveRatings /
 *   getRatingDistribution 真实 <5 条时返回模拟默认（评分 + 35 条 + 显式分布）；
 * - 真实 ≥5 条接管（4 条仍模拟默认，第 5 条起真实均分；pending 不计入；删后回到模拟默认）；
 * - 手动锁定优先（锁定分覆盖模拟默认，评价数仍为默认条数/真实数；停用后回到模拟默认）；
 * - “暂无评分”仅无默认时出现（五列星数全空的平台行与未知 slug → rating null；
 *   回填后的在营平台永不出现）；
 * - 后台 API：GET 返回五档星数；POST 改五档星数（总和必须 = 35，星数胜出、
 *   只改评分清五列星数）、校验（缺一档/总和 ≠35/越界/非整数/无原因均 400）、
 *   审计 before/after 含五档星数。
 * 内存 D1（node:sqlite）+ migration-008/017/040/050；后台 API 用 E 组同款鉴权 mock。
 * 不写 35 条假评价行进 platform_reviews 表；不用 Math.random。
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

const { db, makeD1 } = await import("./fake-d1");
import {
  explicitDistribution,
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
  db
    .prepare(
      "SELECT slug, default_rating, default_review_count, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE slug = ?",
    )
    .get(slug) as unknown as PlatformRow;

describe("W-D：migration-050 35 人模拟评分（方案 A，lib 层）", () => {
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
    for (const slug of PRIORITY7) insert(`w-${slug}`, slug, "casino", 5.0, 10, 1, null, so += 10);
    insert("w-binance", "binance", "cex", 5.0, 10, 1, null, 10);
    insert("w-okx", "okx", "cex", 5.0, 10, 1, null, 20);
    insert("w-thrill", "thrill", "casino", 5.0, 10, 1, null, so += 10);
    // 已下架行：改前给一个可识别的非默认值，验证迁移不动它们。
    insert("w-gmgn", "gmgn", "cex", 3.3, 7, 0, "2026-11-27 00:00:00", 30);
    insert("w-bk8", "bk8", "casino", 3.3, 7, 0, "2026-11-28 00:00:00", so += 10);
    // 先应用迁移 040（两档旧分布），再应用迁移 050（五档方案 A）；050 的
    // UPDATE 部分单独再执行一次验幂等。
    const mig040 = fs.readFileSync(
      path.join(process.cwd(), "database/migration-040-default-rating-distribution-20261128.sql"),
      "utf8",
    );
    db.exec(mig040.slice(0, mig040.indexOf("-- 优先 7 家")));
    db.exec(mig040.slice(mig040.indexOf("-- 优先 7 家"), mig040.indexOf("-- ============")));
    const mig050 = fs.readFileSync(
      path.join(process.cwd(), "database/migration-050-rating-default-stars-20261130.sql"),
      "utf8",
    );
    const alters050 = mig050.slice(0, mig050.indexOf("-- 优先 7 家"));
    const updates050 = mig050.slice(mig050.indexOf("-- 优先 7 家"), mig050.indexOf("-- ============"));
    db.exec(alters050);
    db.exec(updates050);
    db.exec(updates050); // UPDATE 绝对值赋值：重复执行结果不变。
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
    // 迁移后新增的行：五列星数全空（新上架未填分布的平台），验证“暂无评分”。
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1, sort_order) " +
        "VALUES ('w-nostars', 'w-nostars', 'NoStars', 'cex', 'https://example.com', 5.0, 10, NULL, NULL, NULL, NULL, NULL, 40)",
    );
  });

  it("迁移 050：优先 7 家 4.8/35/30/3/1/1/0；其余在营 4.5/35/24/7/2/1/1；已下架不动", () => {
    for (const slug of PRIORITY7) {
      expect(platformRow(slug)).toEqual({
        slug,
        default_rating: 4.8,
        default_review_count: 35,
        default_stars_5: 30,
        default_stars_4: 3,
        default_stars_3: 1,
        default_stars_2: 1,
        default_stars_1: 0,
      });
    }
    for (const slug of OTHERS) {
      expect(platformRow(slug)).toEqual({
        slug,
        default_rating: 4.5,
        default_review_count: 35,
        default_stars_5: 24,
        default_stars_4: 7,
        default_stars_3: 2,
        default_stars_2: 1,
        default_stars_1: 1,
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
    // 在营平台星数总和均为 35（迁移文件尾部核对 SQL 的同款断言）。
    const bad = db.prepare(
      "SELECT COUNT(*) AS n FROM platforms WHERE active = 1 AND deleted_at IS NULL AND (default_stars_5 + default_stars_4 + default_stars_3 + default_stars_2 + default_stars_1) <> 35",
    ).get() as unknown as { n: number };
    expect(bad.n).toBe(0);
  });

  it("两档分布验算：总和 35、加权均分与展示分一致", () => {
    // 优先档：30×5+3×4+1×3+1×2+0×1 = 167，167/35 = 4.77 → 展示 4.8。
    const top = explicitStars(30, 3, 1, 1, 0);
    expect(top).toEqual({ stars5: 30, stars4: 3, stars3: 1, stars2: 1, stars1: 0 });
    expect(30 + 3 + 1 + 1 + 0).toBe(35);
    expect(Math.round(((5 * 30 + 4 * 3 + 3 * 1 + 2 * 1 + 1 * 0) / 35) * 10) / 10).toBe(4.8);
    // 其余档：24×5+7×4+2×3+1×2+1×1 = 157，157/35 = 4.49 → 展示 4.5。
    const rest = explicitStars(24, 7, 2, 1, 1);
    expect(rest).toEqual({ stars5: 24, stars4: 7, stars3: 2, stars2: 1, stars1: 1 });
    expect(24 + 7 + 2 + 1 + 1).toBe(35);
    expect(Math.round(((5 * 24 + 4 * 7 + 3 * 2 + 2 * 1 + 1 * 1) / 35) * 10) / 10).toBe(4.5);
    // 解析与分布：星数推导评分/条数，分布五档原值、总和 35。
    expect(
      resolvePlatformDefaults({ default_rating: 5, default_review_count: 10, default_stars_5: 30, default_stars_4: 3, default_stars_3: 1, default_stars_2: 1, default_stars_1: 0 }),
    ).toEqual({ defaultRating: 4.8, defaultReviewCount: 35, defaultStars5: 30, defaultStars4: 3, defaultStars3: 1, defaultStars2: 1, defaultStars1: 0 });
    expect(
      resolvePlatformDefaults({ default_rating: 5, default_review_count: 10, default_stars_5: 24, default_stars_4: 7, default_stars_3: 2, default_stars_2: 1, default_stars_1: 1 }),
    ).toEqual({ defaultRating: 4.5, defaultReviewCount: 35, defaultStars5: 24, defaultStars4: 7, defaultStars3: 2, defaultStars2: 1, defaultStars1: 1 });
    expect(
      explicitDistribution({ defaultRating: 4.8, defaultReviewCount: 35, defaultStars5: 30, defaultStars4: 3, defaultStars3: 1, defaultStars2: 1, defaultStars1: 0 }),
    ).toEqual({ 1: 0, 2: 1, 3: 1, 4: 3, 5: 30 });
    expect(
      explicitDistribution({ defaultRating: 4.5, defaultReviewCount: 35, defaultStars5: 24, defaultStars4: 7, defaultStars3: 2, defaultStars2: 1, defaultStars1: 1 }),
    ).toEqual({ 1: 1, 2: 1, 3: 2, 4: 7, 5: 24 });
    // 边界：全空/全零/缺一列 → null；migration-040 时代的两列行兼容为 3/2/1 星 0 条。
    expect(explicitStars(null, null, null, null, null)).toBeNull();
    expect(explicitStars(0, 0, 0, 0, 0)).toBeNull();
    expect(explicitStars(10, null)).toBeNull();
    expect(explicitStars(22, 5)).toEqual({ stars5: 22, stars4: 5, stars3: 0, stars2: 0, stars1: 0 });
  });

  it("前台三处同一解析：真实 <5 条时返回 35 人模拟默认（评分 + 35 条 + 显式分布）", async () => {
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 35 });
    expect(await getEffectiveRating(d1, "bc-game")).toEqual({ rating: 4.8, reviewCount: 35 });
    expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: 4.5, reviewCount: 35 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 1, 3: 1, 4: 3, 5: 30 });
    expect(await getRatingDistribution(d1, "binance")).toEqual({ 1: 1, 2: 1, 3: 2, 4: 7, 5: 24 });
    expect(await getPlatformDefaults(d1, "binance")).toEqual({
      defaultRating: 4.5,
      defaultReviewCount: 35,
      defaultStars5: 24,
      defaultStars4: 7,
      defaultStars3: 2,
      defaultStars2: 1,
      defaultStars1: 1,
    });
    const batch = await getEffectiveRatings(d1, ["shuffle", "binance", "thrill", "no-such"]);
    expect(batch.get("shuffle")).toEqual({ rating: 4.8, reviewCount: 35 });
    expect(batch.get("binance")).toEqual({ rating: 4.5, reviewCount: 35 });
    expect(batch.get("thrill")).toEqual({ rating: 4.5, reviewCount: 35 });
    expect(batch.get("no-such")).toEqual({ rating: null, reviewCount: 0 });
  });

  it("真实 ≥5 条接管：4 条仍为模拟默认，第 5 条起真实均分；pending 不计入；删后回到模拟默认", async () => {
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('w-r1', 'binance', 5, '很好', 'A', 'approved')," +
        "('w-r2', 'binance', 5, '很好', 'B', 'approved')," +
        "('w-r3', 'binance', 4, '不错', 'C', 'approved')," +
        "('w-r4', 'binance', 4, '不错', 'D', 'approved')," +
        "('w-r5', 'binance', 1, '很差', 'E', 'pending')",
    );
    // 4 条 approved（pending 不计入）仍为模拟默认；分布取真实分布。
    expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: 4.5, reviewCount: 35 });
    expect(await getRatingDistribution(d1, "binance")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 2 });
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('w-r6', 'binance', 5, '很好', 'F', 'approved')",
    );
    // 5 条 approved → 真实平均分 (5+5+4+4+5)/5 = 4.6。
    expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: 4.6, reviewCount: 5 });
    expect(await getRatingDistribution(d1, "binance")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 3 });
    expect((await getEffectiveRatings(d1, ["binance"])).get("binance")).toEqual({ rating: 4.6, reviewCount: 5 });
    db.exec("DELETE FROM platform_reviews WHERE platform_slug = 'binance'");
    expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: 4.5, reviewCount: 35 });
    expect(await getRatingDistribution(d1, "binance")).toEqual({ 1: 1, 2: 1, 3: 2, 4: 7, 5: 24 });
  });

  it("手动锁定优先：锁定分覆盖模拟默认，评价数仍为默认条数；停用后回到模拟默认", async () => {
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) " +
        "VALUES ('w-adj1', 'shuffle', 4.2, 'W-D 实测锁定', 1)",
    );
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.2, reviewCount: 35 });
    // 手动分 4.2 / 35 条 → 5 星 7 条 + 4 星 28 条（round(0.2×35)=7）。
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 28, 5: 7 });
    expect((await getEffectiveRatings(d1, ["shuffle"])).get("shuffle")).toEqual({ rating: 4.2, reviewCount: 35 });
    db.exec("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'w-adj1'");
    // 停用锁定后恢复自动：0 条真实评价 → 35 人模拟默认 4.8/35（不再是“暂无评分”）。
    expect(await getEffectiveRating(d1, "shuffle")).toEqual({ rating: 4.8, reviewCount: 35 });
    expect(await getRatingDistribution(d1, "shuffle")).toEqual({ 1: 0, 2: 1, 3: 1, 4: 3, 5: 30 });
  });

  it("“暂无评分”仅无默认时出现：五列星数全空的行与未知 slug → rating null；回填后的在营平台永不出现", async () => {
    expect(await getEffectiveRating(d1, "w-nostars")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getRatingDistribution(d1, "w-nostars")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect((await getEffectiveRatings(d1, ["w-nostars"])).get("w-nostars")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getEffectiveRating(d1, "no-such")).toEqual({ rating: null, reviewCount: 0 });
    // 有 2 条真实评价仍无模拟默认 → rating 仍 null、评价数 = 真实数，分布取真实分布。
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('w-n1', 'w-nostars', 5, '很好', 'A', 'approved')," +
        "('w-n2', 'w-nostars', 4, '不错', 'B', 'approved')",
    );
    expect(await getEffectiveRating(d1, "w-nostars")).toEqual({ rating: null, reviewCount: 2 });
    expect(await getRatingDistribution(d1, "w-nostars")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
    db.exec("DELETE FROM platform_reviews WHERE platform_slug = 'w-nostars'");
    expect(await getEffectiveRating(d1, "w-nostars")).toEqual({ rating: null, reviewCount: 0 });
  });
});

describe("W-D：后台改五档默认星数（API 层）", () => {
  const PLATFORM_ID = "w-dist";

  async function loginAsAdmin() {
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.GET());
    const created = await call(
      setup.POST(json({ email: "w-d-admin@test.local", display_name: "W-D Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const r = await call(login.POST(json({ email: "w-d-admin@test.local", password: "Test1234" })));
    expect(r.status).toBe(200);
  }

  beforeAll(async () => {
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES ('w-dist', 'w-dist', 'Dist', 'cex', 'https://example.com', 900)",
    );
    // w-dist 在 lib 层 beforeAll 之后插入，手工补一次迁移 050 的“其余在营”拨值。
    db.exec(
      "UPDATE platforms SET default_rating = 4.5, default_review_count = 35, default_stars_5 = 24, default_stars_4 = 7, default_stars_3 = 2, default_stars_2 = 1, default_stars_1 = 1 WHERE id = 'w-dist'",
    );
    await loginAsAdmin();
  });

  it("GET 返回五档星数（24/7/2/1/1）与推导后的评分/条数（4.5/35）", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const before = await call(ratingAdmin.GET(req(""), ctx({ id: PLATFORM_ID })));
    expect(before.status).toBe(200);
    expect(data(before.body).defaultRating).toBe(4.5);
    expect(data(before.body).defaultReviewCount).toBe(35);
    expect(data(before.body).defaultStars5).toBe(24);
    expect(data(before.body).defaultStars4).toBe(7);
    expect(data(before.body).defaultStars3).toBe(2);
    expect(data(before.body).defaultStars2).toBe(1);
    expect(data(before.body).defaultStars1).toBe(1);
    expect(data(before.body).effectiveRating).toBe(4.5);
    expect(data(before.body).displayReviewCount).toBe(35);
  });

  it("POST 改五档星数 30/3/1/1/0 → 落库 4.8/35/30/3/1/1/0，前台即刻跟随模拟默认，审计 before/after 含五档星数", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(
        json({ action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, stars1: 0, reason: "W-D 实测改五档星数" }),
        ctx({ id: PLATFORM_ID }),
      ),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultRating).toBe(4.8);
    expect(data(set.body).defaultReviewCount).toBe(35);
    expect(data(set.body).defaultStars5).toBe(30);
    expect(data(set.body).defaultStars4).toBe(3);
    expect(data(set.body).defaultStars3).toBe(1);
    expect(data(set.body).defaultStars2).toBe(1);
    expect(data(set.body).defaultStars1).toBe(0);
    expect(platformRow("w-dist")).toEqual({
      slug: "w-dist",
      default_rating: 4.8,
      default_review_count: 35,
      default_stars_5: 30,
      default_stars_4: 3,
      default_stars_3: 1,
      default_stars_2: 1,
      default_stars_1: 0,
    });
    expect(await getEffectiveRating(d1, "w-dist")).toEqual({ rating: 4.8, reviewCount: 35 });
    const auditRow = db
      .prepare("SELECT before_json, after_json FROM audit_logs WHERE action = 'platform_rating.default' AND entity_id = 'w-dist' ORDER BY created_at DESC LIMIT 1")
      .get() as unknown as { before_json: string; after_json: string };
    const before = JSON.parse(auditRow.before_json) as Record<string, unknown>;
    const after = JSON.parse(auditRow.after_json) as Record<string, unknown>;
    expect(before.default_stars_5).toBe(24);
    expect(before.default_stars_4).toBe(7);
    expect(before.default_stars_3).toBe(2);
    expect(before.default_stars_2).toBe(1);
    expect(before.default_stars_1).toBe(1);
    expect(after.default_stars_5).toBe(30);
    expect(after.default_stars_4).toBe(3);
    expect(after.default_stars_3).toBe(1);
    expect(after.default_stars_2).toBe(1);
    expect(after.default_stars_1).toBe(0);
    expect(after.default_rating).toBe(4.8);
    expect(after.default_review_count).toBe(35);
  });

  it("互斥：五档星数与 rating/reviewCount 同发时星数胜出（推导值覆盖附带值）", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(
        json({ action: "default", stars5: 24, stars4: 7, stars3: 2, stars2: 1, stars1: 1, rating: 5.0, reviewCount: 99, reason: "W-D 实测星数胜出" }),
        ctx({ id: PLATFORM_ID }),
      ),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultRating).toBe(4.5);
    expect(data(set.body).defaultReviewCount).toBe(35);
    expect(platformRow("w-dist").default_review_count).toBe(35);
  });

  it("只改评分/条数不提供星数 → 五列星数清为 NULL，改回按分拆分布；前台回到“暂无评分”", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const set = await call(
      ratingAdmin.POST(json({ action: "default", rating: 4.2, reason: "W-D 实测只改评分清星数" }), ctx({ id: PLATFORM_ID })),
    );
    expect(set.status).toBe(200);
    expect(data(set.body).defaultStars5).toBeNull();
    expect(data(set.body).defaultStars4).toBeNull();
    expect(data(set.body).defaultStars3).toBeNull();
    expect(data(set.body).defaultStars2).toBeNull();
    expect(data(set.body).defaultStars1).toBeNull();
    expect(platformRow("w-dist")).toEqual({
      slug: "w-dist",
      default_rating: 4.2,
      default_review_count: 35,
      default_stars_5: null,
      default_stars_4: null,
      default_stars_3: null,
      default_stars_2: null,
      default_stars_1: null,
    });
    // 五列星数全空 → 无模拟默认，前台 0 条真实评价 → rating null、分布全 0（“暂无评分”）。
    expect(await getRatingDistribution(d1, "w-dist")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect(await getEffectiveRating(d1, "w-dist")).toEqual({ rating: null, reviewCount: 0 });
  });

  it("校验：缺一档星数/总和 ≠35/越界/非整数/无原因均 400，库值不变", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const before = platformRow("w-dist");
    const cases: Record<string, unknown>[] = [
      { action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, reason: "W-D 实测缺一档" },
      { action: "default", stars5: 22, stars4: 5, stars3: 0, stars2: 0, stars1: 0, reason: "W-D 实测总和 27≠35" },
      { action: "default", stars5: 0, stars4: 0, stars3: 0, stars2: 0, stars1: 0, reason: "W-D 实测总和为零" },
      { action: "default", stars5: 101, stars4: 0, stars3: 0, stars2: 0, stars1: 0, reason: "W-D 实测越界" },
      { action: "default", stars5: 30.5, stars4: 3, stars3: 1, stars2: 1, stars1: 0, reason: "W-D 实测非整数" },
      { action: "default", stars5: 30, stars4: 3, stars3: 1, stars2: 1, stars1: 0 },
    ];
    for (const body of cases) {
      const r = await call(ratingAdmin.POST(json(body), ctx({ id: PLATFORM_ID })));
      expect(r.status).toBe(400);
    }
    expect(platformRow("w-dist")).toEqual(before);
  });
});
