/**
 * I2 组：BK8 下线回归测试（2026-11-28 用户决定）。
 * 内存 D1（node:sqlite，tests/fake-d1 同款替身）：
 * 先重建“下线前含 BK8 的旧库”（下线前 Web3 44 + Fun Web 8 = 52 家；
 * BK8 的 FAQ 36 行 = Q1/Q2/Q3 27 行 + H2 组 migration-035 的 Q4 9 行、
 * 奖励 9 行、公告 1 行、打标 3 行），
 * 再执行 database/migration-037-bk8-removal-20261128.sql，断言：
 *  1) 平台行软删除（active=0、deleted_at 非空），其余 43 家 Web3 与 8 家
 *     Fun Web 不动；Web3 总数 44→43，赌场 16→15；
 *  2) FAQ/奖励/公告/打标行被清理（这几表无 deleted_at 列，只能硬删除），
 *     Q4 行与 Q1/Q2/Q3 同等处理，不留任何 BK8 FAQ 行；
 *  3) 迁移幂等（重跑不改 deleted_at、不动其他行）；
 *  4) 前台不再显示 BK8：列表/分类/详情（getPlatform 返回 null → 详情页 notFound）、
 *     搜索、FAQ/奖励公开读取、点击榜单；历史点击/评价数据保留备查；
 *  5) Affiliate 点击入口拒绝 bk8（400），Aster 仍可跳转；
 *  6) 种子不再复活 BK8（静态列表与种子文件已无 BK8）；
 *  7) 首页轮播副标题动态计数为 43（F1 N04 的 {count} 模板 + 实际在营轮播平台数）；
 *  8) 代码库无残留写死 44（历史迁移文件与 migration-023 旧断言除外）。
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

const { db } = await import("./fake-d1");
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
/** 下线前旧库：Web3 44（CEX 15 / DEX 13 / Casino 16，含 BK8）+ Fun Web 8。 */
const OLD_SLUGS: Array<[string, string, number]> = [
  ["binance", "cex", 10], ["okx", "cex", 20], ["bybit", "cex", 30], ["coinbase", "cex", 40],
  ["kraken", "cex", 50], ["upbit", "cex", 60], ["bitget", "cex", 70], ["kucoin", "cex", 80],
  ["gate-io", "cex", 90], ["cwallet", "cex", 100],
  ["mexc", "cex", 110], ["htx", "cex", 120], ["bingx", "cex", 130], ["coinex", "cex", 140], ["phemex", "cex", 150],
  ["1inch", "dex", 10], ["pancakeswap", "dex", 20], ["gmx", "dex", 30], ["uniswap", "dex", 40],
  ["hyperliquid", "dex", 50], ["tokenpocket", "dex", 60], ["imtoken", "dex", 70],
  ["metamask", "dex", 80], ["aster", "dex", 90], ["dydx", "dex", 100],
  ["jupiter", "dex", 110], ["lighter", "dex", 120], ["paradex", "dex", 130],
  ["shuffle", "casino", 10], ["bc-game", "casino", 20], ["stake", "casino", 30],
  ["betfury", "casino", 40], ["rainbet", "casino", 50], ["duelbits", "casino", 60],
  ["gamdom", "casino", 70], ["thrill", "casino", 80], ["betpanda", "casino", 90],
  ["cloudbet", "casino", 100], ["dexsport", "casino", 110], ["roobet", "casino", 120],
  ["rollbit", "casino", 130], ["sportsbet", "casino", 140], ["fortunejack", "casino", 150],
  ["bk8", "casino", 160],
  ["missav", "fun-web", 10], ["pornhub", "fun-web", 20], ["xvideos", "fun-web", 30],
  ["xnxx", "fun-web", 40], ["xhamster", "fun-web", 50], ["eslive", "fun-web", 60],
  ["nordvpn", "fun-web", 70], ["surfshark", "fun-web", 80],
];

let bk8DeletedAt = "";

