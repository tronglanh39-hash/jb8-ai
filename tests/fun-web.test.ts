/**
 * B 组 Fun Web 内容（2026-11-27；round-2 2026-11-27 23:28 调整后）实测：
 * 5 家成人视频站 + ESLive 体育直播 x 9 语言。
 * 内存 D1（node:sqlite）+ migration-002 + migration-006 + migration-008
 * + migration-011 + migration-012 + migration-013 + migration-015 + migration-017
 * + database/seed-fun-web.sql；种子来源 database/fun-web-content.json。
 * 断言：行数、9 语言齐全、成人站 18+ 合规、ESLive 非成人（无 18+、体育合规）、
 * logo_kind 如实记录（official / jb8 / user 用户提供）、is_adult 列、
 * 幂等重跑、前台读取（getPlatform / getPlatforms / 评分 / FAQ / 奖励）与文案接线。
 * 另有独立小节实测 migration-015 本身：旧 8 家库上跑迁移，下线 3 家被软删除、
 * 关联行清理、ESLive 落盘。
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
const SLUGS = ["missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive"];
const ADULT = ["missav", "pornhub", "xvideos", "xnxx", "xhamster"];
const OFFICIAL = ["pornhub", "xvideos", "xnxx", "xhamster"];
const SECONDARY = ["missav"];
const USER_PROVIDED = ["eslive"];
const REMOVED = ["brazzers", "javdb", "onlyfans"];
const CJK = /[\u4e00-\u9fff]/;
const ARABIC = /[\u0600-\u06ff]/;
const NO_CJK_LOCALES = ["en", "ko", "th", "es", "fr", "ar"] as const;

const seedSql = fs.readFileSync(path.join(process.cwd(), "database/seed-fun-web.sql"), "utf8");
const migration015 = fs.readFileSync(path.join(process.cwd(), "database/migration-015-funweb-adjust.sql"), "utf8");

beforeAll(() => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-002-reviews.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8")); // 015/种子前置：platform_categories（含 fun-web）+ 基础平台行
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-012-detail-sections.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-013-platform-i18n-seed.sql"), "utf8")); // 015 前置：logo_path_prev 列（重建复制该列）
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
  // migration-015 前置：is_adult 列 + logo_kind 'user' 取值（种子引用这两项）。
  db.exec(migration015);
  // platform_rating_adjustments 不在 migration-002 里（与 i18n-a 同款内联建表），
  // getEffectiveRating 读它，缺表会抛错。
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
  db.exec(seedSql);
});

describe("B 组：Fun Web 种子数据（5 成人 + ESLive x 9 语言）", () => {
  it("分类行 + 6 平台行：fun-web 分类存在，sort_order 分类内唯一 10–60", () => {
    const cat = db.prepare("SELECT * FROM platform_categories WHERE slug = 'fun-web'").get() as Record<string, unknown>;
    expect(cat).toBeTruthy();
    const rows = db.prepare("SELECT slug, sort_order FROM platforms WHERE category = 'fun-web' ORDER BY sort_order").all() as Array<{ slug: string; sort_order: number }>;
    expect(rows.map((r) => r.slug)).toEqual(SLUGS);
    expect(rows.map((r) => r.sort_order)).toEqual([10, 20, 30, 40, 50, 60]);
  });

  it("下线三家不在种子里：brazzers / javdb / onlyfans 无平台行", () => {
    for (const slug of REMOVED) {
      const row = db.prepare("SELECT id FROM platforms WHERE slug = ?").get(slug);
      expect(row, `${slug}: 种子重跑不得复活下线站`).toBeUndefined();
    }
  });

  it("平台字段：成人站官网 https、ESLive 官网留空未核实；默认评分 5.0、无推广链接、logo_path 文件存在", () => {
    const rows = db.prepare("SELECT * FROM platforms WHERE category = 'fun-web'").all() as Array<Record<string, unknown>>;
    for (const r of rows) {
      if (r.slug === "eslive") {
        expect(r.official_url, "eslive: 官网未核实，必须留空、绝不编造").toBe("");
      } else {
        expect(String(r.official_url), `${r.slug}: 官网非 https`).toMatch(/^https:\/\//);
      }
      expect(r.default_rating, `${r.slug}: 默认评分非 5.0`).toBe(5.0);
      expect(r.affiliate_url, `${r.slug}: 推广链接须留空（无公开 Affiliate 入口）`).toBe("");
      expect(r.featured, `${r.slug}: 不得置顶`).toBe(0);
      expect(r.active, `${r.slug}: 须为上架`).toBe(1);
      expect(String(r.logo_path), `${r.slug}: logo_path 须以 /platforms/ 开头`).toMatch(/^\/platforms\//);
      expect(fs.existsSync(path.join(process.cwd(), "public", String(r.logo_path).replace(/^\//, ""))), `${r.slug}: logo 文件缺失`).toBe(true);
      expect(String(r.logo_source).length, `${r.slug}: logo 来源须记录`).toBeGreaterThan(10);
    }
  });

  it("is_adult 列：5 家成人站为 1，ESLive 为 0", () => {
    const rows = db.prepare("SELECT slug, is_adult FROM platforms WHERE category = 'fun-web'").all() as Array<{ slug: string; is_adult: number }>;
    const bySlug = new Map(rows.map((r) => [r.slug, r.is_adult]));
    for (const s of ADULT) expect(bySlug.get(s), `${s} 应为成人站`).toBe(1);
    expect(bySlug.get("eslive"), "eslive 不是成人站").toBe(0);
  });

  it("logo_kind 如实记录：官方 4 家 official，二次设计 1 家 jb8，用户提供 1 家 user", () => {
    const rows = db.prepare("SELECT slug, logo_kind FROM platforms WHERE category = 'fun-web'").all() as Array<{ slug: string; logo_kind: string }>;
    const bySlug = new Map(rows.map((r) => [r.slug, r.logo_kind]));
    for (const s of OFFICIAL) expect(bySlug.get(s), `${s} 应为 official`).toBe("official");
    for (const s of SECONDARY) expect(bySlug.get(s), `${s} 应为 jb8`).toBe("jb8");
    for (const s of USER_PROVIDED) expect(bySlug.get(s), `${s} 应为 user（用户提供），不得标成 official 或 jb8`).toBe("user");
    // 与 public/platforms 的官方 SVG 清单交叉一致（platform-visual.test.ts 同款清单）。
    expect([...bySlug.values()].filter((k) => k === "official")).toHaveLength(4);
  });

  it("ESLive Logo：用户上传图转存的 PNG 真实存在、为有效 PNG、黑底红白标志", () => {
    const png = fs.readFileSync(path.join(process.cwd(), "public/platforms/eslive.png"));
    expect(png.length, "eslive.png 为空").toBeGreaterThan(1000);
    expect(png.subarray(0, 8).toString("hex"), "eslive.png 不是 PNG").toBe("89504e470d0a1a0a");
    const row = db.prepare("SELECT logo_path, logo_kind, brand_color FROM platforms WHERE slug = 'eslive'").get() as Record<string, unknown>;
    expect(row.logo_path).toBe("/platforms/eslive.png");
    expect(row.logo_kind).toBe("user");
    expect(row.brand_color).toBe("#E60F28");
  });

  it("翻译行：每家 9 语言、已发布、简介与描述非空、非 CJK 语言不含 CJK 字符", () => {
    const rows = db.prepare("SELECT platform_id, locale, tagline, description, status FROM platform_translations WHERE platform_id LIKE 'seed_%'").all() as Array<Record<string, unknown>>;
    const funIds = new Set(db.prepare("SELECT id FROM platforms WHERE category = 'fun-web'").all().map((r) => (r as Record<string, unknown>).id));
    const mine = rows.filter((r) => funIds.has(r.platform_id));
    expect(mine).toHaveLength(54);
    for (const r of mine) {
      expect(r.status, `${r.platform_id} ${r.locale}: 翻译须为 published`).toBe("published");
      expect(String(r.tagline).length, `${r.platform_id} ${r.locale}: 简介为空`).toBeGreaterThan(5);
      expect(String(r.description).length, `${r.platform_id} ${r.locale}: 描述为空`).toBeGreaterThan(20);
      if ((NO_CJK_LOCALES as readonly string[]).includes(String(r.locale))) {
        expect(String(r.tagline), `${r.locale} 简介含 CJK`).not.toMatch(CJK);
        expect(String(r.description), `${r.locale} 描述含 CJK`).not.toMatch(CJK);
      }
    }
    for (const id of funIds) {
      const locs = mine.filter((r) => r.platform_id === id).map((r) => String(r.locale)).sort();
      expect(locs).toEqual([...LOCALES].sort());
    }
    // 阿语描述确为阿拉伯文。
    const ar = mine.find((r) => r.locale === "ar" && String(r.platform_id).endsWith("missav"));
    expect(String(ar?.description)).toMatch(ARABIC);
    // ESLive 介绍即用户原文（九语言）。
    const es = db.prepare("SELECT tagline FROM platform_translations WHERE platform_id = 'seed_eslive' AND locale = 'zh-CN'").get() as { tagline: string };
    expect(es.tagline).toBe("高清无延迟，实时全球体育赛事直播，无广告，多语种直播源！");
  });

  it("FAQ：每家每语言 3 条、已发布；Q1 答案即描述；成人站 Q2 含 18+，ESLive Q2 为体育合规、不得含 18+", () => {
    const rows = db.prepare("SELECT id, platform_id, locale, question, answer, sort_order, status FROM platform_faqs WHERE id LIKE 'faq-%' AND platform_id LIKE 'seed_%'").all() as Array<Record<string, unknown>>;
    const funIds = new Set(db.prepare("SELECT id FROM platforms WHERE category = 'fun-web'").all().map((r) => (r as Record<string, unknown>).id));
    const mine = rows.filter((r) => funIds.has(r.platform_id));
    expect(mine).toHaveLength(162);
    for (const r of mine) {
      expect(r.status).toBe("published");
      expect(String(r.question).length).toBeGreaterThan(3);
      expect(String(r.answer).length).toBeGreaterThan(10);
    }
    for (const id of funIds) {
      const slug = (db.prepare("SELECT slug FROM platforms WHERE id = ?").get(id) as { slug: string }).slug;
      const adult = ADULT.includes(slug);
      for (const loc of LOCALES) {
        const qs = mine.filter((r) => r.platform_id === id && r.locale === loc).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
        expect(qs, `${id} ${loc}: 须恰好 3 条 FAQ`).toHaveLength(3);
        expect(qs.map((q) => q.sort_order)).toEqual([1, 2, 3]);
        // Q1 答案 = 该语言描述；Q3 沿用既定译文（与 seed-platform-faqs.sql 一致）。
        const desc = db.prepare("SELECT description FROM platform_translations WHERE platform_id = ? AND locale = ?").get(id, loc) as { description: string };
        expect(qs[0].answer).toBe(desc.description);
        expect(String(qs[1].answer), `${id} ${loc}: Q2 不得编造佣金`).not.toMatch(/佣金|commission/i);
        const pname = (db.prepare("SELECT name FROM platforms WHERE id = ?").get(id) as { name: string }).name;
        expect(String(qs[1].question), `${id} ${loc}: Q2 问题须含平台名`).toContain(pname);
        if (adult) {
          expect(String(qs[1].answer), `${id} ${loc}: 成人站 Q2 须含 18+`).toContain("18+");
        } else {
          expect(String(qs[1].answer), `${id} ${loc}: ESLive Q2 不得含 18+`).not.toContain("18+");
        }
      }
    }
    const q3en = mine.find((r) => String(r.id) === "faq-missav-en-3");
    expect(q3en?.question).toBe("How do I submit a review?");
    expect(q3en?.answer).toBe("Choose 1–5 stars in the review section below and write about your experience to submit. Reviews are shown only after moderation.");
  });

  it("ESLive 奖励：9 行待核实（pending_verification），来源用户提供、无来源 URL、无强促销按钮", () => {
    const rows = db.prepare("SELECT * FROM platform_rewards WHERE platform_id = 'seed_eslive'").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(9);
    expect(rows.map((r) => String(r.locale)).sort()).toEqual([...LOCALES].sort());
    for (const r of rows) {
      expect(r.status, `${r.locale}: 官网未核实，只能标待核实`).toBe("pending_verification");
      expect(r.verified_by, `${r.locale}: 来源须记为用户提供`).toBe("用户提供");
      expect(r.verified_at, `${r.locale}: 核验日期`).toBe("2026-11-27");
      expect(r.source_url, `${r.locale}: 信息来自用户，无来源 URL`).toBe("");
      expect(r.cta_label, `${r.locale}: 待核实不放强促销按钮`).toBe("");
      expect(String(r.body), `${r.locale}: 奖励正文须含试用信息`).toContain("1");
      // 单行官方免责：中文写“官方网站”（简/繁各一），其余语言为对应译文（只断言非空，不以中文断言）。
      if (r.locale === "zh-CN") {
        expect(String(r.disclaimer), `${r.locale}: 单行官方免责`).toContain("官方网站");
      } else if (r.locale === "zh-TW") {
        expect(String(r.disclaimer), `${r.locale}: 单行官方免责`).toContain("官方網站");
      } else {
        expect(String(r.disclaimer).length, `${r.locale}: 单行官方免责不得为空`).toBeGreaterThan(0);
      }
    }
    const zh = rows.find((r) => r.locale === "zh-CN") as Record<string, unknown>;
    expect(String(zh.body)).toContain("验证邮箱免费试用 1 小时");
    expect(String(zh.body)).toContain("验证 Telegram 免费试用 12 小时");
  });

  it("幂等：种子重跑一次，行数不变", () => {
    db.exec(seedSql);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = 'fun-web'").get() as { n: number }).n).toBe(6);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id LIKE 'seed_%'").get() as { n: number }).n).toBe(54);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id LIKE 'seed_%'").get() as { n: number }).n).toBe(162);
  });

  it("幂等：migration-015 重跑一次，行数与标记不变", () => {
    db.exec(migration015);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = 'fun-web' AND active = 1 AND deleted_at IS NULL").get() as { n: number }).n).toBe(6);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = 'fun-web' AND is_adult = 1").get() as { n: number }).n).toBe(5);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = 'seed_eslive'").get() as { n: number }).n).toBe(9);
  });
});

describe("B 组：migration-015 在旧 8 家库上的实测（模拟线上库）", () => {
  it("下线 3 家被软删除、关联行清理；5 家标成人；ESLive 落盘", async () => {
    const { DatabaseSync } = await import("node:sqlite");
    const db2 = new DatabaseSync(":memory:");
    const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
    db2.exec(read("database/d1-schema.sql"));
    for (const m of [
      "database/migration-002-reviews.sql",
      "database/migration-003-v38.sql", // 015 前置：platform_categories（含 fun-web，外键引用）
      "database/migration-006-platform-rewards.sql",
      "database/migration-008-default-rating.sql",
      "database/migration-011-rewards-traceability.sql",
      "database/migration-012-detail-sections.sql",
      "database/migration-013-platform-i18n-seed.sql", // 015 前置：logo_path_prev 列（重建复制该列）
      "database/migration-017-default-ratings.sql",
    ]) db2.exec(read(m));
    // 旧 8 家（最小行：平台 + 各 1 条 FAQ/奖励/公告/详情区，其中 3 家为待下线）。
    const old8 = ["missav", "pornhub", "xvideos", "xnxx", "xhamster", "brazzers", "javdb", "onlyfans"];
    for (const [i, slug] of old8.entries()) {
      db2.prepare("INSERT INTO platforms (id, slug, name, category, tagline, description, official_url, brand_color, logo_path, logo_kind, sort_order, active) VALUES (?, ?, ?, 'fun-web', '', '', 'https://example.com', '#000000', '/platforms/x.svg', 'jb8', ?, 1)").run(`seed_${slug}`, slug, slug, (i + 1) * 10);
      db2.prepare("INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status) VALUES (?, ?, 'en', 'Q?', 'A.', 1, 'published')").run(`faq-${slug}-en-1`, `seed_${slug}`);
      db2.prepare("INSERT INTO platform_rewards (id, platform_id, locale, title, body, status) VALUES (?, ?, 'en', 'T', 'B', 'published')").run(`rw-${slug}-en`, `seed_${slug}`);
      db2.prepare("INSERT INTO platform_announcements (id, platform_id, locale, title, body, status) VALUES (?, ?, 'en', 'T', 'B', 'published')").run(`an-${slug}-en`, `seed_${slug}`);
      db2.prepare("INSERT INTO platform_detail_sections (id, platform_id, locale, section, body, status) VALUES (?, ?, 'en', 'guide', 'B', 'published')").run(`ds-${slug}-en`, `seed_${slug}`);
    }
    db2.exec(migration015);
    // 三家软删除（行保留备查），关联行清掉。
    for (const slug of REMOVED) {
      const row = db2.prepare("SELECT active, deleted_at FROM platforms WHERE slug = ?").get(slug) as { active: number; deleted_at: string | null };
      expect(row.active, `${slug}: 须下线`).toBe(0);
      expect(row.deleted_at, `${slug}: 须记删除时间`).toBeTruthy();
      expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ?").get(`seed_${slug}`) as { n: number }).n).toBe(0);
      expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = ?").get(`seed_${slug}`) as { n: number }).n).toBe(0);
      expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_announcements WHERE platform_id = ?").get(`seed_${slug}`) as { n: number }).n).toBe(0);
      expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_detail_sections WHERE platform_id = ?").get(`seed_${slug}`) as { n: number }).n).toBe(0);
      // 翻译行保留（恢复时复用）——此处旧库无翻译行，断言平台行本身仍在即可。
      expect(db2.prepare("SELECT id FROM platforms WHERE slug = ?").get(slug)).toBeTruthy();
    }
    // 五家保留且标成人，关联行保留。
    for (const slug of ADULT) {
      const row = db2.prepare("SELECT active, deleted_at, is_adult FROM platforms WHERE slug = ?").get(slug) as { active: number; deleted_at: string | null; is_adult: number };
      expect(row.active).toBe(1);
      expect(row.deleted_at).toBeNull();
      expect(row.is_adult).toBe(1);
      expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ?").get(`seed_${slug}`) as { n: number }).n).toBe(1);
    }
    // ESLive 落盘：平台 + 9 翻译 + 27 FAQ + 9 奖励。
    const es = db2.prepare("SELECT * FROM platforms WHERE slug = 'eslive'").get() as Record<string, unknown>;
    expect(es).toBeTruthy();
    expect(es.active).toBe(1);
    expect(es.deleted_at).toBeNull();
    expect(es.is_adult).toBe(0);
    expect(es.logo_kind).toBe("user");
    expect(es.official_url).toBe("");
    expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = 'seed_eslive'").get() as { n: number }).n).toBe(9);
    expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = 'seed_eslive'").get() as { n: number }).n).toBe(27);
    expect((db2.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = 'seed_eslive'").get() as { n: number }).n).toBe(9);
    // 重建未丢列：43 家口径外的列与索引都在。
    const cols = db2.prepare("PRAGMA table_info(platforms)").all() as Array<{ name: string }>;
    for (const c of ["default_rating", "logo_path_prev", "default_review_count", "is_adult"]) {
      expect(cols.map((x) => x.name)).toContain(c);
    }
    const idx = db2.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'platforms'").all() as Array<{ name: string }>;
    expect(idx.map((x) => x.name)).toContain("idx_platforms_category_sort");
    expect(idx.map((x) => x.name)).toContain("idx_platforms_category");
  });
});

describe("B 组：Fun Web 前台读取（lib/content / lib/ratings / lib/rewards）", () => {
  it("getPlatform：logoKind、isAdult、分类、本地化描述（ar 为阿拉伯文）", async () => {
    const { getPlatform, getPlatforms } = await import("@/lib/content");
    const missav = await getPlatform("en", "missav");
    expect(missav?.category).toBe("fun-web");
    expect(missav?.logoKind).toBe("jb8");
    expect(missav?.isAdult).toBe(true);
    expect(missav?.officialUrl).toBe("https://missav.ws");
    expect(missav?.description).toContain("100,000 videos");
    const pornhubAr = await getPlatform("ar", "pornhub");
    expect(pornhubAr?.logoKind).toBe("official");
    expect(pornhubAr?.isAdult).toBe(true);
    expect(pornhubAr?.description).toMatch(ARABIC);
    const eslive = await getPlatform("en", "eslive");
    expect(eslive?.category).toBe("fun-web");
    expect(eslive?.logoKind).toBe("user");
    expect(eslive?.isAdult).toBe(false);
    expect(eslive?.officialUrl).toBe("");
    expect(eslive?.logoPath).toBe("/platforms/eslive.png");
    // 描述写 HD/无广告/多语种（“蓝光”只在奖励正文，不在描述里）。
    expect(eslive?.description).toContain("HD");
    expect(eslive?.description).toContain("no ads");
    const gone = await getPlatform("en", "brazzers");
    expect(gone, "下线站详情应返回 null").toBeNull();
    const all = await getPlatforms("zh-CN");
    const fun = all.filter((p) => p.category === "fun-web");
    expect(fun.map((p) => p.slug)).toEqual(SLUGS);
    expect(fun.map((p) => p.sortOrder)).toEqual([10, 20, 30, 40, 50, 60]);
    expect(fun.find((p) => p.slug === "xnxx")?.logoPath).toBe("/platforms/xnxx.png");
    expect(fun.filter((p) => p.isAdult).map((p) => p.slug)).toEqual(ADULT);
  });

  it("默认评分：无评价时前台评价不足（rating null / 0 条 / 全零分布）", async () => {
    const { getEffectiveRating, getRatingDistribution } = await import("@/lib/ratings");
    const r = await getEffectiveRating(d1, "missav");
    expect(r.rating).toBeNull();
    expect(r.reviewCount).toBe(0);
    expect(await getRatingDistribution(d1, "missav")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    const es = await getEffectiveRating(d1, "eslive");
    expect(es.rating).toBeNull();
    expect(es.reviewCount).toBe(0);
  });

  it("FAQ 公开读取：请求语言有行即原生返回；未知语言回退英文；ESLive Q2 为体育合规", async () => {
    const { getPlatformFaqs } = await import("@/lib/rewards");
    const ko = await getPlatformFaqs(d1, "pornhub", "ko");
    expect(ko).toHaveLength(3);
    expect(ko[1].answer).toContain("18+");
    expect(ko[0].translation_status).toBe("native");
    const esKo = await getPlatformFaqs(d1, "eslive", "ko");
    expect(esKo).toHaveLength(3);
    expect(esKo[1].answer).not.toContain("18+");
    expect(esKo[1].question).toContain("ESLive");
    const de = await getPlatformFaqs(d1, "pornhub", "de");
    expect(de).toHaveLength(3);
    expect(de[0].question).toBe("What is Pornhub?");
  });

  it("ESLive 奖励公开读取：待核实状态可读（详情页展示、无强促销按钮）", async () => {
    const { getPlatformReward } = await import("@/lib/rewards");
    const rw = await getPlatformReward(d1, "eslive", "zh-CN");
    expect(rw).toBeTruthy();
    expect(rw?.status).toBe("pending_verification");
    expect(rw?.title).toContain("ESLive");
    expect(String(rw?.body)).toContain("免费试用 1 小时");
  });
});

describe("B 组：Fun Web 前台接线（静态断言）", () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
  it("卡片：18+ 徽章以 isAdult 为准（不再以 fun-web 分类一刀切）", () => {
    const card = read("app/[locale]/apps/PlatformCard.tsx");
    expect(card).toContain("platform.isAdult");
    expect(card).not.toContain('platform.category === "fun-web"');
    expect(card).toContain("strings.adultOnly");
    expect(card).toContain('adultOnly: "18+"');
  });
  it("详情页：18+ 徽章 + 成人合规区 + 体育直播合规区 + 官方/用户提供/二次设计三路说明", () => {
    const page = read("app/[locale]/platform/[slug]/page.tsx");
    expect(page).toContain('data-testid="fun-web-compliance"');
    expect(page).toContain('data-testid="fun-web-sports-compliance"');
    expect(page).toContain("platform.funWebComplianceTitle");
    expect(page).toContain("platform.funWebComplianceBody");
    expect(page).toContain("platform.sportsComplianceTitle");
    expect(page).toContain("platform.sportsComplianceBody");
    expect(page).toContain("platform.officialLogoNote");
    expect(page).toContain("platform.userLogoNote");
    expect(page).toContain('platform.logoKind === "official"');
    expect(page).toContain('platform.logoKind === "user"');
    expect(page).toContain("platform.isAdult");
  });
  it("品牌页：分类包含 fun-web", () => {
    expect(read("app/[locale]/brand/page.tsx")).toContain('"fun-web"');
  });
  it("九语言字典：体育合规与用户 Logo 说明三 key 齐全", () => {
    for (const locale of LOCALES) {
      const dict = JSON.parse(read(`locales/${locale}.json`)) as Record<string, Record<string, string>>;
      expect(dict.platform.sportsComplianceTitle?.length).toBeGreaterThan(1);
      expect(dict.platform.sportsComplianceBody?.length).toBeGreaterThan(10);
      expect(dict.platform.userLogoNote?.length).toBeGreaterThan(10);
      if ((NO_CJK_LOCALES as readonly string[]).includes(locale)) {
        expect(dict.platform.sportsComplianceBody).not.toMatch(CJK);
        expect(dict.platform.userLogoNote).not.toMatch(CJK);
      }
    }
  });
});
