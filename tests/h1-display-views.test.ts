/**
 * H1 组实测（vitest + node:sqlite 内存 D1 替身）：平台展示浏览数种子默认值。
 * 用户决定 2026-11-28 04:23：全部在营项目（43 家 Web3 + 8 家 Fun Web = 51 家，BK8 已于 2026-11-28 下线）
 * 卡片与详情页展示的浏览数，初始默认 300–1200，按平台种子生成、每家固定不同；
 * 后台可按平台调整（原因必填、记审计，复用 display_overrides）；
 * 真实点击（Affiliate click / 点击榜单 platform_clicks）一律不动。
 * H1b 组（同日）：用户原话“卡片与详情页展示的浏览/热度数，初始默认值为
 * 300–1200”——热度展示值同样改为种子默认值（盐值与浏览数不同，
 * lib/display-views.ts seededDisplayHotness）；热度种子只作展示，
 * 不进入任何真实点击统计，排行榜与分类排序仍只读 platform_clicks。
 *
 * 覆盖：
 *  H1-1 种子值：51 家浏览种子值全部在 300–1200 区间且互不相同；
 *  H1-2 种子值多次调用稳定不变（刷新/重启不漂移）；空 slug 与大小写/空白归一化；
 *  H1-3 applyPlatformDisplayOverrides：无手动锁定时 views 与 hotness 均为
 *       各自种子值；真实点击事件不再影响展示热度；
 *  H1-4 后台调整：POST 无原因 400、有原因 200 且记审计；列表 auto_value 为种子值；
 *  H1-5 改回自动：无原因 400、有原因 200，auto_value 回到种子值，行删除、记审计；
 *       热度 auto_value 同为热度种子值（不再是本周真实点击数）；
 *  H1-6 排行榜：getLeaderboard 点击数 = platform_clicks 去重实数，不受种子值影响；
 *  H1-7 热度种子值：51 家全部在 300–1200 区间、互不相同、与各家浏览种子值
 *       均不同；多次调用稳定；空 slug 与大小写/空白归一化；
 *  H1-8 热度手动覆盖优先、改回自动恢复热度种子值（后台 API 全程 + 记审计）。
 */
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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
      set: (name: string, value: string, opts?: { maxAge?: number }) => {
        if (opts?.maxAge === 0) m.cookieJar.delete(name);
        else m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, cookieJar, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

const req = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, { headers: { "User-Agent": "test-agent/1.0" }, ...init });
const json = (body: unknown, method = "POST", headers: Record<string, string> = {}) =>
  req("", {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent/1.0", ...headers },
    body: JSON.stringify(body),
  });
type CallBody = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
};
const call = async (res: Promise<Response>): Promise<{ status: number; body: CallBody }> => {
  const r = await res;
  const body = (await r.json()) as CallBody;
  return { status: r.status, body };
};
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const q = (sql: string) => db.prepare(sql).get() as Record<string, unknown> | undefined;

/**
 * 51 家在营平台 slug（实查来源，GMGN、BK8 已软删除不在内）：
 * 43 家 Web3：database/seed.sql；
 * 6 家 Fun Web：database/seed-fun-web.sql（missav/pornhub/xvideos/xnxx/xhamster/eslive）；
 * 2 家 VPN：database/migration-018-funweb-vpn.sql（nordvpn/surfshark）。
 */
const ALL_51_SLUGS = [
  "1inch", "aster", "bc-game", "betfury", "betpanda", "binance", "bingx", "bitget",
  "bybit", "cloudbet", "coinbase", "coinex", "cwallet", "dexsport", "duelbits",
  "dydx", "fortunejack", "gamdom", "gate-io", "gmx", "htx", "hyperliquid", "imtoken",
  "jupiter", "kraken", "kucoin", "lighter", "metamask", "mexc", "okx", "pancakeswap",
  "paradex", "phemex", "rainbet", "rollbit", "roobet", "shuffle", "sportsbet", "stake",
  "thrill", "tokenpocket", "uniswap", "upbit",
  "missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive", "nordvpn", "surfshark",
];

const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