beforeAll(() => {
  db.exec(read("database/d1-schema.sql"));
  db.exec(read("database/migration-003-v38.sql"));
  db.exec(read("database/migration-006-platform-rewards.sql"));
  // 分类（platforms.category 外键指向 platform_categories）。
  for (const [slug, name, sort] of [["cex", "CEX", 1], ["dex", "Chain DEX", 2], ["casino", "Crypto Casino", 3], ["fun-web", "Fun Web", 4]] as const) {
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES (?, ?, '', ?, 1)").run(slug, name, sort);
  }
  // 下线前旧库：52 家平台全部在营。
  for (const [slug, category, sort] of OLD_SLUGS) {
    db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, 1)",
    ).run(`seed_${slug}`, slug, slug, category, slug === "aster" ? "https://www.asterdex.com" : `https://example.com/${slug}`, sort);
  }
  // BK8 的 FAQ（9 语言 × 4 条：Q1/Q2/Q3 种子行 + Q4 migration-035 行）+
  // 奖励 9 行 + 公告 1 行 + 翻译 2 行（翻译保留备查）+ 评价 1 行（保留备查）。
  for (const locale of LOCALES) {
    for (let n = 1; n <= 4; n += 1) {
      db.prepare(
        "INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status) VALUES (?, (SELECT id FROM platforms WHERE slug = 'bk8'), ?, ?, ?, ?, 'published')",
      ).run(`faq-bk8-${locale}-${n}`, locale, `Q${n}`, `A${n}`, n);
    }
    db.prepare(
      "INSERT INTO platform_rewards (id, platform_id, locale, title, body, status) VALUES (?, (SELECT id FROM platforms WHERE slug = 'bk8'), ?, 'T', 'B', 'published')",
    ).run(`rw-bk8-${locale}`, locale);
  }
  db.prepare(
    "INSERT INTO platform_announcements (id, platform_id, locale, title, body, status) VALUES ('an-bk8-en', (SELECT id FROM platforms WHERE slug = 'bk8'), 'en', 'T', 'B', 'published')",
  ).run();
  for (const locale of ["en", "zh-CN"] as const) {
    db.prepare(
      "INSERT INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'bk8'), ?, 'BK8', '', '', 'published', 1)",
    ).run(locale);
  }
  db.prepare(
    "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES ('rv-bk8-1', 'bk8', 5, 'ok', 'U', 'approved')",
  ).run();
  // Aster 的 FAQ 3 条（对照组：迁移不得动其他平台）。
  for (let n = 1; n <= 3; n += 1) {
    db.prepare(
      "INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status) VALUES (?, (SELECT id FROM platforms WHERE slug = 'aster'), 'en', ?, ?, ?, 'published')",
    ).run(`faq-aster-en-${n}`, `Q${n}`, `A${n}`, n);
  }
  // 打标：migration-016 落库（含 BK8 的 3 行；守卫要求平台行在营）。
  db.exec(read("database/migration-016-tags.sql"));
  // 点击历史：BK8 与 Aster 各 1 次（今天），供榜单断言用。
  const today = new Date().toISOString().slice(0, 10);
  for (const slug of ["bk8", "aster"]) {
    db.prepare(
      "INSERT INTO platform_clicks (platform_slug, viewer_hash, day, created_at) VALUES (?, ?, ?, datetime('now'))",
    ).run(slug, `hash-${slug}`, today);
  }
  // 应用 migration-037。
  db.exec(read("database/migration-037-bk8-removal-20261128.sql"));
  bk8DeletedAt = (
    db.prepare("SELECT deleted_at AS d FROM platforms WHERE slug = 'bk8'").get() as { d: string }
  ).d;
});

