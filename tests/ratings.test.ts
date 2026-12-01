/**
 * 有效评分实测（B 组，V3.8 §2；P0-2 新规则：用户 2026-11-30 决定，取代
 * 2026-11-27 默认 10 人 5 星）。
 * 覆盖：approved 真实评价 <5 条 → rating null / 真实条数 / 真实分布（前台显示
 * "评价不足"），不再回落默认分/默认条数/显式星数；≥5 条按真实平均分
 * （一小数，pending 不计入）；手动锁定优先（active=1 的行），停用后恢复
 * 自动分；批量查询；星级分布；平台默认值仅后台读取（getPlatformDefaults），
 * 不再参与前台有效评分。用内存 D1 替身直测 lib/ratings（只读库，不写库）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";
import { makeD1, db } from "./fake-d1";
import {
  defaultDistribution,
  getEffectiveRating,
  getEffectiveRatings,
  getPlatformDefaults,
  getRatingDistribution,
  round1,
} from "@/lib/ratings";

const d1 = makeD1(db);

beforeAll(() => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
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
  db.exec(
    "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
      "('r1a', 'r-binance', 5, '很好', 'A', 'approved')," +
      "('r1b', 'r-binance', 4, '不错', 'B', 'approved')," +
      "('r1c', 'r-binance', 1, '很差', 'C', 'pending')," +
      "('r2a', 'r-okx', 5, '很好', 'A', 'approved')," +
      "('r2b', 'r-okx', 5, '很好', 'B', 'approved')," +
      "('r2c', 'r-okx', 3, '一般', 'C', 'approved')",
  );
});

describe("getEffectiveRating（V3.8 §2 + P0-2 新规则：<5 条真实评价 → 评价不足）", () => {
  it("无评价 → rating null、评价数 0（前台显示评价不足）", async () => {
    const r = await getEffectiveRating(d1, "r-none");
    expect(r).toEqual({ rating: null, reviewCount: 0 });
  });

  it("approved 评价 <5 条 → rating null、评价数 = 真实 approved 数，pending 不计入", async () => {
    const r = await getEffectiveRating(d1, "r-binance");
    expect(r).toEqual({ rating: null, reviewCount: 2 });
  });

  it("approved 评价 ≥5 条 → 真实平均分一位小数", async () => {
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('r5a', 'r-five', 5, '很好', 'A', 'approved')," +
        "('r5b', 'r-five', 4, '不错', 'B', 'approved')," +
        "('r5c', 'r-five', 5, '很好', 'C', 'approved')," +
        "('r5d', 'r-five', 4, '不错', 'D', 'approved')," +
        "('r5e', 'r-five', 5, '很好', 'E', 'approved')",
    );
    expect(await getEffectiveRating(d1, "r-five")).toEqual({ rating: 4.6, reviewCount: 5 });
    expect(await getRatingDistribution(d1, "r-five")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 3 });
  });

  it("手动锁定优先：active=1 的行覆盖自动分，评价数仍保留", async () => {
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) " +
        "VALUES ('adj1', 'r-binance', 3.7, '测试调整', 1)",
    );
    const locked = await getEffectiveRating(d1, "r-binance");
    expect(locked).toEqual({ rating: 3.7, reviewCount: 2 });
    // 停用后恢复自动分（<5 条真实评价 → null）。
    db.exec("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'adj1'");
    const auto = await getEffectiveRating(d1, "r-binance");
    expect(auto).toEqual({ rating: null, reviewCount: 2 });
  });

  it("批量查询：手动锁定只影响对应平台", async () => {
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) " +
        "VALUES ('adj2', 'r-okx', 4.2, '测试调整', 1)",
    );
    const map = await getEffectiveRatings(d1, ["r-binance", "r-okx", "r-none"]);
    expect(map.get("r-binance")).toEqual({ rating: null, reviewCount: 2 });
    expect(map.get("r-okx")).toEqual({ rating: 4.2, reviewCount: 3 });
    expect(map.get("r-none")).toEqual({ rating: null, reviewCount: 0 });
    db.exec("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'adj2'");
  });

  it("星级分布只算 approved；无评价时为全零分布", async () => {
    const dist = await getRatingDistribution(d1, "r-okx");
    expect(dist).toEqual({ 1: 0, 2: 0, 3: 1, 4: 0, 5: 2 });
    expect(await getRatingDistribution(d1, "r-none")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("平台默认值不再影响前台评分（仅后台读取）；1 条真实评价后仍为评价不足", async () => {
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count) " +
        "VALUES ('r-custom', 'r-custom', 'Custom', 'cex', 'https://example.com', 4.5, 20)",
    );
    // 后台仍能读到默认值，但前台有效评分不再跟随。
    expect(await getPlatformDefaults(d1, "r-custom")).toEqual({
      defaultRating: 4.5,
      defaultReviewCount: 20,
      defaultStars5: null,
      defaultStars4: null,
      defaultStars3: null,
      defaultStars2: null,
      defaultStars1: null,
    });
    expect(await getEffectiveRating(d1, "r-custom")).toEqual({ rating: null, reviewCount: 0 });
    expect(await getRatingDistribution(d1, "r-custom")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('rc1', 'r-custom', 3, '一般', 'A', 'approved')",
    );
    expect(await getEffectiveRating(d1, "r-custom")).toEqual({ rating: null, reviewCount: 1 });
    expect(await getRatingDistribution(d1, "r-custom")).toEqual({ 1: 0, 2: 0, 3: 1, 4: 0, 5: 0 });
    db.exec("DELETE FROM platform_reviews WHERE platform_slug = 'r-custom'");
    expect(await getEffectiveRating(d1, "r-custom")).toEqual({ rating: null, reviewCount: 0 });
  });

  it("手动锁定且无真实评价 → 手动分 + 默认条数；分布按手动分拆分", async () => {
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, default_rating, default_review_count) " +
        "VALUES ('r-locked', 'r-locked', 'Locked', 'cex', 'https://example.com', 5.0, 10)",
    );
    db.exec(
      "INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) " +
        "VALUES ('adj3', 'r-locked', 4.8, '测试锁定', 1)",
    );
    expect(await getEffectiveRating(d1, "r-locked")).toEqual({ rating: 4.8, reviewCount: 10 });
    // 手动分 4.8 / 10 条 → 5 星 8 条 + 4 星 2 条。
    expect(await getRatingDistribution(d1, "r-locked")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 8 });
    db.exec("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'adj3'");
    expect(await getEffectiveRating(d1, "r-locked")).toEqual({ rating: null, reviewCount: 0 });
  });

  it("defaultDistribution：分布平均分 = 默认分", () => {
    expect(defaultDistribution(5, 10)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 10 });
    expect(defaultDistribution(4.5, 10)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 5, 5: 5 });
    expect(defaultDistribution(4.2, 10)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 8, 5: 2 });
    expect(defaultDistribution(5, 0)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("round1：一位小数四舍五入", () => {
    expect(round1(4.26)).toBe(4.3);
    expect(round1(4.24)).toBe(4.2);
  });
});
