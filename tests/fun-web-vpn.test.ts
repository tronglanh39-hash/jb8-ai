/**
 * G 组 Fun Web 新增两个 VPN（2026-11-27）：NordVPN + Surfshark，均已核实到
 * 官方公开推广计划（研究报告 docs/FUN_WEB_VPN_RESEARCH_20261127.md）。
 * 内存 D1（node:sqlite）+ d1-schema（tests/fake-d1）+ migration-006 +
 * migration-008 + migration-011 + migration-017 + migration-018。
 * 断言：行数、9 语言齐全、奖励可追溯字段、FAQ 结构、幂等重跑、前台读取
 * （getPlatform / 评分 / FAQ / 奖励）与 logo 文件存在。
 * 不依赖 B 组的 seed-fun-web.sql 与 migration-015：本文件只测两家 VPN。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
const SLUGS = ["nordvpn", "surfshark"];
const NO_CJK_LOCALES = ["en", "ko", "th", "es", "fr", "ar"] as const;
const CJK = /[\u4e00-\u9fff]/;
const ARABIC = /[\u0600-\u06ff]/;

const migSql = fs.readFileSync(path.join(process.cwd(), "database/migration-018-funweb-vpn.sql"), "utf8");

beforeAll(() => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-002-reviews.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
  // platform_rating_adjustments：getEffectiveRating 读它（与 fun-web.test.ts 同款内联建表）。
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
  db.exec(migSql);
});

describe("G 组：Fun Web 两家 VPN（migration-018）", () => {
  it("平台行：fun-web 分类、sort_order 110/120、官网 https、默认评分 5.0、推广链接留空", () => {
    const rows = db.prepare("SELECT * FROM platforms WHERE slug IN ('nordvpn','surfshark') ORDER BY sort_order").all() as Array<Record<string, unknown>>;
    expect(rows.map((r) => r.slug)).toEqual(SLUGS);
    expect(rows.map((r) => r.sort_order)).toEqual([110, 120]);
    for (const r of rows) {
      expect(r.category).toBe("fun-web");
      expect(String(r.official_url)).toMatch(/^https:\/\//);
      expect(r.default_rating).toBe(5.0);
      expect(r.default_review_count, `${r.slug}: 默认评价数须为 10`).toBe(10);
      expect(r.affiliate_url, `${r.slug}: 尚无自有推广链接，须留空`).toBe("");
      expect(r.featured).toBe(0);
      expect(r.active).toBe(1);
      expect(r.logo_kind).toBe("official");
      expect(String(r.logo_path)).toMatch(/^\/platforms\//);
      expect(fs.existsSync(path.join(process.cwd(), "public", String(r.logo_path).replace(/^\//, ""))), `${r.slug}: logo 文件缺失`).toBe(true);
      expect(String(r.logo_source).length).toBeGreaterThan(10);
    }
    expect(rows[0].official_url).toBe("https://nordvpn.com");
    expect(rows[1].official_url).toBe("https://surfshark.com");
    expect(rows[0].brand_color).toBe("#4580FF");
    expect(rows[1].brand_color).toBe("#178A9E");
  });

  it("翻译行：每家 9 语言、已发布、简介与描述非空、非 CJK 语言不含 CJK 字符", () => {
    const rows = db.prepare("SELECT * FROM platform_translations WHERE platform_id IN ('seed_nordvpn','seed_surfshark')").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(18);
    for (const r of rows) {
      expect(r.status).toBe("published");
      expect(String(r.tagline).length).toBeGreaterThan(5);
      expect(String(r.description).length).toBeGreaterThan(20);
      if ((NO_CJK_LOCALES as readonly string[]).includes(String(r.locale))) {
        expect(String(r.tagline), `${r.locale} 简介含 CJK`).not.toMatch(CJK);
        expect(String(r.description), `${r.locale} 描述含 CJK`).not.toMatch(CJK);
      }
    }
    for (const id of ["seed_nordvpn", "seed_surfshark"]) {
      const locs = rows.filter((r) => r.platform_id === id).map((r) => String(r.locale)).sort();
      expect(locs).toEqual([...LOCALES].sort());
    }
    const ar = rows.find((r) => r.platform_id === "seed_nordvpn" && r.locale === "ar");
    expect(String(ar?.description)).toMatch(ARABIC);
    // 品牌事实：NordVPN 覆盖 225 个地点、10 台设备；Surfshark 不限设备数。
    const nordEn = rows.find((r) => r.platform_id === "seed_nordvpn" && r.locale === "en");
    expect(String(nordEn?.description)).toContain("225 locations");
    expect(String(nordEn?.description)).toContain("10 devices");
    const surfEn = rows.find((r) => r.platform_id === "seed_surfshark" && r.locale === "en");
    expect(String(surfEn?.description)).toContain("unlimited number of devices");
  });

  it("FAQ：每家每语言 3 条、已发布；Q1 答案即描述；Q2 为 VPN 合法性（非 18+ 模板）", () => {
    const rows = db.prepare("SELECT * FROM platform_faqs WHERE platform_id IN ('seed_nordvpn','seed_surfshark')").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(54);
    for (const r of rows) {
      expect(r.status).toBe("published");
      expect(String(r.question).length).toBeGreaterThan(3);
      expect(String(r.answer).length).toBeGreaterThan(10);
    }
    for (const id of ["seed_nordvpn", "seed_surfshark"]) {
      for (const loc of LOCALES) {
        const qs = rows.filter((r) => r.platform_id === id && r.locale === loc).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
        expect(qs, `${id} ${loc}: 须恰好 3 条 FAQ`).toHaveLength(3);
        expect(qs.map((q) => q.sort_order)).toEqual([1, 2, 3]);
        const desc = db.prepare("SELECT description FROM platform_translations WHERE platform_id = ? AND locale = ?").get(id, loc) as { description: string };
        expect(qs[0].answer).toBe(desc.description);
        // Q2 是 VPN 合法性问答，不是成人站 18+ 模板；不得出现佣金数字宣称。
        expect(String(qs[1].answer)).not.toMatch(/18\+/);
        expect(String(qs[1].answer)).not.toMatch(/40%|100%/);
      }
    }
    const q2en = rows.find((r) => String(r.id) === "faq-nordvpn-en-2");
    expect(q2en?.question).toBe("Is using a VPN legal?");
    expect(String(q2en?.answer)).toContain("legal in most countries");
  });

  it("奖励行：每家 9 语言、已发布、可追溯字段齐全、免责为既定一行文案", () => {
    const rows = db.prepare("SELECT * FROM platform_rewards WHERE platform_id IN ('seed_nordvpn','seed_surfshark')").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(18);
    for (const r of rows) {
      expect(r.status).toBe("published");
      expect(String(r.title).length).toBeGreaterThan(3);
      expect(String(r.body).length).toBeGreaterThan(10);
      expect(String(r.source_url)).toMatch(/^https:\/\//);
      expect(r.verified_at).toBe("2026-11-27");
      expect(r.verified_by).toBe("funweb-vpn-research-20261127");
      // 奖励正文不得写未经核实的折扣百分比与价格（黑五价各来源不一，见研究报告）。
      expect(String(r.body)).not.toMatch(/\d+%/);
      expect(String(r.body)).not.toMatch(/\$\d/);
    }
    const nordZh = rows.find((r) => r.platform_id === "seed_nordvpn" && r.locale === "zh-CN");
    expect(nordZh?.disclaimer).toBe("具体优惠信息以官方网站为准。");
    expect(nordZh?.source_url).toBe("https://www.comparitech.com/blog/vpn-privacy/nordvpn-coupon-discount/");
    expect(nordZh?.badge).toBe("30 天退款保证");
    const surfZh = rows.find((r) => r.platform_id === "seed_surfshark" && r.locale === "zh-CN");
    expect(surfZh?.source_url).toBe("https://www.comparitech.com/blog/vpn-privacy/surfshark-coupon/");
    expect(String(surfZh?.body)).toContain("3 个月");
  });

  it("幂等：迁移重跑一次，行数不变", () => {
    db.exec(migSql);
    const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    expect(n("SELECT COUNT(*) AS n FROM platforms WHERE slug IN ('nordvpn','surfshark')")).toBe(2);
    expect(n("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id IN ('seed_nordvpn','seed_surfshark')")).toBe(18);
    expect(n("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id IN ('seed_nordvpn','seed_surfshark')")).toBe(54);
    expect(n("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id IN ('seed_nordvpn','seed_surfshark')")).toBe(18);
  });
});

describe("G 组：Fun Web VPN 前台读取（lib/content / lib/ratings / lib/rewards）", () => {
  it("getPlatform：分类、官方 Logo、本地化描述", async () => {
    const { getPlatform } = await import("@/lib/content");
    const nord = await getPlatform("en", "nordvpn");
    expect(nord?.category).toBe("fun-web");
    expect(nord?.logoKind).toBe("official");
    expect(nord?.officialUrl).toBe("https://nordvpn.com");
    expect(nord?.description).toContain("225 locations");
    const surfAr = await getPlatform("ar", "surfshark");
    expect(surfAr?.description).toMatch(ARABIC);
  });

  it("默认评分：无评价时前台评价不足（rating null / 0 条 / 全零分布）", async () => {
    const { getEffectiveRating, getRatingDistribution } = await import("@/lib/ratings");
    const r = await getEffectiveRating(d1, "nordvpn");
    expect(r.rating).toBeNull();
    expect(r.reviewCount).toBe(0);
    expect(await getRatingDistribution(d1, "surfshark")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("FAQ 与奖励公开读取：请求语言原生返回；未知语言回退英文", async () => {
    const { getPlatformFaqs, getPlatformReward } = await import("@/lib/rewards");
    const ko = await getPlatformFaqs(d1, "surfshark", "ko");
    expect(ko).toHaveLength(3);
    expect(ko[0].translation_status).toBe("native");
    const de = await getPlatformFaqs(d1, "nordvpn", "de");
    expect(de).toHaveLength(3);
    expect(de[0].question).toBe("What is NordVPN?");
    const rw = await getPlatformReward(d1, "nordvpn", "zh-CN");
    expect(rw?.status).toBe("published");
    expect(rw?.badge).toBe("30 天退款保证");
    expect(rw?.source_url).toContain("comparitech.com");
  });
});