describe("BK8 下线：migration-037 数据层", () => {
  it("平台行软删除，Web3 44→43 家、赌场 16→15 家，其余 51 家不动", () => {
    const bk8 = db.prepare("SELECT active AS a, deleted_at AS d FROM platforms WHERE slug = 'bk8'").get() as { a: number; d: string };
    expect(bk8.a).toBe(0);
    expect(bk8.d).toBeTruthy();
    expect(bk8.d).toBe(bk8DeletedAt);
    const live = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL").get() as { n: number };
    expect(live.n).toBe(51);
    const web3 = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category IN ('cex', 'dex', 'casino') AND deleted_at IS NULL").get() as { n: number };
    expect(web3.n).toBe(43);
    const casino = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = 'casino' AND deleted_at IS NULL").get() as { n: number };
    expect(casino.n).toBe(15);
    const aster = db.prepare("SELECT active AS a, deleted_at AS d, sort_order AS s FROM platforms WHERE slug = 'aster'").get() as { a: number; d: string | null; s: number };
    expect(aster).toEqual({ a: 1, d: null, s: 90 });
  });

  it("BK8 的 FAQ 36 行（含 Q4 9 行）/奖励/公告/打标行已清理，其他平台 FAQ 不动", () => {
    const gid = "seed_bk8";
    const faqs = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ?").get(gid) as { n: number };
    expect(faqs.n).toBe(0);
    const q4 = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ? AND sort_order = 4").get(gid) as { n: number };
    expect(q4.n).toBe(0);
    const rewards = db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = ?").get(gid) as { n: number };
    expect(rewards.n).toBe(0);
    const anns = db.prepare("SELECT COUNT(*) AS n FROM platform_announcements WHERE platform_id = ?").get(gid) as { n: number };
    expect(anns.n).toBe(0);
    const tags = db.prepare("SELECT COUNT(*) AS n FROM platform_tags WHERE platform_id = ?").get(gid) as { n: number };
    expect(tags.n).toBe(0);
    const asterFaqs = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = 'seed_aster'").get() as { n: number };
    expect(asterFaqs.n).toBe(3);
  });

  it("翻译行保留备查（恢复平台时复用），历史点击/评价保留备查", () => {
    const trs = db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = 'seed_bk8'").get() as { n: number };
    expect(trs.n).toBe(2);
    const clicks = db.prepare("SELECT COUNT(*) AS n FROM platform_clicks WHERE platform_slug = 'bk8'").get() as { n: number };
    expect(clicks.n).toBe(1);
    const reviews = db.prepare("SELECT COUNT(*) AS n FROM platform_reviews WHERE platform_slug = 'bk8'").get() as { n: number };
    expect(reviews.n).toBe(1);
  });

  it("迁移幂等：重跑后 deleted_at 不变、在营数仍为 51", () => {
    db.exec(read("database/migration-037-bk8-removal-20261128.sql"));
    const bk8 = db.prepare("SELECT deleted_at AS d FROM platforms WHERE slug = 'bk8'").get() as { d: string };
    expect(bk8.d).toBe(bk8DeletedAt);
    const live = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL").get() as { n: number };
    expect(live.n).toBe(51);
  });
});

describe("BK8 下线：前台不再显示", () => {
  it("列表/分类/详情：getPlatforms 51 家、Web3 43 家、赌场 15 家；getPlatform('bk8') 为 null（详情页走 notFound）", async () => {
    const { getPlatforms, getPlatform } = await import("@/lib/content");
    const all = await getPlatforms("en");
    expect(all).toHaveLength(51);
    expect(all.map((p) => p.slug)).not.toContain("bk8");
    const casino = await getPlatforms("en", "casino");
    expect(casino).toHaveLength(15);
    expect(casino.map((p) => p.slug)).not.toContain("bk8");
    expect((await getPlatforms("en", "cex")).length).toBe(15);
    expect((await getPlatforms("en", "dex")).length).toBe(13);
    expect(await getPlatform("en", "bk8")).toBeNull();
    expect((await getPlatform("en", "aster"))?.slug).toBe("aster");
  });

  it("搜索 'bk8' / 'BK8' 无结果", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { searchPlatforms } = await import("@/lib/search");
    const all = await getPlatforms("en");
    expect(searchPlatforms(all, "bk8")).toHaveLength(0);
    expect(searchPlatforms(all, "BK8")).toHaveLength(0);
    // 对照组："aster" 命中 Aster（精确，第一位）与 xHamster（子序列
    // a-s-t-e-r，搜索本身的模糊行为）；BK8 不在其中。
    const asterHits = searchPlatforms(all, "aster");
    expect(asterHits[0]?.platform.slug).toBe("aster");
    expect(asterHits.map((r) => r.platform.slug)).not.toContain("bk8");
  });

  it("FAQ/奖励公开读取：BK8 返回空/404，Aster 正常", async () => {
    const { getPlatformFaqs, getPlatformReward } = await import("@/lib/rewards");
    const { makeD1 } = await import("./fake-d1");
    const d1 = makeD1(db);
    expect(await getPlatformFaqs(d1, "bk8", "en")).toEqual([]);
    expect(await getPlatformReward(d1, "bk8", "en")).toBeNull();
    expect((await getPlatformFaqs(d1, "aster", "en")).length).toBe(3);
  });

  it("点击榜单不再含 BK8（含历史点击的 Aster 仍在）", async () => {
    const { getLeaderboard } = await import("@/lib/leaderboard");
    const { makeD1 } = await import("./fake-d1");
    const d1 = makeD1(db);
    const board = await getLeaderboard(d1, { range: "today" });
    expect(board.items.map((i) => i.slug)).not.toContain("bk8");
    expect(board.items.map((i) => i.slug)).toContain("aster");
  });

  it("Affiliate 点击：bk8 返回 400，aster 正常跳转", async () => {
    const click = await import("@/app/api/affiliate/click/route");
    const bad = await click.GET(new Request("http://localhost/api/affiliate/click?slug=bk8"));
    expect(bad.status).toBe(400);
    const ok = await click.GET(new Request("http://localhost/api/affiliate/click?slug=aster"));
    expect([301, 302, 307, 308]).toContain(ok.status);
    expect(ok.headers.get("location") ?? "").toContain("asterdex.com");
  });
});

