/**
 * G4 §3c 平台公告：lib/announcements.ts 定向测试。
 * 用内存 D1（tests/fake-d1.ts）+ migration-006 建表，覆盖来源行解析、
 * 全站查询（原语言优先、整平台回退英文、倒序、分页、下线平台排除）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";
import {
  extractAnnouncementSource,
  getLatestAnnouncements,
  listPublishedAnnouncements,
  sourceDomain,
} from "@/lib/announcements";

const { db, makeD1 } = await import("./fake-d1");

const root = process.cwd();

function seed() {
  // migration-006 建 platform_announcements（含 platform_rewards 等，IF NOT EXISTS）。
  db.exec(fs.readFileSync(path.join(root, "database/migration-006-platform-rewards.sql"), "utf8"));
  // 内存库开了外键（d1-schema.sql PRAGMA foreign_keys = ON）：先种分类。
  db.prepare(
    "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1), ('casino', 'Crypto Casino', '', 3, 1)",
  ).run();
  // 注意：platforms 有唯一索引 (category, sort_order) WHERE deleted_at IS NULL，
  // 同分类多种子行须用不同 sort_order，否则 INSERT OR IGNORE 会静默跳过。
  const insertPlatform = db.prepare(
    "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order, active, deleted_at) VALUES (?, ?, ?, 'cex', 'https://example.com', ?, ?, ?)",
  );
  insertPlatform.run("seed_g4_binance", "binance", "Binance", 10, 1, null);
  insertPlatform.run("seed_g4_bybit", "bybit", "Bybit", 20, 1, null);
  insertPlatform.run("seed_g4_closed", "closedex", "ClosedEx", 30, 0, null);
  insertPlatform.run("seed_g4_deleted", "deletedex", "DeletedEx", 40, 1, "2026-12-01T00:00:00Z");
  const insertAnn = db.prepare(
    "INSERT OR IGNORE INTO platform_announcements (id, platform_id, locale, title, body, sort_order, status, published_at, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)",
  );
  // Binance：zh-CN + en 各 1 条（published，2026-12-03）+ 1 条草稿（应排除）。
  insertAnn.run("ann_g4_b1_zh", "seed_g4_binance", "zh-CN", "币安公告", "正文。\n\n来源：https://www.binance.com/en/support/announcement/detail/1", "published", "2026-12-03T00:00:00Z", "2026-12-03T11:00:00Z");
  insertAnn.run("ann_g4_b1_en", "seed_g4_binance", "en", "Binance notice", "Body.\n\nSource: https://www.binance.com/en/support/announcement/detail/1", "published", "2026-12-03T00:00:00Z", "2026-12-03T11:00:00Z");
  insertAnn.run("ann_g4_b1_draft", "seed_g4_binance", "zh-CN", "草稿", "草稿正文。", "draft", "2026-12-04T00:00:00Z", "2026-12-04T00:00:00Z");
  // Bybit：仅 en 1 条（published，2026-12-01），zh-CN 页应回退英文。
  insertAnn.run("ann_g4_y1_en", "seed_g4_bybit", "en", "Bybit notice", "Bybit body.", "published", "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z");
  // 下线/已删平台的公告（published，但平台不在营，应排除）。
  insertAnn.run("ann_g4_c1_en", "seed_g4_closed", "en", "Closed notice", "Closed body.", "published", "2026-12-02T00:00:00Z", "2026-12-02T00:00:00Z");
  insertAnn.run("ann_g4_d1_en", "seed_g4_deleted", "en", "Deleted notice", "Deleted body.", "published", "2026-12-02T00:00:00Z", "2026-12-02T00:00:00Z");
}

beforeAll(() => {
  seed();
});

describe("extractAnnouncementSource", () => {
  it("全角冒号来源行：正文去掉来源行，URL 提出", () => {
    const r = extractAnnouncementSource("第一段。\n第二段。\n\n来源：https://www.binance.com/en/support/announcement/detail/1");
    expect(r.sourceUrl).toBe("https://www.binance.com/en/support/announcement/detail/1");
    expect(r.text).toBe("第一段。\n第二段。");
  });
  it("半角冒号与 Source: 均可", () => {
    expect(extractAnnouncementSource("Body.\n\n来源: https://example.com/a").sourceUrl).toBe("https://example.com/a");
    expect(extractAnnouncementSource("Body.\n\nSource: https://example.com/b").sourceUrl).toBe("https://example.com/b");
  });
  it("无来源行：原文返回、URL 为 null", () => {
    const r = extractAnnouncementSource("只有正文，没有来源。");
    expect(r.sourceUrl).toBeNull();
    expect(r.text).toBe("只有正文，没有来源。");
  });
  it("来源行不是 URL：不解析", () => {
    const r = extractAnnouncementSource("正文。\n\n来源：佚名");
    expect(r.sourceUrl).toBeNull();
    expect(r.text).toContain("来源：佚名");
  });
  it("空正文", () => {
    expect(extractAnnouncementSource("")).toEqual({ text: "", sourceUrl: null });
  });
  it("来源行后带空行也能解析", () => {
    const r = extractAnnouncementSource("正文。\n\n来源：https://t.me/chan/1\n\n");
    expect(r.sourceUrl).toBe("https://t.me/chan/1");
    expect(r.text).toBe("正文。");
  });
});

describe("sourceDomain", () => {
  it("去 www 前缀", () => {
    expect(sourceDomain("https://www.binance.com/en/support/announcement/detail/1")).toBe("binance.com");
    expect(sourceDomain("https://t.me/betfuryofficialchannel/7076")).toBe("t.me");
  });
  it("空与非法 URL 返回 null", () => {
    expect(sourceDomain(null)).toBeNull();
    expect(sourceDomain("not a url")).toBeNull();
  });
});

describe("listPublishedAnnouncements", () => {
  it("zh-CN：Binance 原语言 + Bybit 回退英文，倒序，total 2", async () => {
    const d1 = makeD1(db);
    const { items, total } = await listPublishedAnnouncements(d1, "zh-CN", { limit: 10 });
    expect(total).toBe(2);
    expect(items[0].platformSlug).toBe("binance");
    expect(items[0].locale).toBe("zh-CN");
    expect(items[0].translationStatus).toBe("native");
    expect(items[0].fallbackLocale).toBeNull();
    expect(items[0].machineTranslated).toBe(false);
    expect(items[1].platformSlug).toBe("bybit");
    expect(items[1].locale).toBe("en");
    expect(items[1].translationStatus).toBe("fallback_en");
    expect(items[1].fallbackLocale).toBe("en");
    expect(items[1].machineTranslated).toBe(true);
  });
  it("en：全部原语言", async () => {
    const d1 = makeD1(db);
    const { items, total } = await listPublishedAnnouncements(d1, "en", { limit: 10 });
    expect(total).toBe(2);
    expect(items.every((i) => i.translationStatus === "native")).toBe(true);
    expect(items[0].publishedAt).toBe("2026-12-03T00:00:00Z");
  });
  it("ko：无译文，全部回退英文", async () => {
    const d1 = makeD1(db);
    const { items, total } = await listPublishedAnnouncements(d1, "ko", { limit: 10 });
    expect(total).toBe(2);
    expect(items.every((i) => i.translationStatus === "fallback_en")).toBe(true);
  });
  it("分页：limit 1 + offset", async () => {
    const d1 = makeD1(db);
    const first = await listPublishedAnnouncements(d1, "zh-CN", { limit: 1, offset: 0 });
    const second = await listPublishedAnnouncements(d1, "zh-CN", { limit: 1, offset: 1 });
    expect(first.total).toBe(2);
    expect(first.items).toHaveLength(1);
    expect(first.items[0].platformSlug).toBe("binance");
    expect(second.items).toHaveLength(1);
    expect(second.items[0].platformSlug).toBe("bybit");
  });
  it("草稿与下线/已删平台的公告不出现", async () => {
    const d1 = makeD1(db);
    const { items } = await listPublishedAnnouncements(d1, "en", { limit: 10 });
    expect(items.map((i) => i.platformSlug).sort()).toEqual(["binance", "bybit"]);
    expect(items.some((i) => i.title === "草稿")).toBe(false);
  });
  it("db 为 null 返回空", async () => {
    const r = await listPublishedAnnouncements(null, "en", { limit: 10 });
    expect(r).toEqual({ items: [], total: 0 });
  });
});

describe("getLatestAnnouncements", () => {
  it("最新 5 条（默认）", async () => {
    const d1 = makeD1(db);
    const items = await getLatestAnnouncements(d1, "zh-CN");
    expect(items).toHaveLength(2);
    expect(items[0].platformSlug).toBe("binance");
  });
  it("limit 参数生效", async () => {
    const d1 = makeD1(db);
    const items = await getLatestAnnouncements(d1, "zh-CN", 1);
    expect(items).toHaveLength(1);
  });
});
