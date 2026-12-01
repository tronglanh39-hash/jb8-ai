/**
 * A 组：GMGN 下线回归测试（2026-11-27 用户决定）。
 * 内存 D1（node:sqlite，tests/fake-d1 同款替身）：
 * 先重建“下线前含 GMGN 的旧库”（31 家平台 + GMGN 的 FAQ/奖励/点击历史），
 * 再执行 database/migration-010-gmgn-removal.sql，断言：
 *  1) 平台行软删除（active=0、deleted_at 非空），其余 30 家不动，Aster 不动；
 *  2) FAQ/奖励/公告行被清理（这两表无 deleted_at 列，只能硬删除）；
 *  3) 迁移幂等（重跑不改 deleted_at、不动其他行）；
 *  4) 前台不再显示 GMGN：列表/分类/详情（getPlatform 返回 null → 详情页 notFound）、
 *     搜索、FAQ/奖励公开读取、点击榜单；历史点击数据保留备查；
 *  5) Affiliate 点击入口拒绝 gmgn（400），Aster 仍可跳转；
 *  6) 种子不再复活 GMGN（静态列表与种子文件已无 GMGN）。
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
const OLD_SLUGS: Array<[string, string, number]> = [
  ["binance", "cex", 10], ["okx", "cex", 20], ["bybit", "cex", 30], ["coinbase", "cex", 40],
  ["kraken", "cex", 50], ["upbit", "cex", 60], ["bitget", "cex", 70], ["kucoin", "cex", 80],
  ["gate-io", "cex", 90], ["cwallet", "cex", 100],
  ["1inch", "dex", 110], ["pancakeswap", "dex", 120], ["gmx", "dex", 130], ["uniswap", "dex", 140],
  ["hyperliquid", "dex", 150], ["gmgn", "dex", 160], ["tokenpocket", "dex", 170],
  ["imtoken", "dex", 180], ["metamask", "dex", 190], ["aster", "dex", 200],
  ["bc-game", "casino", 200], ["stake", "casino", 210], ["shuffle", "casino", 220],
  ["thrill", "casino", 230], ["bk8", "casino", 240], ["betfury", "casino", 250],
  ["betpanda", "casino", 260], ["rainbet", "casino", 270], ["cloudbet", "casino", 280],
  ["dexsport", "casino", 290], ["roobet", "casino", 300],
];

let gmgnDeletedAt = "";

beforeAll(() => {
  db.exec(read("database/d1-schema.sql"));
  db.exec(read("database/migration-003-v38.sql"));
  db.exec(read("database/migration-006-platform-rewards.sql"));
  // 分类（platforms.category 外键指向 platform_categories）。
  for (const [slug, name, sort] of [["cex", "CEX", 1], ["dex", "Chain DEX", 2], ["casino", "Crypto Casino", 3]] as const) {
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES (?, ?, '', ?, 1)").run(slug, name, sort);
  }
  // 下线前旧库：31 家平台全部在营。
  // 注意（2026-11-28 链接兜底）：official_url 现为无真实 Affiliate 链接时
  // 的兜底跳转目的地，因此被点击断言的 aster 须用真实官网；其余行沿用
  // example.com 占位值（从未被点击断言读到，不影响任何断言）。
  for (const [slug, category, sort] of OLD_SLUGS) {
    db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, 1)",
    ).run(`seed_${slug}`, slug, slug, category, slug === "aster" ? "https://www.asterdex.com" : `https://example.com/${slug}`, sort);
  }
  // GMGN 的 FAQ（9 语言 × 3 条）+ 1 条奖励行（模拟“若曾有内容”的清理路径）+ 1 条公告。
  for (const locale of LOCALES) {
    for (let n = 1; n <= 3; n += 1) {
      db.prepare(
        "INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status) VALUES (?, (SELECT id FROM platforms WHERE slug = 'gmgn'), ?, ?, ?, ?, 'published')",
      ).run(`faq-gmgn-${locale}-${n}`, locale, `Q${n}`, `A${n}`, n);
    }
  }
  db.prepare(
    "INSERT INTO platform_rewards (id, platform_id, locale, title, body, status) VALUES ('rw-gmgn-en', (SELECT id FROM platforms WHERE slug = 'gmgn'), 'en', 'T', 'B', 'published')",
  ).run();
  db.prepare(
    "INSERT INTO platform_announcements (id, platform_id, locale, title, body, status) VALUES ('an-gmgn-en', (SELECT id FROM platforms WHERE slug = 'gmgn'), 'en', 'T', 'B', 'published')",
  ).run();
  // Aster 的 FAQ 3 条（对照组：迁移不得动其他平台）。
  for (let n = 1; n <= 3; n += 1) {
    db.prepare(
      "INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status) VALUES (?, (SELECT id FROM platforms WHERE slug = 'aster'), 'en', ?, ?, ?, 'published')",
    ).run(`faq-aster-en-${n}`, `Q${n}`, `A${n}`, n);
  }
  // 点击历史：GMGN 与 Aster 各 1 次（今天），供榜单断言用。
  const today = new Date().toISOString().slice(0, 10);
  for (const slug of ["gmgn", "aster"]) {
    db.prepare(
      "INSERT INTO platform_clicks (platform_slug, viewer_hash, day, created_at) VALUES (?, ?, ?, datetime('now'))",
    ).run(slug, `hash-${slug}`, today);
  }
  // 应用 migration-010。
  db.exec(read("database/migration-010-gmgn-removal.sql"));
  gmgnDeletedAt = (
    db.prepare("SELECT deleted_at AS d FROM platforms WHERE slug = 'gmgn'").get() as { d: string }
  ).d;
});

describe("GMGN 下线：migration-010 数据层", () => {
  it("平台行软删除，其余 30 家与 Aster 不动", () => {
    const gmgn = db.prepare("SELECT active AS a, deleted_at AS d FROM platforms WHERE slug = 'gmgn'").get() as { a: number; d: string };
    expect(gmgn.a).toBe(0);
    expect(gmgn.d).toBeTruthy();
    expect(gmgn.d).toBe(gmgnDeletedAt);
    const live = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL").get() as { n: number };
    expect(live.n).toBe(30);
    const aster = db.prepare("SELECT active AS a, deleted_at AS d, sort_order AS s FROM platforms WHERE slug = 'aster'").get() as { a: number; d: string | null; s: number };
    expect(aster).toEqual({ a: 1, d: null, s: 200 });
  });

  it("GMGN 的 FAQ/奖励/公告行已清理，其他平台 FAQ 不动", () => {
    const gid = "seed_gmgn";
    const faqs = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ?").get(gid) as { n: number };
    expect(faqs.n).toBe(0);
    const rewards = db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = ?").get(gid) as { n: number };
    expect(rewards.n).toBe(0);
    const anns = db.prepare("SELECT COUNT(*) AS n FROM platform_announcements WHERE platform_id = ?").get(gid) as { n: number };
    expect(anns.n).toBe(0);
    const asterFaqs = db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = 'seed_aster'").get() as { n: number };
    expect(asterFaqs.n).toBe(3);
  });

  it("迁移幂等：重跑后 deleted_at 不变、在营数仍为 30", () => {
    db.exec(read("database/migration-010-gmgn-removal.sql"));
    const gmgn = db.prepare("SELECT deleted_at AS d FROM platforms WHERE slug = 'gmgn'").get() as { d: string };
    expect(gmgn.d).toBe(gmgnDeletedAt);
    const live = db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE deleted_at IS NULL").get() as { n: number };
    expect(live.n).toBe(30);
  });

  it("历史点击数据保留备查（只删展示，不删真实事件）", () => {
    const clicks = db.prepare("SELECT COUNT(*) AS n FROM platform_clicks WHERE platform_slug = 'gmgn'").get() as { n: number };
    expect(clicks.n).toBe(1);
  });
});

describe("GMGN 下线：前台不再显示", () => {
  it("列表/分类/详情：getPlatforms 30 家、DEX 9 家；getPlatform('gmgn') 为 null（详情页走 notFound）", async () => {
    const { getPlatforms, getPlatform } = await import("@/lib/content");
    const all = await getPlatforms("en");
    expect(all).toHaveLength(30);
    expect(all.map((p) => p.slug)).not.toContain("gmgn");
    const dex = await getPlatforms("en", "dex");
    expect(dex).toHaveLength(9);
    expect(await getPlatform("en", "gmgn")).toBeNull();
    expect((await getPlatform("en", "aster"))?.slug).toBe("aster");
  });

  it("搜索 'gmgn' 无结果", async () => {
    const { getPlatforms } = await import("@/lib/content");
    const { searchPlatforms } = await import("@/lib/search");
    const all = await getPlatforms("en");
    expect(searchPlatforms(all, "gmgn")).toHaveLength(0);
    expect(searchPlatforms(all, "aster")).toHaveLength(1);
  });

  it("FAQ/奖励公开读取：GMGN 返回空/404，Aster 正常", async () => {
    const { getPlatformFaqs, getPlatformReward } = await import("@/lib/rewards");
    const { makeD1 } = await import("./fake-d1");
    const d1 = makeD1(db);
    expect(await getPlatformFaqs(d1, "gmgn", "en")).toEqual([]);
    expect(await getPlatformReward(d1, "gmgn", "en")).toBeNull();
    expect((await getPlatformFaqs(d1, "aster", "en")).length).toBe(3);
  });

  it("点击榜单不再含 GMGN（含历史点击的 Aster 仍在）", async () => {
    const { getLeaderboard } = await import("@/lib/leaderboard");
    const { makeD1 } = await import("./fake-d1");
    const d1 = makeD1(db);
    const board = await getLeaderboard(d1, { range: "today" });
    expect(board.items.map((i) => i.slug)).not.toContain("gmgn");
    expect(board.items.map((i) => i.slug)).toContain("aster");
  });

  it("Affiliate 点击：gmgn 返回 400，aster 正常跳转", async () => {
    const click = await import("@/app/api/affiliate/click/route");
    const bad = await click.GET(new Request("http://localhost/api/affiliate/click?slug=gmgn"));
    expect(bad.status).toBe(400);
    const ok = await click.GET(new Request("http://localhost/api/affiliate/click?slug=aster"));
    expect([301, 302, 307, 308]).toContain(ok.status);
    expect(ok.headers.get("location") ?? "").toContain("asterdex.com");
  });
});

describe("GMGN 下线：种子不再复活", () => {
  it("静态平台列表与种子文件已无 GMGN", async () => {
    const { PLATFORMS, getPlatform } = await import("@/lib/data/platforms");
    expect(PLATFORMS).toHaveLength(43);
    expect(getPlatform("gmgn")).toBeUndefined();
    expect(read("database/seed.sql")).not.toContain("'gmgn'");
    expect(read("database/seed-platform-faqs.sql")).not.toContain("faq-gmgn-");
    expect(read("lib/data/brands.ts")).not.toContain("gmgn");
    expect(read("lib/platform-i18n.ts")).not.toContain("gmgn");
  });
});