describe("BK8 下线：种子不再复活", () => {
  it("静态平台列表与种子文件已无 BK8", async () => {
    const { PLATFORMS, getPlatform } = await import("@/lib/data/platforms");
    expect(PLATFORMS).toHaveLength(43);
    expect(getPlatform("bk8")).toBeUndefined();
    expect(read("database/seed.sql")).not.toContain("'bk8'");
    expect(read("database/seed-platform-faqs.sql")).not.toContain("faq-bk8-");
    expect(read("database/seed-platform-rewards-20261127.sql")).not.toContain("rw-bk8-");
    expect(read("lib/data/brands.ts")).not.toContain("bk8");
    expect(read("lib/platform-i18n.ts")).not.toContain("bk8");
    expect(read("lib/data/tags.ts")).not.toContain("bk8");
    expect(read("lib/translate.ts")).not.toContain("BK8");
    expect(read("lib/d1.ts")).not.toContain("BK8");
    // 点击路由：白名单与官方链接表均无 bk8（注释提及下线决定除外）。
    const click = read("app/api/affiliate/click/route.ts");
    expect(click).not.toContain('"bk8"');
    expect(click).not.toContain("bk8:");
  });
});

describe("BK8 下线：轮播副标题动态计数为 43", () => {
  it("静态轮播口径 43 家；zh-CN partnersSub 模板填入 43 得“43 家”", async () => {
    const { PLATFORMS } = await import("@/lib/data/platforms");
    const carousel = PLATFORMS.filter((p) => ["cex", "dex", "casino"].includes(p.category));
    expect(carousel).toHaveLength(43);
    const dict = JSON.parse(read("locales/zh-CN.json")) as { home: { partnersSub: string } };
    expect(dict.home.partnersSub).toContain("{count}");
    expect(dict.home.partnersSub.replace("{count}", String(carousel.length))).toBe(
      "43 家 CEX、DEX 和 Casino 合作平台",
    );
  });
});

describe("BK8 下线：代码库无残留写死 44", () => {
  it("源码与种子文件不再含“44 家”/“44家”；测试不再有平台数 44 的断言", () => {
    const found: string[] = [];
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name === ".next" || e.name === ".wrangler") continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...walk(p));
        else if (/\.(ts|tsx|json|sql)$/.test(e.name)) out.push(p);
      }
      return out;
    };
    // 历史迁移文件（migration-*.sql）与 docs  dated 报告不在扫描范围：
    // 迁移文件是已应用的历史记录，023 的 44 条清除 UPDATE 等均为当时实况。
    for (const f of [
      ...walk(path.join(root, "lib")),
      ...walk(path.join(root, "app")),
      ...walk(path.join(root, "locales")),
      "database/seed.sql",
      "database/seed-platform-faqs.sql",
      "database/seed-platform-rewards-20261127.sql",
      "database/seed-platform-rewards-bcgame.sql",
      "database/seed-fun-web.sql",
      "database/seed-expansion-candidates-20261127.sql",
      "database/seed-detail-sections.sql",
      "database/seed-tags-fun-web-proposed.sql",
    ]) {
      const src = fs.readFileSync(f, "utf8");
      if (src.includes("44 家") || src.includes("44家")) found.push(`${f} 含“44 家”`);
    }
    // 测试断言：平台数 44 的硬编码断言已全部改为 43；
    // tests/link-fallback.test.ts 例外——它断言的是历史迁移文件
    // migration-023 本身含 44 条清除占位 UPDATE（当时实况，不改）。
    // 本文件自身除外——扫描的模式字面量就写在本文件源码里。
    // tests/f1-frontend-wiring.test.ts 例外——它只在否定断言里出现
    // “44 家”（expect(src).not.toContain('"44 家"')，守卫首页副标题
    // 不写死 44），不是写死计数。
    for (const f of walk(path.join(root, "tests"))) {
      if (f.endsWith("link-fallback.test.ts")) continue;
      if (f.endsWith("bk8-removal.test.ts")) continue;
      if (f.endsWith("f1-frontend-wiring.test.ts")) continue;
      const src = fs.readFileSync(f, "utf8");
      if (src.includes("44 家") || src.includes("44家")) found.push(`${f} 含“44 家”`);
      if (/toHaveLength\(44\)/.test(src) || /\.toBe\(44\)/.test(src)) found.push(`${f} 含 44 断言`);
    }
    expect(found).toEqual([]);
  });
});
