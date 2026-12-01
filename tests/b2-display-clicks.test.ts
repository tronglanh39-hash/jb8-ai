/**
 * B2 组实测（vitest + node:sqlite 内存 D1 替身）：平台展示点击数种子默认值。
 * 用户决定 2026-11-28 06:21（原话）：点击数、浏览量之类的展示数字全部 300–1200。
 * 卡片上展示的点击数（displayClicks）改为种子默认值（lib/display-views.ts
 * seededDisplayClicks，盐值 v2），并允许后台按平台手动调整（原因必填、记审计，
 * 复用 display_overrides；帖子实体不开放 clicks）；真实点击（`clicks` 字段、
 * platform_clicks）与点击榜单、Affiliate 统计一律不动，sort=clicks 仍用真实值。
 *
 * 覆盖：
 *  B2-1 种子值：51 家展示点击种子值全部在 300–1200 区间、互不相同，
 *       与各家浏览/热度种子值均不同；多次调用稳定；空 slug 与大小写/空白归一化；
 *  B2-2 applyPlatformDisplayOverrides：无手动锁定时 displayClicks 为点击种子值，
 *       手动覆盖优先、改回自动恢复种子值；`clicks` 字段绝不改写（真实点击保留）；
 *  B2-3 后台调整：POST 平台 clicks 无原因 400、有原因 200 且记审计，列表
 *       auto_value 为点击种子值；改回自动恢复种子值；帖子 clicks 一律 400 拒绝；
 *  B2-4 migration-041：旧 CHECK 拒绝 clicks 行；应用迁移后 clicks 行可写入，
 *       既有 views 行数据不丢失；重跑迁移幂等；
 *  B2-5 /api/apps/platforms 返回 displayClicks（手动或种子），clicks 仍为真实值，
 *       sort=clicks 按真实点击排序（展示点击数高者不因展示值排前面）；
 *       分类页/总览页/文章页卡片接线为 displayClicks（源码级核验），
 *       详情页无点击数行、不动。
 */
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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

/** 与 tests/h1-display-views.test.ts 同款 51 家在营平台 slug（GMGN、BK8 已软删除不在内）。 */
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

