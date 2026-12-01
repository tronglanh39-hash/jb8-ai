/**
 * 链接兜底（2026-11-28）实测：占位 Affiliate 链接按缺失处理，对外跳转
 * 兜底到官方网址；真实 Affiliate 链接行为不变；ESLive 不动。
 * 内存 D1（node:sqlite）+ 各迁移文件实测；只用本地库，不动线上 D1。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";
import { DatabaseSync } from "node:sqlite";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const req = (url: string) => new Request(`http://localhost${url}`);

const PLACEHOLDER_BINANCE =
  "https://www.binance.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-binance";
const REAL_OKX = "https://www.okx.com/join/12345678";

function seedPlatform(slug: string, category: string, officialUrl: string, affiliateUrl: string, sortOrder: number) {
  db.prepare(
    "INSERT OR REPLACE INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
  ).run(`seed_${slug}`, slug, slug, category, officialUrl, affiliateUrl, sortOrder);
}

describe("链接兜底判定（lib/link-fallback.ts）", () => {
  it("占位：空 / # / 示例域名 / jb8 UTM 占位 / 与官网完全相同", async () => {
    const { isPlaceholderAffiliateUrl, isRealAffiliateUrl } = await import("@/lib/link-fallback");
    const official = "https://www.binance.com";
    for (const v of ["", "   ", "#", "https://example.com/ref/abc", "not a url", PLACEHOLDER_BINANCE, official]) {
      expect(isPlaceholderAffiliateUrl(v, official), v).toBe(true);
      expect(isRealAffiliateUrl(v, official), v).toBe(false);
    }
    // 占位 UTM 缺一个参数也不再是占位：带 ref 参数即为真实链接。
    expect(isPlaceholderAffiliateUrl("https://www.binance.com?ref=ABC123", official)).toBe(false);
  });

  it("真实：不同合作方域名 / 不同推广路径 / 同源同路径带归因参数", async () => {
    const { isPlaceholderAffiliateUrl } = await import("@/lib/link-fallback");
    expect(isPlaceholderAffiliateUrl("https://affiliates.mexc.com/join/xyz", "https://www.mexc.com")).toBe(false);
    expect(isPlaceholderAffiliateUrl("https://www.bitget.com/affiliates?code=abc", "https://www.bitget.com")).toBe(false);
    expect(isPlaceholderAffiliateUrl("https://docs.gmx.io/docs/referrals", "https://gmx.io")).toBe(false);
    expect(isPlaceholderAffiliateUrl("https://app.hyperliquid.xyz/referrals", "https://hyperliquid.xyz")).toBe(false);
    expect(isPlaceholderAffiliateUrl("https://www.okx.com/join/12345678", "https://www.okx.com")).toBe(false);
  });

  it("resolveOutboundLink 三态：真实走推广、占位走官网、双无为 none", async () => {
    const { resolveOutboundLink } = await import("@/lib/link-fallback");
    expect(resolveOutboundLink({ affiliateUrl: REAL_OKX, officialUrl: "https://www.okx.com" })).toEqual({
      kind: "affiliate",
      url: REAL_OKX,
    });
    expect(resolveOutboundLink({ affiliateUrl: PLACEHOLDER_BINANCE, officialUrl: "https://www.binance.com" })).toEqual({
      kind: "official",
      url: "https://www.binance.com",
    });
    expect(resolveOutboundLink({ affiliateUrl: "", officialUrl: "https://yeslive.st/vip/" })).toEqual({
      kind: "official",
      url: "https://yeslive.st/vip/",
    });
    expect(resolveOutboundLink({ affiliateUrl: "", officialUrl: "" })).toEqual({ kind: "none", url: null });
    expect(resolveOutboundLink({ affiliateUrl: "#", officialUrl: "" })).toEqual({ kind: "none", url: null });
    // D1 已配置的官方网址以库为准：路由不二次核验官方域名（线上核查
    // 52 家均为真实官网；核查时口径，BK8 下线后为 51 家；example 域名仅用于识别 affiliate 占位）。
    expect(resolveOutboundLink({ affiliateUrl: "", officialUrl: "https://example.com/aster" })).toEqual({
      kind: "official",
      url: "https://example.com/aster",
    });
  });
});

describe("点击路由兜底（/api/affiliate/click，内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-006-platform-rewards.sql"));
    for (const c of ["cex", "dex", "casino", "fun-web"]) {
      db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, sort_order, active) VALUES (?, ?, 1, 1)").run(c, c);
    }
    // 注意：platforms 有 (category, sort_order) 部分唯一索引，同分类行
    // 须用不同 sort_order，否则 INSERT OR REPLACE 会互相顶掉。
    seedPlatform("binance", "cex", "https://www.binance.com", PLACEHOLDER_BINANCE, 10);
    seedPlatform("okx", "cex", "https://www.okx.com", REAL_OKX, 20);
    seedPlatform("kraken", "cex", "", "", 30);
    seedPlatform("eslive", "fun-web", "https://yeslive.st/vip/", "", 10);
    seedPlatform("missav", "fun-web", "https://missav.ws", "", 20);
  });

  const affiliateEventCount = () =>
    (db.prepare("SELECT COUNT(*) AS n FROM affiliate_events").get() as { n: number }).n;

  it("占位平台点击 307 到官方网址：无 UTM、无 click_id、不进 Affiliate 统计", async () => {
    const { GET } = await import("@/app/api/affiliate/click/route");
    const before = affiliateEventCount();
    const res = await GET(req("/api/affiliate/click?slug=binance&source=organic"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://www.binance.com/");
    expect(res.headers.get("location")).not.toContain("utm_source");
    expect(res.headers.get("location")).not.toContain("click_id");
    expect(res.headers.get("x-jb8-link-kind")).toBe("official");
    expect(res.headers.get("x-jb8-affiliate-recorded")).toBe("skipped");
    expect(res.headers.get("x-jb8-click-id")).toBeNull();
    expect(affiliateEventCount()).toBe(before);
  });

  it("真实 Affiliate 链接点击行为不变：307 + UTM + click_id + 记 affiliate_events", async () => {
    const { GET } = await import("@/app/api/affiliate/click/route");
    const before = affiliateEventCount();
    const res = await GET(req("/api/affiliate/click?slug=okx&source=telegram"));
    expect(res.status).toBe(307);
    const loc = res.headers.get("location") ?? "";
    expect(loc.startsWith("https://www.okx.com/join/12345678")).toBe(true);
    expect(loc).toContain("utm_source=telegram");
    expect(loc).toContain("click_id=jb8_");
    expect(res.headers.get("x-jb8-link-kind")).toBe("affiliate");
    expect(res.headers.get("x-jb8-affiliate-recorded")).toBe("d1");
    expect(res.headers.get("x-jb8-click-id")).toMatch(/^jb8_/);
    expect(affiliateEventCount()).toBe(before + 1);
  });

  it("双无链接 503，不伪造跳转；非法 slug 400；Fun Web 同样走本路由兜底到官网", async () => {
    const { GET } = await import("@/app/api/affiliate/click/route");
    const none = await GET(req("/api/affiliate/click?slug=kraken"));
    expect(none.status).toBe(503);
    const body = (await none.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("OUTBOUND_URL_UNAVAILABLE");
    expect((await GET(req("/api/affiliate/click?slug=gmgn"))).status).toBe(400);
    // 2026-11-28 集成组：Fun Web 8 家走本路由（affiliate 均为空，兜底 307
    // 到官方网址，无 UTM、无 click_id、不写 Affiliate 统计）。
    const eslive = await GET(req("/api/affiliate/click?slug=eslive&source=organic"));
    expect(eslive.status).toBe(307);
    expect(eslive.headers.get("location")).toBe("https://yeslive.st/vip/");
    expect(eslive.headers.get("location")).not.toContain("click_id");
    expect(eslive.headers.get("x-jb8-link-kind")).toBe("official");
    expect(eslive.headers.get("x-jb8-affiliate-recorded")).toBe("skipped");
    const missav = await GET(req("/api/affiliate/click?slug=missav&source=organic"));
    expect(missav.status).toBe(307);
    expect(missav.headers.get("location")).toBe("https://missav.ws/");
    expect(missav.headers.get("location")).not.toContain("click_id");
    expect(missav.headers.get("x-jb8-link-kind")).toBe("official");
  });
});

describe("内容层归一化（lib/content.ts，内存 D1 实测）", () => {
  it("占位 affiliate 归一化为空且 hasAffiliate=false；真实链接保留且 hasAffiliate=true", async () => {
    const { getPlatform } = await import("@/lib/content");
    const binance = await getPlatform("zh-CN", "binance");
    expect(binance?.affiliateUrl).toBe("");
    expect(binance?.hasAffiliate).toBe(false);
    expect(binance?.officialUrl).toBe("https://www.binance.com");
    const okx = await getPlatform("zh-CN", "okx");
    expect(okx?.affiliateUrl).toBe(REAL_OKX);
    expect(okx?.hasAffiliate).toBe(true);
  });

  it("ESLive official_url 仍为用户填的值，affiliate 为空", async () => {
    const { getPlatform } = await import("@/lib/content");
    const eslive = await getPlatform("en", "eslive");
    expect(eslive?.officialUrl).toBe("https://yeslive.st/vip/");
    expect(eslive?.affiliateUrl).toBe("");
    expect(eslive?.hasAffiliate).toBe(false);
  });
});

describe("种子与迁移静态断言（占位链接不再出现）", () => {
  it("静态种子与点击路由不再含 jb8 UTM 占位链接", async () => {
    for (const f of [
      "lib/data/platforms.ts",
      "database/seed.sql",
      "database/seed-expansion-candidates-20261127.sql",
      "app/api/affiliate/click/route.ts",
    ]) {
      expect(read(f), f).not.toContain("utm_source=jb8");
    }
    const { PLATFORMS } = (await import("@/lib/data/platforms")) as {
      PLATFORMS: Array<{ slug: string; affiliateUrl?: string }>;
    };
    expect(PLATFORMS).toHaveLength(43);
    for (const p of PLATFORMS) {
      expect(p.affiliateUrl ?? "", p.slug).toBe("");
    }
  });

  it("详情页按 hasAffiliate 区分按钮与文案，不再以 affiliateUrl 非空判断", () => {
    const page = read("app/[locale]/platform/[slug]/page.tsx");
    expect(page).toContain("platform.hasAffiliate");
    expect(page).toContain("platform.officialNote");
    expect(page).toContain("platform.noOutboundLink");
    expect(page).not.toContain("platform.affiliateUrl");
    // sponsored 只在有真实 Affiliate 时加。P1 A-4：奖励 CTA 已与主按钮合并
    // 删除；sponsored 标记保留在主按钮的 Affiliate 分支上（官方分支不标）。
    expect(page).toContain('rel="noopener noreferrer sponsored"');
    expect(page).not.toContain("claimReward");
  });

  it("九语言均有 officialNote / noOutboundLink", () => {
    for (const loc of ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"]) {
      const dict = JSON.parse(read(`locales/${loc}.json`)) as {
        platform: Record<string, string>;
      };
      expect(dict.platform.officialNote, loc).toBeTruthy();
      expect(dict.platform.noOutboundLink, loc).toBeTruthy();
    }
  });

  it("迁移文件：44 条清除占位 UPDATE，无针对 eslive 的 UPDATE，ESLive 不变", () => {
    const sql = read("database/migration-023-link-fallback.sql");
    const updates = sql.split("\n").filter((l) => l.startsWith("UPDATE platforms SET affiliate_url = ''"));
    expect(updates).toHaveLength(44);
    for (const u of updates) {
      expect(u).not.toContain("eslive");
      expect(u).not.toContain("yeslive");
      expect(u).toContain("utm_source=jb8");
    }
    // BK8 修正已由集成组执行（用户 2026-11-27 定国际站以 BK8.io 为准）：
    // 未注释的 official_url UPDATE 恰好一条，且只把 bk8.com 改为 bk8.io。
    const liveLines = sql.split("\n").filter((l) => !l.trim().startsWith("--"));
    const officialUpdates = liveLines.filter((l) => l.includes("SET official_url"));
    expect(officialUpdates).toHaveLength(1);
    expect(officialUpdates[0]).toContain("slug = 'bk8'");
    expect(officialUpdates[0]).toContain("official_url = 'https://bk8.io'");
    expect(officialUpdates[0]).toContain("official_url = 'https://www.bk8.com'");

    // 在独立内存库上执行迁移：占位清零、真实链接保留、ESLive 不变。
    const mem = new DatabaseSync(":memory:");
    mem.exec(read("database/d1-schema.sql"));
    mem.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, sort_order, active) VALUES ('cex', 'CEX', 1, 1)").run();
    mem.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, sort_order, active) VALUES ('fun-web', 'Fun Web', 4, 1)").run();
    mem.prepare("INSERT INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order, active) VALUES ('1','binance','Binance','cex','https://www.binance.com',?,10,1)").run(PLACEHOLDER_BINANCE);
    mem.prepare("INSERT INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order, active) VALUES ('2','okx','OKX','cex','https://www.okx.com',?,20,1)").run(REAL_OKX);
    mem.prepare("INSERT INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order, active) VALUES ('3','eslive','ESLive','fun-web','https://yeslive.st/vip/','',10,1)").run();
    mem.prepare("INSERT INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order, active) VALUES ('4','bk8','BK8','cex','https://www.bk8.com',?,40,1)").run("https://www.bk8.com?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-bk8");
    mem.exec(sql);
    const rows = mem.prepare("SELECT slug, official_url, affiliate_url FROM platforms ORDER BY slug").all() as Array<{
      slug: string;
      official_url: string;
      affiliate_url: string;
    }>;
    expect(rows.find((r) => r.slug === "binance")?.affiliate_url).toBe("");
    expect(rows.find((r) => r.slug === "okx")?.affiliate_url).toBe(REAL_OKX);
    const eslive = rows.find((r) => r.slug === "eslive");
    expect(eslive?.official_url).toBe("https://yeslive.st/vip/");
    expect(eslive?.affiliate_url).toBe("");
    expect(rows.find((r) => r.slug === "bk8")?.official_url).toBe("https://bk8.io");
    expect(rows.find((r) => r.slug === "bk8")?.affiliate_url).toBe("");
    expect(
      (mem.prepare("SELECT COUNT(*) AS n FROM platforms WHERE affiliate_url LIKE '%utm_source=jb8%'").get() as { n: number }).n,
    ).toBe(0);
  });
});
