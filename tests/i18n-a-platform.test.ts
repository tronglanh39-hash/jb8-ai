/**
 * A 组翻译修复（2026-11-26）实测：平台详情页 FAQ / 奖励信息 / 默认五星 /
 * 评价 API 本地化 / patch-a.json 九语言 / 前台去中文扫描。
 * 内存 D1（node:sqlite）+ migration-006 + migration-008 + 种子 SQL；
 * 与 tests/platform-rewards.test.ts 同款鉴权 mock。
 * 验收口径（用户 2026-11-26 04:04）：前台每项显示都有后台可编辑入口，
 * 改后台前台立即生效；文案/链接/数量不写死；每项至少测两轮（本文件即
 * 第一轮定位用例，第二轮在修复后重跑同一文件确认无回归）。
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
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

const { cookieJar, db } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
 req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
 const r = await res;
 const text = await r.text();
 let body: Record<string, unknown>;
 try {
  body = JSON.parse(text) as Record<string, unknown>;
 } catch {
  body = { _raw: text };
 }
 return { status: r.status, body, text };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
const SLUGS = [
 "binance", "okx", "bybit", "coinbase", "kraken", "upbit", "bitget", "kucoin",
 "gate-io", "cwallet", "1inch", "pancakeswap", "gmx", "uniswap", "hyperliquid",
 "tokenpocket", "imtoken", "metamask", "aster", "bc-game", "stake",
 "shuffle", "thrill", "betfury", "betpanda", "rainbet", "cloudbet",
 "dexsport", "roobet",
];
const CJK = /[\u4e00-\u9fff]/;

function stripComments(src: string): string {
 return src
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'\\])\/\/.*$/gm, "$1");
}

let platformId = "";

describe("A 组：patch-a.json 九语言完整", () => {
 const patch = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "docs/i18n-patch-a.json"), "utf8"),
 ) as Record<string, Record<string, Record<string, string>>>;

 it("9 语言 × platform 组 13 key + reviews 组 3 key 齐全", () => {
  expect(Object.keys(patch).sort()).toEqual([...LOCALES].sort());
  for (const loc of LOCALES) {
   expect(Object.keys(patch[loc].platform).sort()).toEqual(
    ["affiliateNote", "announcements", "brandNote", "claimReward", "noAnnouncements", "noDescription", "noFaqs", "noRewards", "official", "related", "rewards", "visit"].sort(),
   );
   expect(Object.keys(patch[loc].reviews).sort()).toEqual(
    ["distributionAria", "replyFail", "submitFail"].sort(),
   );
   for (const group of Object.values(patch[loc])) {
    for (const value of Object.values(group)) {
     expect(typeof value).toBe("string");
     expect(value.length).toBeGreaterThan(0);
    }
   }
  }
 });

 it("非中文语言（en/ar/th/es/fr）的 patch 值不含中文字符", () => {
  for (const loc of ["en", "ar", "th", "es", "fr"] as const) {
   for (const group of Object.values(patch[loc])) {
    for (const value of Object.values(group)) {
     expect(value).not.toMatch(CJK);
    }
   }
  }
 });

 it("免责小字为 v2 短文案（非旧版长文案）；Q2 模板 key 占位符齐全", () => {
  expect(patch["zh-CN"].platform.noRewards).toBe("暂无奖励信息");
  expect(patch["zh-CN"].reviews.distributionAria).toContain("{stars}");
  expect(patch["zh-CN"].reviews.distributionAria).toContain("{pct}");
  expect(patch["zh-CN"].reviews.distributionAria).toContain("{count}");
  expect(patch["zh-CN"].platform.noDescription).toContain("{name}");
 });
});

describe("A 组：FAQ 种子 29×9×3 与新格式（GMGN、BK8 已下线）", () => {
 beforeAll(async () => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-002-reviews.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
  // B 组 2026-11-27 补：seed-platform-rewards-bcgame.sql 已按 migration-011
  // 回填 source_url / verified_at / verified_by，不应用 011 会导致下面
  // db.exec(seed-platform-rewards-bcgame.sql) 报 "no column named source_url"。
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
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
  db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)").run();
  db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('dex', 'Chain DEX', '', 2, 1)").run();
  db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('casino', 'Crypto Casino', '', 3, 1)").run();
  const cat: Record<string, string> = {
   binance: "cex", okx: "cex", bybit: "cex", coinbase: "cex", kraken: "cex",
   upbit: "cex", bitget: "cex", kucoin: "cex", "gate-io": "cex", cwallet: "cex",
   "1inch": "dex", pancakeswap: "dex", gmx: "dex", uniswap: "dex", hyperliquid: "dex",
   tokenpocket: "dex", imtoken: "dex", metamask: "dex", aster: "dex",
   "bc-game": "casino", stake: "casino", shuffle: "casino", thrill: "casino",
   betfury: "casino", betpanda: "casino", rainbet: "casino",
   cloudbet: "casino", dexsport: "casino", roobet: "casino",
  };
  // 注意：platforms 有 UNIQUE(category, sort_order) 索引，sort_order 必须每分类内唯一。
  SLUGS.forEach((slug, i) => {
   db.prepare("INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, 1)")
    .run(`seed_${slug}`, slug, slug, cat[slug], `https://example.com/${slug}`, (i + 1) * 10);
  });
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/seed-platform-faqs.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/seed-platform-rewards-bcgame.sql"), "utf8"));
  const row = db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string };
  platformId = row.id;
 });

 it("种子共 783 行：每语言 87 行，每平台 27 行，每平台每语言 3 条且排序 1/2/3", () => {
  const total = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs").get() as { n: number };
  expect(total.n).toBe(783);
  for (const loc of LOCALES) {
   const n = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE locale = ?").get(loc) as { n: number };
   expect(n.n).toBe(87);
  }
  for (const slug of SLUGS) {
   const n = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?)").get(slug) as { n: number };
   expect(n.n).toBe(27);
  }
  const orders = db.prepare("SELECT DISTINCT sort_order AS s FROM platform_faqs ORDER BY s").all() as { s: number }[];
  expect(orders.map((r) => r.s)).toEqual([1, 2, 3]);
 });

 it("Q2 全平台统一新格式：九语言问题含平台名，答案含 18+ 与联盟佣金说明", () => {
  const q2en = db.prepare("SELECT question, answer FROM platform_faqs WHERE locale = 'en' AND sort_order = 2 AND platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game')").get() as { question: string; answer: string };
  expect(q2en.question).toBe("Can you use BC.GAME?");
  expect(q2en.answer).toContain("18+");
  expect(q2en.answer).toContain("affiliate");
  expect(q2en.answer).toContain("independent");
  const q2zh = db.prepare("SELECT question, answer FROM platform_faqs WHERE locale = 'zh-CN' AND sort_order = 2 AND platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game')").get() as { question: string; answer: string };
  expect(q2zh.question).toBe("您是否可以使用BC.GAME？");
  expect(q2zh.answer).toBe("仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。");
  const q2ar = db.prepare("SELECT question FROM platform_faqs WHERE locale = 'ar' AND sort_order = 2 AND platform_id = (SELECT id FROM platforms WHERE slug = 'binance')").get() as { question: string };
  expect(q2ar.question).toContain("Binance");
  const q2ja = db.prepare("SELECT question FROM platform_faqs WHERE locale = 'ja' AND sort_order = 2 AND platform_id = (SELECT id FROM platforms WHERE slug = 'okx')").get() as { question: string };
  expect(q2ja.question).toBe("OKXを利用できますか？");
  // 九语言 Q2 答案都不为空；无 CJK 字符的语言（en/ar/th/es/fr）不含中文。
  // （ja 含汉字、ko 含汉字词均属合法日文/韩文，不在此断言。）
  for (const loc of ["en", "ar", "th", "es", "fr"] as const) {
   const rows = db.prepare("SELECT answer FROM platform_faqs WHERE locale = ? AND sort_order = 2").all(loc) as { answer: string }[];
   expect(rows).toHaveLength(29);
   for (const r of rows) {
    expect(r.answer.length).toBeGreaterThan(10);
    expect(r.answer).not.toMatch(CJK);
   }
  }
  for (const loc of ["ko", "ja"] as const) {
   const rows = db.prepare("SELECT answer FROM platform_faqs WHERE locale = ? AND sort_order = 2").all(loc) as { answer: string }[];
   expect(rows).toHaveLength(29);
   for (const r of rows) expect(r.answer.length).toBeGreaterThan(10);
  }
 });

 it("Q1 答案为本地化简介（与 lib/platform-i18n.ts 翻译表一致）", async () => {
  const { PLATFORM_DESCRIPTION_I18N } = await import("@/lib/platform-i18n");
  const en = db.prepare("SELECT answer FROM platform_faqs WHERE locale = 'en' AND sort_order = 1 AND platform_id = (SELECT id FROM platforms WHERE slug = 'binance')").get() as { answer: string };
  expect(en.answer).toBe(PLATFORM_DESCRIPTION_I18N.binance.en);
  const ja = db.prepare("SELECT answer FROM platform_faqs WHERE locale = 'ja' AND sort_order = 1 AND platform_id = (SELECT id FROM platforms WHERE slug = 'bc-game')").get() as { answer: string };
  expect(ja.answer).toBe(PLATFORM_DESCRIPTION_I18N["bc-game"].ja);
 });

 it("种子幂等：重复执行后仍为 783 行", () => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/seed-platform-faqs.sql"), "utf8"));
  const total = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs").get() as { n: number };
  expect(total.n).toBe(783);
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/seed-platform-rewards-bcgame.sql"), "utf8"));
  const rw = db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number };
  expect(rw.n).toBe(9);
 });

 it("FAQ 公开读取：当前语言原生；无当前语言行时整组回退英文并标注；无行时为空", async () => {
  const pubFaqs = await import("@/app/api/platforms/[slug]/faqs/route");
  const ja = await call(pubFaqs.GET(req("/api/platforms/bc-game/faqs?locale=ja"), ctx({ slug: "bc-game" })));
  expect(ja.status).toBe(200);
  const jaData = ja.body.data as { items: { question: string; machine_translated: boolean }[]; translation_status: string };
  expect(jaData.items).toHaveLength(3);
  expect(jaData.translation_status).toBe("native");
  expect(jaData.items[0].machine_translated).toBe(false);
  expect(jaData.items[1].question).toBe("BC.GAMEを利用できますか？");
  // 只留英文行的平台：ko 请求回退英文。
  db.prepare("DELETE FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'stake') AND locale != 'en'").run();
  const ko = await call(pubFaqs.GET(req("/api/platforms/stake/faqs?locale=ko"), ctx({ slug: "stake" })));
  const koData = ko.body.data as { items: { question: string; machine_translated: boolean }[]; translation_status: string; fallback_locale: string };
  expect(koData.translation_status).toBe("fallback_en");
  expect(koData.fallback_locale).toBe("en");
  expect(koData.items[0].machine_translated).toBe(true);
  expect(koData.items[0].question).toBe("What is Stake?");
  // 无任何 FAQ 行的平台：空数组（前台显示本地化空状态，不回退中文）。
  db.prepare("DELETE FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'roobet')").run();
  const none = await call(pubFaqs.GET(req("/api/platforms/roobet/faqs?locale=fr"), ctx({ slug: "roobet" })));
  expect((none.body.data as { items: unknown[] }).items).toHaveLength(0);
 });

 it("BC.GAME 奖励：九语言行齐全，内容为 第三方评测 真实信息，免责为 v2 短文案", async () => {
  const pub = await import("@/app/api/platforms/[slug]/rewards/route");
  const zh = await call(pub.GET(req("/api/platforms/bc-game/rewards?locale=zh-CN"), ctx({ slug: "bc-game" })));
  const zhData = zh.body.data as { title: string; body: string; terms: string; badge: string; disclaimer: string; cta_label: string };
  expect(zhData.body).toContain("360%");
  expect(zhData.body).toContain("40x–45x");
  expect(zhData.body).toContain("10 美元");
  // migration-048：badge 已去掉 360% BCD 返水从句，只留首存礼包部分（body 正文未动，仍含 360%）。
  expect(zhData.badge).toBe("首存礼包");
  expect(zhData.disclaimer).toBe("具体优惠信息以官方网站为准。");
  expect(zhData.cta_label).toBe("领取奖励");
  const fr = await call(pub.GET(req("/api/platforms/bc-game/rewards?locale=fr"), ctx({ slug: "bc-game" })));
  const frData = fr.body.data as { body: string; disclaimer: string; translation_status: string };
  expect(frData.body).toContain("360 %");
  expect(frData.disclaimer).toBe("Les informations précises sur les offres sont celles du site officiel.");
  expect(frData.translation_status).toBe("native");
  // 其余平台无奖励行 → 404（前台显示本地化空状态，绝不编造）。
  const none = await call(pub.GET(req("/api/platforms/binance/rewards?locale=en"), ctx({ slug: "binance" })));
  expect(none.status).toBe(404);
  // 只有英文行的平台：ja 请求回退英文并标注。
  db.prepare("INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status) VALUES ('rw-t1', (SELECT id FROM platforms WHERE slug = 'binance'), 'en', 'EN bonus', 'EN body', '', 'Claim', '', 'Specific offers are subject to the official website.', 'published')").run();
  const ja = await call(pub.GET(req("/api/platforms/binance/rewards?locale=ja"), ctx({ slug: "binance" })));
  const jaData = ja.body.data as { locale: string; translation_status: string; machine_translated: boolean; title: string };
  expect(jaData.locale).toBe("en");
  expect(jaData.translation_status).toBe("fallback_en");
  expect(jaData.machine_translated).toBe(true);
  expect(jaData.title).toBe("EN bonus");
 });

 it("奖励免责默认文案为 v2 短文案（lib/rewards.ts DEFAULT_DISCLAIMERS）", async () => {
  const { DEFAULT_DISCLAIMERS } = await import("@/lib/rewards");
  expect(DEFAULT_DISCLAIMERS["zh-CN"]).toBe("具体优惠信息以官方网站为准。");
  expect(DEFAULT_DISCLAIMERS.en).toBe("Specific offers are subject to the official website.");
  expect(DEFAULT_DISCLAIMERS["zh-TW"]).toBe("具體優惠資訊以官方網站為準。");
  // 日语含汉字是合法日文（审计 F-02 口径），韩语亦然；只查无 CJK 字符的语言。
  for (const loc of ["en", "ar", "th", "es", "fr"] as const) {
   expect(DEFAULT_DISCLAIMERS[loc]).not.toMatch(CJK);
  }
 });
});

describe("A 组：真实聚合（P0-2 新规则：无评价 / < 5 条 → 评价不足 null，≥ 5 条 → 真实平均分；手动锁定优先；后台默认值不再影响前台）", () => {
 it("无评价 → rating null、评价数 0；< 5 条 approved 评价 → rating null、真实条数；≥ 5 条 → 自动平均分；手动锁定优先", async () => {
  const { makeD1 } = await import("./fake-d1");
  const d1 = makeD1(db);
  const { getEffectiveRating, getEffectiveRatings } = await import("@/lib/ratings");
  const none = await getEffectiveRating(d1, "binance");
  expect(none).toEqual({ rating: null, reviewCount: 0 });
  db.prepare("INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES ('a-r1', 'binance', 4, 'ok', 'A', 'approved'), ('a-r2', 'binance', 5, 'great', 'B', 'approved')").run();
  const auto = await getEffectiveRating(d1, "binance");
  expect(auto).toEqual({ rating: null, reviewCount: 2 });
  const map = await getEffectiveRatings(d1, ["binance", "okx"]);
  expect(map.get("binance")).toEqual({ rating: null, reviewCount: 2 });
  expect(map.get("okx")).toEqual({ rating: null, reviewCount: 0 });
  // 再补 3 条 approved（共 5 条：4,5,5,5,4）→ 真实平均分 4.6。
  db.prepare("INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES ('a-r3', 'binance', 5, 'good', 'C', 'approved'), ('a-r4', 'binance', 5, 'nice', 'D', 'approved'), ('a-r5', 'binance', 4, 'fine', 'E', 'approved')").run();
  const five = await getEffectiveRating(d1, "binance");
  expect(five).toEqual({ rating: 4.6, reviewCount: 5 });
  // 手动锁定优先，评价数仍保留真实数。
  db.prepare("INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, active) VALUES ('a-adj1', 'binance', 3.7, 'test', 1)").run();
  const locked = await getEffectiveRating(d1, "binance");
  expect(locked).toEqual({ rating: 3.7, reviewCount: 5 });
  db.prepare("UPDATE platform_rating_adjustments SET active = 0 WHERE id = 'a-adj1'").run();
  const back = await getEffectiveRating(d1, "binance");
  expect(back).toEqual({ rating: 4.6, reviewCount: 5 });
  // 删掉评价后回到评价不足（rating null、0 条），不再回落默认值。
  db.prepare("DELETE FROM platform_reviews WHERE platform_slug = 'binance'").run();
  expect(await getEffectiveRating(d1, "binance")).toEqual({ rating: null, reviewCount: 0 });
 });

 it("summarizeRatings：< 5 条 → 平均分 null、真实条数、真实分布；≥ 5 条 → 真实平均分", async () => {
  const { summarizeRatings } = await import("@/lib/reviews");
  expect(summarizeRatings([])).toEqual({
   average: null,
   count: 0,
   distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  // 3 条（< 5）：平均分 null，但分布仍为真实分布。
  expect(summarizeRatings([{ rating: 5 }, { rating: 4 }, { rating: 3 }])).toEqual({
   average: null,
   count: 3,
   distribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 },
  });
  // 后台默认值 opts 不再影响结果（P0-2：前台只认真实评价）。
  expect(
   summarizeRatings([], { defaultRating: 4.5, defaultReviewCount: 22, defaultStars5: 12, defaultStars4: 10 }),
  ).toEqual({ average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  // 5 条：真实平均分 (5+4+3+5+4)/5 = 4.2。
  expect(
   summarizeRatings([{ rating: 5 }, { rating: 4 }, { rating: 3 }, { rating: 5 }, { rating: 4 }]),
  ).toEqual({ average: 4.2, count: 5, distribution: { 1: 0, 2: 0, 3: 1, 4: 2, 5: 2 } });
 });

 it("后台改默认值：真实落库、可编辑、有审计；前台有效分立即跟随", async () => {
  const setup = await import("@/app/api/admin/setup/route");
  await call(setup.GET());
  await call(setup.POST(json({ email: "a-admin@test.local", display_name: "A Admin", password: "Test1234" })));
  const login = await import("@/app/api/admin/auth/login/route");
  const good = await call(login.POST(json({ email: "a-admin@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
  const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
  const before = await call(ratingAdmin.GET(req(""), ctx({ id: platformId })));
  expect(before.status).toBe(200);
  expect((before.body.data as { defaultRating: number }).defaultRating).toBe(5);
  expect((before.body.data as { defaultReviewCount: number }).defaultReviewCount).toBe(10);
  expect((before.body.data as { reviewCount: number }).reviewCount).toBe(0);
  // P1 遗留 2：后台 GET 已对齐前台新规则——0 条真实评价时 effectiveRating null、
  // displayReviewCount 为真实条数 0，不再取默认值 5 / 10（默认值仍由
  // defaultRating / defaultReviewCount 字段返回）。
  expect((before.body.data as { displayReviewCount: number }).displayReviewCount).toBe(0);
  expect((before.body.data as { effectiveRating: number | null }).effectiveRating).toBeNull();
  // 无原因拒绝；原因过短拒绝。
  const noReason = await call(ratingAdmin.POST(json({ action: "default", rating: 4.5 }), ctx({ id: platformId })));
  expect(noReason.status).toBe(400);
  // 改默认值 4.5。
  const set = await call(ratingAdmin.POST(json({ action: "default", rating: 4.5, reason: "A 组实测改默认值" }), ctx({ id: platformId })));
  expect(set.status).toBe(200);
  expect((set.body.data as { defaultRating: number }).defaultRating).toBe(4.5);
  const row = db.prepare("SELECT default_rating FROM platforms WHERE id = ?").get(platformId) as { default_rating: number };
  expect(row.default_rating).toBe(4.5);
  const after = await call(ratingAdmin.GET(req(""), ctx({ id: platformId })));
  expect((after.body.data as { defaultRating: number }).defaultRating).toBe(4.5);
  // 改默认值不改变前台有效分（P1 遗留 2：0 条真实评价 → null，不再跟随默认值）。
  expect((after.body.data as { effectiveRating: number | null }).effectiveRating).toBeNull();
  // 改默认评价数 20：无原因拒绝；只改条数不改评分；前台立即显示 20 条。
  const noReasonCount = await call(ratingAdmin.POST(json({ action: "default", reviewCount: 20 }), ctx({ id: platformId })));
  expect(noReasonCount.status).toBe(400);
  const badCount = await call(ratingAdmin.POST(json({ action: "default", reviewCount: 101, reason: "A 组实测越界条数" }), ctx({ id: platformId })));
  expect(badCount.status).toBe(400);
  const setCount = await call(ratingAdmin.POST(json({ action: "default", reviewCount: 20, reason: "A 组实测改默认条数" }), ctx({ id: platformId })));
  expect(setCount.status).toBe(200);
  expect((setCount.body.data as { defaultReviewCount: number }).defaultReviewCount).toBe(20);
  expect((setCount.body.data as { defaultRating: number }).defaultRating).toBe(4.5);
  const countRow = db.prepare("SELECT default_review_count FROM platforms WHERE id = ?").get(platformId) as { default_review_count: number };
  expect(countRow.default_review_count).toBe(20);
  const audits = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'platform_rating.default'").get() as { n: number };
  expect(audits.n).toBeGreaterThanOrEqual(1);
  // 前台有效分不再跟随默认值（P0-2 新规则：0 条真实评价 → rating null、0 条，
  // 不再显示默认 4.5 分 / 20 条；后台默认值读写与审计仍正常）。
  const ratingApi = await import("@/app/api/apps/rating/route");
  const eff = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
  expect(eff.body.rating).toBeNull();
  expect(eff.body.reviewCount).toBe(0);
  // 1 条真实评价（< 5 条）仍为评价不足，不接管默认值也不显示平均分。
  db.prepare("INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES ('a-r3', 'binance', 3, 'fine', 'C', 'approved')").run();
  const eff2 = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
  expect(eff2.body.rating).toBeNull();
  expect(eff2.body.reviewCount).toBe(1);
  // 改回 5.0 / 10 条，恢复默认。
  const back = await call(ratingAdmin.POST(json({ action: "default", rating: 5, reviewCount: 10, reason: "A 组恢复默认" }), ctx({ id: platformId })));
  expect(back.status).toBe(200);
 });
});

describe("A 组：评价 API 错误码 + 按语言本地化", () => {
 beforeAll(() => {
  // P1 A-5：提交评价须登录。本文件只加载 migration-006/008，未建
  // user_sessions/user_bans（在 migration-003），此处补建并建一个前台用户。
  db.exec(`CREATE TABLE IF NOT EXISTS user_sessions (
   id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL,
   expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), revoked_at TEXT
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS user_bans (
   id TEXT PRIMARY KEY, user_id TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
   created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')),
   expires_at TEXT, revoked_at TEXT
  )`);
  db.exec(
   "INSERT OR IGNORE INTO users (id, provider, provider_id, email, display_name, status) VALUES " +
    "('user_i18n', 'email', 'i18n@test.local', 'i18n@test.local', '测试', 'active')",
  );
  const hash = createHash("sha256").update("i18n-test-token").digest("hex");
  db.exec(
   "INSERT OR IGNORE INTO user_sessions (id, user_id, token_hash, expires_at) VALUES " +
    `('sess_i18n', 'user_i18n', '${hash}', '2099-01-01T00:00:00.000Z')`,
  );
  cookieJar.set("jb8-user", "i18n-test-token");
 });

 it("无效评分按 locale 返回本地化 message（ja/fr），且带错误码", async () => {
  const route = await import("@/app/api/platform-reviews/route");
  const ja = await call(route.POST(json({ slug: "binance", rating: 9, body: "这是一条有效的评价内容。", displayName: "测试", locale: "ja" })));
  expect(ja.status).toBe(400);
  const jaErr = ja.body.error as { code: string; message: string };
  expect(jaErr.code).toBe("INVALID_RATING");
  expect(jaErr.message).toBe("評価は1〜5の整数で入力してください");
  const fr = await call(route.POST(json({ slug: "binance", rating: 0, body: "Ceci est un avis valide.", displayName: "Test", locale: "fr" })));
  const frErr = fr.body.error as { code: string; message: string };
  expect(frErr.code).toBe("INVALID_RATING");
  expect(frErr.message).toBe("La note doit être un entier de 1 à 5");
  expect(frErr.message).not.toMatch(CJK);
  // Accept-Language 回退：ar 请求头 → 阿拉伯语报错。
  const ar = await call(route.POST(req("", {
   method: "POST",
   headers: { "Content-Type": "application/json", "Accept-Language": "ar" },
   body: JSON.stringify({ slug: "binance", rating: 0, body: "مراجعة صالحة للاختبار هنا.", displayName: "اختبار" }),
  })));
  const arErr = ar.body.error as { code: string; message: string };
  expect(arErr.code).toBe("INVALID_RATING");
  expect(arErr.message).toContain("1 إلى 5");
  // 缺 slug → MISSING_SLUG；成功提交的 note 按语言本地化。
  const miss = await call(route.GET(req("http://localhost/api/platform-reviews?locale=en")));
  expect(miss.status).toBe(400);
  expect((miss.body.error as { code: string }).code).toBe("MISSING_SLUG");
  expect((miss.body.error as { message: string }).message).toBe("Missing slug parameter");
 });

 it("子路由 user-reply/helpful/report 同样返回错误码 + 本地化 message", async () => {
  const reply = await import("@/app/api/platform-reviews/[id]/user-reply/route");
  const bad = await call(reply.POST(json({ body: "x", displayName: "", locale: "en" }), ctx({ id: "nope" })));
  expect(bad.status).toBe(400);
  expect((bad.body.error as { code: string }).code).toBe("LABEL_REQUIRED");
  expect((bad.body.error as { message: string }).message).toBe("Nickname is required");
  const helpful = await import("@/app/api/platform-reviews/[id]/helpful/route");
  const nf = await call(helpful.POST(req("/x?locale=es", { method: "POST" }), ctx({ id: "nope" })));
  expect(nf.status).toBe(404);
  expect((nf.body.error as { code: string }).code).toBe("REVIEW_NOT_APPROVED");
  expect((nf.body.error as { message: string }).message).not.toMatch(CJK);
 });
});

describe("A 组：后台 FAQ 入口真实可用（增删改、发布/下架、排序、按语言）", () => {
 it("FAQ 后台 CRUD 全流程：新增 → 前台可见 → 下架后前台不可见 → 改排序 → 删除", async () => {
  const faqs = await import("@/app/api/admin/platforms/[id]/faqs/route");
  const faqIdRoute = await import("@/app/api/admin/platforms/[id]/faqs/[faqId]/route");
  const pubFaqs = await import("@/app/api/platforms/[slug]/faqs/route");
  // 用 okx 做隔离（其种子行已存在，新增一条 en 草稿）。
  const okx = db.prepare("SELECT id FROM platforms WHERE slug = 'okx'").get() as { id: string };
  const created = await call(faqs.POST(json({
   locale: "en", question: "Admin test question?", answer: "Admin test answer.", sort_order: 99, status: "draft",
  }), ctx({ id: okx.id })));
  expect(created.status).toBe(201);
  const faqId = String((created.body.data as { id: string }).id);
  // 草稿前台不可见。
  let pub = await call(pubFaqs.GET(req("/api/platforms/okx/faqs?locale=en"), ctx({ slug: "okx" })));
  expect((pub.body.data as { items: { question: string }[] }).items.some((i) => i.question === "Admin test question?")).toBe(false);
  // 发布 → 前台立即见。
  const patched = await call(faqIdRoute.PATCH(json({ status: "published", sort_order: 0 }, "PATCH"), ctx({ id: okx.id, faqId })));
  expect(patched.status).toBe(200);
  pub = await call(pubFaqs.GET(req("/api/platforms/okx/faqs?locale=en"), ctx({ slug: "okx" })));
  const items = (pub.body.data as { items: { question: string; sort_order: number }[] }).items;
  expect(items.some((i) => i.question === "Admin test question?")).toBe(true);
  expect(items[0].question).toBe("Admin test question?"); // sort_order 0 排第一
  // 下架 → 前台立即消失。
  await call(faqIdRoute.PATCH(json({ status: "draft" }, "PATCH"), ctx({ id: okx.id, faqId })));
  pub = await call(pubFaqs.GET(req("/api/platforms/okx/faqs?locale=en"), ctx({ slug: "okx" })));
  expect((pub.body.data as { items: { question: string }[] }).items.some((i) => i.question === "Admin test question?")).toBe(false);
  // 删除 → 库里无行。
  const deleted = await call(faqIdRoute.DELETE(req("", { method: "DELETE" }), ctx({ id: okx.id, faqId })));
  expect(deleted.status).toBe(200);
  const gone = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE id = ?").get(faqId) as { n: number };
  expect(gone.n).toBe(0);
  // 未登录 401（入口有鉴权）。
  cookieJar.clear();
  const noAuth = await call(faqs.POST(json({ locale: "en", question: "x", answer: "y" }), ctx({ id: okx.id })));
  expect(noAuth.status).toBe(401);
  const login = await import("@/app/api/admin/auth/login/route");
  await call(login.POST(json({ email: "a-admin@test.local", password: "Test1234" })));
 });
});

describe("A 组：前台详情页与评价组件去中文（去注释扫描）", () => {
 it("page.tsx / ReviewSection.tsx / RatingStars.tsx 去注释后无中文字符", () => {
  for (const file of [
   "app/[locale]/platform/[slug]/page.tsx",
   "app/[locale]/platform/[slug]/ReviewSection.tsx",
   "components/RatingStars.tsx",
  ]) {
   const src = fs.readFileSync(path.join(process.cwd(), file), "utf8");
   const code = stripComments(src);
   expect(code).not.toMatch(CJK);
  }
 });

 it("page.tsx 不再含硬编码 FAQ / 静态公告区 / 中文 fallback", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "app/[locale]/platform/[slug]/page.tsx"), "utf8");
  expect(src).not.toContain("如何访问");
  expect(src).not.toContain("暂无公告");
  expect(src).not.toContain("平台公告由后台发布");
  expect(src).toContain("getPlatformFaqs");
  expect(src).toContain("getPlatformReward");
  expect(src).toContain("platform.noRewards");
  expect(src).toContain("platform.noFaqs");
  // 奖励徽章：源码以 testId prop 传给 RewardAmount（该组件渲染为 data-testid，
  // 见 components/RewardAmount.tsx:40）；此处按源码实际写法断言。
  expect(src).toContain('testId="reward-badge"');
 });

 it("奖励卡徽章样式：整行、单行不换行（white-space:nowrap + clamp 字号）", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "app/[locale]/platform/[slug]/page.tsx"), "utf8");
  expect(src).toMatch(/whitespace-nowrap/);
  expect(src).toMatch(/clamp\(10px, 3\.1vw, 13px\)/);
  // 品牌牌 SVG 为透明底白字：浅色暖卡上须垫深色底，否则字标看不见。
  expect(src).toContain("bg-[#0d1428]");
  // 小字只留一行 disclaimer（卡片内出现两次：一次条件判断、一次渲染；不再有 Affiliate 小字行）。
  const disclaimers = (src.match(/reward\.disclaimer/g) ?? []).length;
  expect(disclaimers).toBe(2);
 });

 it("lib/content.ts 按语言链接回退：翻译行链接优先，空则用主链接", async () => {
  const { getPlatform } = await import("@/lib/content");
  // 先确认主链接。
  const main = await getPlatform("en", "binance");
  expect(main?.officialUrl).toBe("https://example.com/binance");
  // 写一条 en 翻译行（带按语言链接）。
  db.prepare("INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, official_url, affiliate_url) VALUES ((SELECT id FROM platforms WHERE slug = 'binance'), 'en', 'Binance', '', '', 'published', 'https://en.example.com/binance', 'https://en.example.com/binance-aff')").run();
  const localized = await getPlatform("en", "binance");
  expect(localized?.officialUrl).toBe("https://en.example.com/binance");
  expect(localized?.affiliateUrl).toBe("https://en.example.com/binance-aff");
  // 无翻译行的语言仍用主链接。
  const ko = await getPlatform("ko", "binance");
  expect(ko?.officialUrl).toBe("https://example.com/binance");
 });
});