describe("B2 平台展示点击数种子默认值（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-005-display-overrides.sql"));
    db.exec(read("database/migration-041-display-overrides-clicks-20261128.sql"));
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)").run();
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('fun-web', 'Fun Web', '', 1, 1)").run();
    // 注意：platforms 有 UNIQUE(category, sort_order) 部分索引，同分类内 sort_order 须不同，
    // 否则 INSERT OR IGNORE 会静默跳过（H1 的 eslive 行即因此未插入；此处 missav 取 1、eslive 取 2）。
    for (const [id, slug, name, cat, sortOrder] of [
      ["b2-binance", "binance", "Binance", "cex", 1],
      ["b2-missav", "missav", "MissAV", "fun-web", 1],
      ["b2-eslive", "eslive", "ESLive", "fun-web", 2],
    ] as const) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active) VALUES (?, ?, ?, ?, ?, '', '', 'https://example.com', '', '', '#7C5CFF', '', 'jb8', '', 0, ?, 1)",
      ).run(id, slug, name, slug, cat, sortOrder);
    }
    // 真实点击事件：binance 本周去重 3 次，missav 1 次，eslive 0 次（与 H1 同款口径）。
    const click = db.prepare(
      "INSERT INTO platform_clicks (id, platform_slug, click_type, viewer_hash, day) VALUES (?, ?, 'card', ?, ?)",
    );
    click.run("b2c-1", "binance", "v1", today);
    click.run("b2c-2", "binance", "v1", today);
    click.run("b2c-3", "binance", "v1", yesterday);
    click.run("b2c-4", "binance", "v2", today);
    click.run("b2c-5", "missav", "v9", today);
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
    db.exec("DELETE FROM platform_clicks WHERE id LIKE 'b2c-%'");
    db.exec("DELETE FROM platforms WHERE id LIKE 'b2-%'");
    db.exec("DELETE FROM audit_logs WHERE entity_id LIKE 'platform:binance:%' OR entity_id LIKE 'platform:missav:%'");
  });

  it("B2-1：51 家展示点击种子值全部在 300–1200 区间、互不相同、与各家浏览/热度种子值均不同", async () => {
    const { seededDisplayClicks, seededDisplayViews, seededDisplayHotness, DISPLAY_VIEWS_MIN, DISPLAY_VIEWS_MAX } = await import("@/lib/display-views");
    expect(DISPLAY_VIEWS_MIN).toBe(300);
    expect(DISPLAY_VIEWS_MAX).toBe(1200);
    expect(ALL_51_SLUGS).toHaveLength(51);
    const values = ALL_51_SLUGS.map((s) => seededDisplayClicks(s));
    for (const v of values) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(300);
      expect(v).toBeLessThanOrEqual(1200);
    }
    expect(new Set(values).size).toBe(51);
    // 同一家展示点击种子值 ≠ 浏览种子值、≠ 热度种子值（三值盐值各不相同）。
    for (const s of ALL_51_SLUGS) {
      expect(seededDisplayClicks(s)).not.toBe(seededDisplayViews(s));
      expect(seededDisplayClicks(s)).not.toBe(seededDisplayHotness(s));
    }
    // 抽查样例（点击算法 v2 固定值，改算法须同步改断言并经用户决策；v1 实测仅 49 个不同值）。
    expect(seededDisplayClicks("binance")).toBe(991);
    expect(seededDisplayClicks("missav")).toBe(420);
    expect(seededDisplayClicks("eslive")).toBe(748);
    expect(seededDisplayClicks("okx")).toBe(651);
    expect(seededDisplayClicks("htx")).toBe(1184);
  });

  it("B2-1b：展示点击种子值多次调用稳定不变；空 slug 与大小写/空白归一化", async () => {
    const { seededDisplayClicks } = await import("@/lib/display-views");
    for (const slug of ["binance", "missav", "1inch", "nordvpn"]) {
      const first = seededDisplayClicks(slug);
      for (let i = 0; i < 5; i++) expect(seededDisplayClicks(slug)).toBe(first);
    }
    expect(seededDisplayClicks("")).toBe(300);
    expect(seededDisplayClicks("   ")).toBe(300);
    expect(seededDisplayClicks("Binance")).toBe(seededDisplayClicks("binance"));
    expect(seededDisplayClicks("  binance  ")).toBe(seededDisplayClicks("binance"));
  });

  it("B2-2：无手动锁定时 displayClicks 为点击种子值，`clicks` 字段绝不改写", async () => {
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const { seededDisplayClicks } = await import("@/lib/display-views");
    // 行上带真实点击数（binance 本周去重 3 次、missav 1 次、eslive 0 次）：展示点击数取种子值，真实值原样保留。
    const platforms = [
      { slug: "binance", clicks: 3 },
      { slug: "missav", clicks: 1 },
      { slug: "eslive", clicks: 0 },
    ];
    await applyPlatformDisplayOverrides(d1, platforms);
    expect(platforms[0]).toMatchObject({ clicks: 3, displayClicks: seededDisplayClicks("binance"), manualCounts: [] });
    expect(platforms[1]).toMatchObject({ clicks: 1, displayClicks: seededDisplayClicks("missav"), manualCounts: [] });
    expect(platforms[2]).toMatchObject({ clicks: 0, displayClicks: seededDisplayClicks("eslive"), manualCounts: [] });
  });

  it("B2-2b：展示点击手动覆盖优先、改回自动恢复种子值，真实 clicks 始终不动", async () => {
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const { seededDisplayClicks } = await import("@/lib/display-views");
    db.prepare(
      "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('b2ov-1', 'platform', 'binance', 'clicks', 777, 'B2 测试', 't', 't@test.local')",
    ).run();
    const platforms = [{ slug: "binance", clicks: 3 }, { slug: "missav", clicks: 1 }];
    await applyPlatformDisplayOverrides(d1, platforms);
    expect(platforms[0]).toMatchObject({ clicks: 3, displayClicks: 777, manualCounts: ["clicks"] });
    expect(platforms[1]).toMatchObject({ clicks: 1, displayClicks: seededDisplayClicks("missav"), manualCounts: [] });
    db.exec("DELETE FROM display_overrides WHERE id LIKE 'b2ov-%'");
    const back = [{ slug: "binance", clicks: 3 }];
    await applyPlatformDisplayOverrides(d1, back);
    expect(back[0]).toMatchObject({ clicks: 3, displayClicks: seededDisplayClicks("binance"), manualCounts: [] });
  });

  it("B2-3：后台调整平台 clicks 须填原因、记审计；列表 auto_value 为点击种子值", async () => {
    const { seededDisplayClicks } = await import("@/lib/display-views");
    const route = await import("@/app/api/admin/display-overrides/route");
    const noReason = await call(
      route.POST(json({ entity_type: "platform", entity_id: "binance", field: "clicks", value: 888 })),
    );
    expect(noReason.status).toBe(400);
    const set = await call(
      route.POST(json({ entity_type: "platform", entity_id: "binance", field: "clicks", value: 888, reason: "B2 测试点击手动值" })),
    );
    expect(set.status).toBe(200);
    expect(set.body.data?.manual_value).toBe(888);
    expect(set.body.data?.auto_value).toBe(seededDisplayClicks("binance"));
    expect(q(
      "SELECT action FROM audit_logs WHERE action = 'display_override.set' AND entity_id = 'platform:binance:clicks'",
    )?.action).toBe("display_override.set");
    const list = await call(route.GET(req("/api/admin/display-overrides?entity_type=platform&field=clicks")));
    expect(list.status).toBe(200);
    const items = list.body.data?.items as Array<Record<string, unknown>> | undefined;
    const row = items?.find((r) => r.entity_id === "binance" && r.field === "clicks");
    expect(row?.manual_value).toBe(888);
    expect(row?.auto_value).toBe(seededDisplayClicks("binance"));
    // 前台读数：手动值优先，真实 clicks 不动。
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const rows = [{ slug: "binance", clicks: 3 }];
    await applyPlatformDisplayOverrides(d1, rows);
    expect(rows[0]).toMatchObject({ clicks: 3, displayClicks: 888, manualCounts: ["clicks"] });
  });

  it("B2-3b：改回自动须填原因、记审计，auto_value 回到点击种子值", async () => {
    const { seededDisplayClicks } = await import("@/lib/display-views");
    const revert = await import("@/app/api/admin/display-overrides/revert/route");
    const noReason = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "binance", field: "clicks" })),
    );
    expect(noReason.status).toBe(400);
    const done = await call(
      revert.POST(json({ entity_type: "platform", entity_id: "binance", field: "clicks", reason: "B2 测试点击恢复" })),
    );
    expect(done.status).toBe(200);
    expect(done.body.data?.auto_value).toBe(seededDisplayClicks("binance"));
    expect(q("SELECT id FROM display_overrides WHERE entity_type = 'platform' AND entity_id = 'binance' AND field = 'clicks'")).toBeUndefined();
    expect(q(
      "SELECT action FROM audit_logs WHERE action = 'display_override.revert' AND entity_id = 'platform:binance:clicks'",
    )?.action).toBe("display_override.revert");
    const { applyPlatformDisplayOverrides } = await import("@/app/api/_lib/display-overrides");
    const back = [{ slug: "binance", clicks: 3 }];
    await applyPlatformDisplayOverrides(d1, back);
    expect(back[0]).toMatchObject({ clicks: 3, displayClicks: seededDisplayClicks("binance"), manualCounts: [] });
  });

  it("B2-3c：帖子实体不开放 clicks 字段，一律 400 拒绝", async () => {
    const route = await import("@/app/api/admin/display-overrides/route");
    const rejected = await call(
      route.POST(json({ entity_type: "community_post", entity_id: "post-1", field: "clicks", value: 888, reason: "B2 测试帖子点击应拒绝" })),
    );
    expect(rejected.status).toBe(400);
    const revert = await import("@/app/api/admin/display-overrides/revert/route");
    const revertRejected = await call(
      revert.POST(json({ entity_type: "community_post", entity_id: "post-1", field: "clicks", reason: "B2 测试帖子点击恢复应拒绝" })),
    );
    expect(revertRejected.status).toBe(400);
  });

  it("B2-4：migration-041——旧 CHECK 拒绝 clicks 行，应用后可写入、既有数据不丢、重跑幂等", async () => {
    const fresh = new DatabaseSync(":memory:");
    try {
      fresh.exec(read("database/d1-schema.sql"));
      fresh.exec(read("database/migration-003-v38.sql"));
      fresh.exec(read("database/migration-005-display-overrides.sql"));
      fresh.prepare(
        "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('b2m-views', 'platform', 'binance', 'views', 1500, 'B2 迁移测试', 't', 't@test.local')",
      ).run();
      // 迁移前：CHECK 约束拒绝 clicks 行。
      expect(() =>
        fresh.prepare(
          "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('b2m-clicks', 'platform', 'binance', 'clicks', 888, 'B2 迁移测试', 't', 't@test.local')",
        ).run(),
      ).toThrow();
      // 应用 migration-041：clicks 行可写入，既有 views 行保留。
      fresh.exec(read("database/migration-041-display-overrides-clicks-20261128.sql"));
      fresh.prepare(
        "INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email) VALUES ('b2m-clicks', 'platform', 'binance', 'clicks', 888, 'B2 迁移测试', 't', 't@test.local')",
      ).run();
      const viewsRow = fresh.prepare("SELECT manual_value AS v FROM display_overrides WHERE id = 'b2m-views'").get() as { v: number };
      expect(viewsRow.v).toBe(1500);
      const clicksRow = fresh.prepare("SELECT manual_value AS v FROM display_overrides WHERE id = 'b2m-clicks'").get() as { v: number };
      expect(clicksRow.v).toBe(888);
      // 重跑迁移幂等：两行都在，值不变。
      fresh.exec(read("database/migration-041-display-overrides-clicks-20261128.sql"));
      const count = fresh.prepare("SELECT COUNT(*) AS n FROM display_overrides").get() as { n: number };
      expect(count.n).toBe(2);
      expect((fresh.prepare("SELECT manual_value AS v FROM display_overrides WHERE id = 'b2m-clicks'").get() as { v: number }).v).toBe(888);
    } finally {
      fresh.close();
    }
  });

  it("B2-5：/api/apps/platforms 返回 displayClicks，sort=clicks 仍按真实点击排序", async () => {
    const { seededDisplayClicks } = await import("@/lib/display-views");
    const route = await import("@/app/api/apps/platforms/route");
    // fun-web：missav 真实点击 1 次、展示点击种子 420；eslive 真实 0 次、展示点击种子 748。
    // sort=clicks 须把 missav 排前面（真实点击说了算），而不是展示点击更高的 eslive。
    const res = await route.GET(new Request("http://localhost/api/apps/platforms?category=fun-web&sort=clicks&locale=zh-CN"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; items: Array<Record<string, unknown>> };
    expect(body.ok).toBe(true);
    const missav = body.items.find((i) => i.slug === "missav");
    const eslive = body.items.find((i) => i.slug === "eslive");
    expect(missav).toMatchObject({ clicks: 1, displayClicks: seededDisplayClicks("missav") });
    expect(eslive).toMatchObject({ clicks: 0, displayClicks: seededDisplayClicks("eslive") });
    expect(seededDisplayClicks("eslive")).toBeGreaterThan(seededDisplayClicks("missav"));
    expect(body.items.map((i) => i.slug).indexOf("missav")).toBeLessThan(body.items.map((i) => i.slug).indexOf("eslive"));
  });

  it("B2-6：前台接线——分类页/总览页/文章页卡片传 displayClicks，详情页无点击数行不动", async () => {
    expect(read("app/[locale]/apps/[category]/page.tsx")).toContain("clicks={p.displayClicks}");
    expect(read("app/[locale]/apps/[category]/page.tsx")).not.toContain("clicks={p.clicks}");
    expect(read("app/[locale]/apps/page.tsx")).toContain("clicks={p.displayClicks}");
    expect(read("app/[locale]/articles/[slug]/page.tsx")).toContain("clicks={platformDisplayClicks}");
    // 分类页 sort=clicks 比较器仍用真实 clicks 字段，未改成 displayClicks。
    // P1 A-2：排序逻辑抽到 lib/platform-sort.ts（sortPlatformItems），
    // 比较器仍为真实 clicks 降序（见该文件），分类页只保留调用。
    expect(read("app/[locale]/apps/[category]/page.tsx")).toContain("sortPlatformItems");
    expect(read("lib/platform-sort.ts")).toContain("b.clicks - a.clicks");
    expect(read("app/api/apps/platforms/route.ts")).toContain("b.clicks - a.clicks");
    // 详情页核查：无点击数行，不传 displayClicks、不渲染点击数。
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(detail).not.toContain("displayClicks");
    expect(detail).not.toContain("clicks={");
  });
});