describe("H1 平台展示浏览数种子默认值（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-005-display-overrides.sql"));
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)").run();
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('fun-web', 'Fun Web', '', 1, 1)").run();
    for (const [id, slug, name, cat] of [
      ["h1-binance", "binance", "Binance", "cex"],
      ["h1-missav", "missav", "MissAV", "fun-web"],
      ["h1-eslive", "eslive", "ESLive", "fun-web"],
    ] as const) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active) VALUES (?, ?, ?, ?, ?, '', '', 'https://example.com', '', '', '#7C5CFF', '', 'jb8', '', 0, 1, 1)",
      ).run(id, slug, name, slug, cat);
    }
    // 真实点击事件：binance 3 次去重（v1 今天出现两次只计一次；v1 昨天另计一次；v2 今天一次），missav 1 次，eslive 0 次。
    const click = db.prepare(
      "INSERT INTO platform_clicks (id, platform_slug, click_type, viewer_hash, day) VALUES (?, ?, 'card', ?, ?)",
    );
    click.run("h1c-1", "binance", "v1", today);
    click.run("h1c-2", "binance", "v1", today);
    click.run("h1c-3", "binance", "v1", yesterday);
    click.run("h1c-4", "binance", "v2", today);
    click.run("h1c-5", "missav", "v9", today);
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  afterAll(() => {
    db.exec("DELETE FROM display_overrides WHERE entity_id IN ('binance', 'missav', 'eslive')");
    db.exec("DELETE FROM platform_clicks WHERE id LIKE 'h1c-%'");
    db.exec("DELETE FROM platforms WHERE id LIKE 'h1-%'");
    db.exec("DELETE FROM audit_logs WHERE entity_id LIKE 'platform:binance:%' OR entity_id LIKE 'platform:missav:%'");
  });

  it("H1-1：51 家种子值全部在 300–1200 区间且互不相同", async () => {
    const { seededDisplayViews, DISPLAY_VIEWS_MIN, DISPLAY_VIEWS_MAX } = await import("@/lib/display-views");
    expect(DISPLAY_VIEWS_MIN).toBe(300);
    expect(DISPLAY_VIEWS_MAX).toBe(1200);
    expect(ALL_51_SLUGS).toHaveLength(51);
    const values = ALL_51_SLUGS.map((s) => seededDisplayViews(s));
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(300);
      expect(v).toBeLessThanOrEqual(1200);
    }
    expect(new Set(values).size).toBe(51);
    // 抽查样例（算法 v3 固定值，改算法须同步改断言并经用户决策）。
    expect(seededDisplayViews("binance")).toBe(838);
    expect(seededDisplayViews("missav")).toBe(1060);
    expect(seededDisplayViews("eslive")).toBe(721);
    expect(seededDisplayViews("okx")).toBe(310);
    expect(seededDisplayViews("htx")).toBe(1197);
  });

  it("H1-2：种子值多次调用稳定不变；空 slug 与大小写/空白归一化", async () => {
    const { seededDisplayViews } = await import("@/lib/display-views");
    for (const slug of ["binance", "missav", "1inch", "nordvpn"]) {
      const first = seededDisplayViews(slug);
      for (let i = 0; i < 5; i++) expect(seededDisplayViews(slug)).toBe(first);
    }
    expect(seededDisplayViews("")).toBe(300);
    expect(seededDisplayViews("   ")).toBe(300);
    expect(seededDisplayViews("Binance")).toBe(seededDisplayViews("binance"));
    expect(seededDisplayViews("  binance  ")).toBe(seededDisplayViews("binance"));
  });

  it("H1-3：无手动锁定时 views 与 hotness 均为各自种子值（真实点击不再影响展示热度）", async () => {
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const { seededDisplayViews, seededDisplayHotness } = await import("@/lib/display-views");
    const platforms = [{ slug: "binance" }, { slug: "missav" }, { slug: "eslive" }];
    await applyPlatformDisplayOverrides(d1, platforms);
    expect(platforms[0]).toMatchObject({ views: seededDisplayViews("binance"), hotness: seededDisplayHotness("binance"), manualCounts: [] });
    expect(platforms[1]).toMatchObject({ views: seededDisplayViews("missav"), hotness: seededDisplayHotness("missav"), manualCounts: [] });
    expect(platforms[2]).toMatchObject({ views: seededDisplayViews("eslive"), hotness: seededDisplayHotness("eslive"), manualCounts: [] });
    // 真实点击事件（binance 本周去重 3 次、missav 1 次）不进入展示热度：展示值是种子值，与点击数不同。
    expect(seededDisplayHotness("binance")).not.toBe(3);
    expect(seededDisplayHotness("missav")).not.toBe(1);
  });

  it("H1-3b：手动覆盖值优先于种子默认值与真实点击", async () => {
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    db.prepare(
      "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('h1ov-1', 'platform', 'binance', 'views', 1500, 'H1 测试', 't', 't@test.local')",
    ).run();
    db.prepare(
      "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('h1ov-2', 'platform', 'binance', 'hotness', 99, 'H1 测试', 't', 't@test.local')",
    ).run();
    const platforms = [{ slug: "binance" }, { slug: "missav" }];
    await applyPlatformDisplayOverrides(d1, platforms);
    expect(platforms[0]).toMatchObject({ views: 1500, hotness: 99, manualCounts: ["views", "hotness"] });
    expect(platforms[1]).toMatchObject({ views: 1060, hotness: 1096, manualCounts: [] });
    db.exec("DELETE FROM display_overrides WHERE id LIKE 'h1ov-%'");
  });

  it("H1-4：后台调整 views 须填原因、记审计；列表 auto_value 为种子值", async () => {
    const { seededDisplayViews } = await import("@/lib/display-views");
    const route = await import("@/app/api/admin/display-overrides/route");
    const noReason = await call(
      route.POST(json({ entity_type: "platform", entity_id: "binance", field: "views", value: 1500 })),
    );
    expect(noReason.status).toBe(400);
    const set = await call(
      route.POST(json({ entity_type: "platform", entity_id: "binance", field: "views", value: 1500, reason: "H1 测试调整" })),
    );
    expect(set.status).toBe(200);
    expect(set.body.data?.manual_value).toBe(1500);
    expect(set.body.data?.auto_value).toBe(seededDisplayViews("binance"));
    const auditRow = q(
      "SELECT action FROM audit_logs WHERE action = 'display_override.set' AND entity_id = 'platform:binance:views'",
    );
    expect(auditRow?.action).toBe("display_override.set");
    const list = await call(route.GET(req("/api/admin/display-overrides?entity_type=platform")));
    expect(list.status).toBe(200);
    const items = list.body.data?.items as Array<Record<string, unknown>> | undefined;
    const row = items?.find((r) => r.entity_id === "binance" && r.field === "views");
    expect(row?.manual_value).toBe(1500);
    expect(row?.auto_value).toBe(seededDisplayViews("binance"));
  });

  it("H1-5：改回自动须填原因、记审计，auto_value 回到种子值；热度 auto_value 同为热度种子值", async () => {
    const { seededDisplayViews } = await import("@/lib/display-views");
    const revert = await import("@/app/api/admin/display-overrides/revert/route");
    const noReason = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "binance", field: "views" })),
    );
    expect(noReason.status).toBe(400);
    const done = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "binance", field: "views", reason: "H1 测试恢复" })),
    );
    expect(done.status).toBe(200);
    expect(done.body.data?.auto_value).toBe(seededDisplayViews("binance"));
    expect(q("SELECT id FROM display_overrides WHERE entity_type = 'platform' AND entity_id = 'binance' AND field = 'views'")).toBeUndefined();
    const auditRow = q(
      "SELECT action FROM audit_logs WHERE action = 'display_override.revert' AND entity_id = 'platform:binance:views'",
    );
    expect(auditRow?.action).toBe("display_override.revert");
    // 热度：手动值可设，但 auto_value 是热度种子值，不再是本周真实去重点击数 3。
    const { seededDisplayHotness } = await import("@/lib/display-views");
    const route = await import("@/app/api/admin/display-overrides/route");
    const hot = await call(
      route.POST(json({ entity_type: "platform", entity_id: "binance", field: "hotness", value: 50, reason: "H1 测试热度" })),
    );
    expect(hot.status).toBe(200);
    expect(hot.body.data?.auto_value).toBe(seededDisplayHotness("binance"));
    const hotBack = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "binance", field: "hotness", reason: "H1 测试热度恢复" })),
    );
    expect(hotBack.status).toBe(200);
    expect(hotBack.body.data?.auto_value).toBe(seededDisplayHotness("binance"));
  });

  it("H1-6：点击榜单只读 platform_clicks 去重实数，不受种子默认值影响", async () => {
    const { getLeaderboard } = await import("@/lib/leaderboard");
    const { seededDisplayViews } = await import("@/lib/display-views");
    const { items } = await getLeaderboard(d1, { range: "week", limit: 10 });
    const binance = items.find((i) => i.slug === "binance");
    const missav = items.find((i) => i.slug === "missav");
    expect(binance?.clicks).toBe(3);
    expect(missav?.clicks).toBe(1);
    expect(items.find((i) => i.slug === "eslive")).toBeUndefined();
    expect(binance?.clicks).not.toBe(seededDisplayViews("binance"));
    expect(missav?.clicks).not.toBe(seededDisplayViews("missav"));
  });

  it("H1-7：51 家热度种子值全部在 300–1200 区间、互不相同、与各家浏览种子值均不同", async () => {
    const { seededDisplayHotness, seededDisplayViews } = await import("@/lib/display-views");
    expect(ALL_51_SLUGS).toHaveLength(51);
    const values = ALL_51_SLUGS.map((s) => seededDisplayHotness(s));
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(300);
      expect(v).toBeLessThanOrEqual(1200);
    }
    expect(new Set(values).size).toBe(51);
    // 同一家热度种子值 ≠ 浏览种子值（盐值不同）。
    for (const s of ALL_51_SLUGS) {
      expect(seededDisplayHotness(s)).not.toBe(seededDisplayViews(s));
    }
    // 抽查样例（热度算法 v13 固定值，改算法须同步改断言并经用户决策）。
    expect(seededDisplayHotness("binance")).toBe(1142);
    expect(seededDisplayHotness("missav")).toBe(1096);
    expect(seededDisplayHotness("eslive")).toBe(350);
    expect(seededDisplayHotness("okx")).toBe(742);
    expect(seededDisplayHotness("htx")).toBe(956);
  });

  it("H1-7b：热度种子值多次调用稳定不变；空 slug 与大小写/空白归一化", async () => {
    const { seededDisplayHotness } = await import("@/lib/display-views");
    for (const slug of ["binance", "missav", "1inch", "nordvpn"]) {
      const first = seededDisplayHotness(slug);
      for (let i = 0; i < 5; i++) expect(seededDisplayHotness(slug)).toBe(first);
    }
    expect(seededDisplayHotness("")).toBe(300);
    expect(seededDisplayHotness("   ")).toBe(300);
    expect(seededDisplayHotness("Binance")).toBe(seededDisplayHotness("binance"));
    expect(seededDisplayHotness("  binance  ")).toBe(seededDisplayHotness("binance"));
  });

  it("H1-8：热度手动覆盖优先、改回自动恢复热度种子值（后台 API 全程 + 记审计）", async () => {
    const { seededDisplayHotness } = await import("@/lib/display-views");
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const route = await import("@/app/api/admin/display-overrides/route");
    const revert = await import("@/app/api/admin/display-overrides/revert/route");
    const seed = seededDisplayHotness("missav");
    // 设手动值：无原因 400，有原因 200，auto_value 为热度种子值。
    const noReason = await call(
      route.POST(json({ entity_type: "platform", entity_id: "missav", field: "hotness", value: 777 })),
    );
    expect(noReason.status).toBe(400);
    const set = await call(
      route.POST(json({ entity_type: "platform", entity_id: "missav", field: "hotness", value: 777, reason: "H1b 测试热度手动值" })),
    );
    expect(set.status).toBe(200);
    expect(set.body.data?.manual_value).toBe(777);
    expect(set.body.data?.auto_value).toBe(seed);
    // 前台读数：手动值优先；列表 auto_value 仍为种子值。
    const rows = [{ slug: "missav" }];
    await applyPlatformDisplayOverrides(d1, rows);
    expect(rows[0]).toMatchObject({ hotness: 777, manualCounts: ["hotness"] });
    const list = await call(route.GET(req("/api/admin/display-overrides?entity_type=platform&field=hotness")));
    expect(list.status).toBe(200);
    const items = list.body.data?.items as Array<Record<string, unknown>> | undefined;
    const row = items?.find((r) => r.entity_id === "missav" && r.field === "hotness");
    expect(row?.manual_value).toBe(777);
    expect(row?.auto_value).toBe(seed);
    expect(q("SELECT action FROM audit_logs WHERE action = 'display_override.set' AND entity_id = 'platform:missav:hotness'")?.action).toBe("display_override.set");
    // 改回自动：行删除、记审计，前台读数恢复热度种子值。
    const done = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "missav", field: "hotness", reason: "H1b 测试热度恢复" })),
    );
    expect(done.status).toBe(200);
    expect(done.body.data?.auto_value).toBe(seed);
    expect(q("SELECT id FROM display_overrides WHERE entity_type = 'platform' AND entity_id = 'missav' AND field = 'hotness'")).toBeUndefined();
    expect(q("SELECT action FROM audit_logs WHERE action = 'display_override.revert' AND entity_id = 'platform:missav:hotness'")?.action).toBe("display_override.revert");
    const back = [{ slug: "missav" }];
    await applyPlatformDisplayOverrides(d1, back);
    expect(back[0]).toMatchObject({ hotness: seed, manualCounts: [] });
  });
});
