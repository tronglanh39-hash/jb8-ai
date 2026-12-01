/**
 * 点击统计 + 榜单 + 榜单后台 API 实测（B 组，V3.8 §4.3）。
 * 覆盖：track/click 校验与落库（viewer_hash=sha256(ip+ua)，day=UTC 日期）；
 * 榜单去重聚合（同一浏览者同一天同一平台计 1 次）、范围过滤、无数据为空；
 * 后台 config / overrides / reset 的读写、鉴权与审计日志。
 * 用内存 D1 替身直测路由处理器（管理员会话走 setup + login 真实流程）。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import { createHash } from "node:crypto";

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

const { db, cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const post = (body: unknown, headers?: Record<string, string>) =>
  req("", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
    body: JSON.stringify(body),
  });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const today = new Date().toISOString().slice(0, 10);
const oldDay = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

describe("点击统计与榜单", () => {
  beforeAll(async () => {
    db.exec(`CREATE TABLE IF NOT EXISTS platform_clicks (
      id TEXT PRIMARY KEY, platform_slug TEXT NOT NULL,
      click_type TEXT NOT NULL DEFAULT 'card' CHECK (click_type IN ('card','outbound')),
      viewer_hash TEXT NOT NULL DEFAULT '', day TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(`CREATE TABLE IF NOT EXISTS leaderboard_config (
      id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
      limit_count INTEGER NOT NULL DEFAULT 10,
      default_range TEXT NOT NULL DEFAULT 'week' CHECK (default_range IN ('today','week','month')),
      sort_rule TEXT NOT NULL DEFAULT 'clicks' CHECK (sort_rule IN ('clicks','growth')),
      position TEXT NOT NULL DEFAULT 'right' CHECK (position IN ('right','bottom','hidden')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(`CREATE TABLE IF NOT EXISTS leaderboard_overrides (
      platform_slug TEXT PRIMARY KEY,
      action TEXT NOT NULL CHECK (action IN ('pin','hide','exclude')),
      sort_order INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(
      "INSERT OR IGNORE INTO leaderboard_config (id, enabled, limit_count, default_range, sort_rule, position) " +
        "VALUES ('default', 1, 10, 'week', 'clicks', 'right')",
    );
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES " +
        "('seed_binance', 'binance', 'Binance', 'cex', 'https://www.binance.com', 10)," +
        "('seed_lbb', 'lbb', 'LB B', 'cex', 'https://example.com/b', 20)," +
        "('seed_lbo', 'lbo', 'LB O', 'cex', 'https://example.com/o', 30)",
    );
    // 管理员会话：走 setup + login 真实流程。
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.POST(post({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(post({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("榜单无数据时 items 为 []（不编造）", async () => {
    const route = await import("@/app/api/leaderboard/route");
    const r = await call(route.GET(req("/api/leaderboard?range=today")));
    expect(r.status).toBe(200);
    expect(r.body.items).toEqual([]);
    expect(typeof r.body.updatedAt).toBe("string");
  });

  it("track/click：校验 400/404；合法点击落库，viewer_hash=sha256(ip+ua)", async () => {
    const route = await import("@/app/api/track/click/route");
    const badType = await call(route.POST(post({ slug: "binance", type: "nope" })));
    expect(badType.status).toBe(400);
    const unknown = await call(route.POST(post({ slug: "no-such", type: "card" })));
    expect(unknown.status).toBe(404);
    const okRes = await call(
      route.POST(
        post(
          { slug: "binance", type: "card" },
          { "x-forwarded-for": "1.2.3.4", "user-agent": "test-agent" },
        ),
      ),
    );
    expect(okRes.status).toBe(200);
    const expected = createHash("sha256").update("1.2.3.4test-agent").digest("hex");
    const row = db
      .prepare("SELECT viewer_hash, day, click_type FROM platform_clicks WHERE platform_slug = 'binance'")
      .get() as { viewer_hash: string; day: string; click_type: string };
    expect(row.viewer_hash).toBe(expected);
    expect(row.day).toBe(today);
    expect(row.click_type).toBe("card");
  });

  it("榜单去重聚合：同一浏览者同一天计 1 次；超范围的旧点击不计入", async () => {
    // lbb：3 个不同浏览者今天 + 1 个 40 天前；lbo：1 个浏览者今天。
    db.exec(
      `INSERT INTO platform_clicks (id, platform_slug, click_type, viewer_hash, day) VALUES
       ('c1', 'lbb', 'card', 'v1', '${today}'), ('c2', 'lbb', 'card', 'v1', '${today}'),
       ('c3', 'lbb', 'card', 'v2', '${today}'), ('c4', 'lbb', 'card', 'v3', '${today}'),
       ('c5', 'lbb', 'card', 'v1', '${oldDay}'),
       ('c6', 'lbo', 'card', 'v9', '${today}')`,
    );
    const route = await import("@/app/api/leaderboard/route");
    const r = await call(route.GET(req("/api/leaderboard?range=today")));
    const items = r.body.items as Array<{ slug: string; clicks: number }>;
    expect(items.find((i) => i.slug === "lbb")?.clicks).toBe(3);
    expect(items.find((i) => i.slug === "lbo")?.clicks).toBe(1);
    expect(items[0].slug).toBe("lbb");
    // month（30 天）不含 40 天前的点击。
    const m = await call(route.GET(req("/api/leaderboard?range=month")));
    const mItems = m.body.items as Array<{ slug: string; clicks: number }>;
    expect(mItems.find((i) => i.slug === "lbb")?.clicks).toBe(3);
    // 非法 range 回退到配置默认项 week。
    const bad = await call(route.GET(req("/api/leaderboard?range=nope")));
    expect(bad.body.range).toBe("week");
  });

  it("后台 config：未登录 401；登录后可读可改；非法值 400", async () => {
    const config = await import("@/app/api/admin/leaderboard/config/route");
    cookieJar.clear();
    const unauth = await call(config.GET());
    expect(unauth.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(post({ email: "admin@test.local", password: "Test1234" })));
    const get = await call(config.GET());
    expect(get.status).toBe(200);
    expect((get.body.data as { default_range: string }).default_range).toBe("week");
    const bad = await call(config.POST(post({ default_range: "year" })));
    expect(bad.status).toBe(400);
    const updated = await call(config.POST(post({ limit_count: 5, default_range: "today" })));
    expect(updated.status).toBe(200);
    expect((updated.body.data as { limit_count: number }).limit_count).toBe(5);
    expect((updated.body.data as { default_range: string }).default_range).toBe("today");
    const auditCount = db
      .prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'leaderboard.config.update'")
      .get() as { n: number };
    expect(auditCount.n).toBeGreaterThanOrEqual(1);
    // 恢复默认，避免影响后续测试。
    await call(config.POST(post({ limit_count: 10, default_range: "week" })));
  });

  it("后台 overrides：hide 隐藏、pin 置顶、delete 恢复", async () => {
    const overrides = await import("@/app/api/admin/leaderboard/overrides/route");
    const board = await import("@/app/api/leaderboard/route");
    const bad = await call(overrides.POST(post({ platform_slug: "lbb", action: "top" })));
    expect(bad.status).toBe(400);
    const hide = await call(overrides.POST(post({ platform_slug: "lbb", action: "hide", reason: "测试隐藏" })));
    expect(hide.status).toBe(200);
    const hidden = await call(board.GET(req("/api/leaderboard?range=today")));
    expect((hidden.body.items as Array<{ slug: string }>).some((i) => i.slug === "lbb")).toBe(false);
    const pin = await call(overrides.POST(post({ platform_slug: "lbo", action: "pin", sort_order: 0 })));
    expect(pin.status).toBe(200);
    const pinned = await call(board.GET(req("/api/leaderboard?range=today")));
    expect(((pinned.body.items as Array<{ slug: string }>)[0]?.slug)).toBe("lbo");
    const list = await call(overrides.GET());
    expect((list.body.data as { items: unknown[] }).items.length).toBe(2);
    const del = await call(overrides.DELETE(req("/api/admin/leaderboard/overrides?platform_slug=lbb")));
    expect(del.status).toBe(200);
    const back = await call(board.GET(req("/api/leaderboard?range=today")));
    expect((back.body.items as Array<{ slug: string }>).some((i) => i.slug === "lbb")).toBe(true);
    await call(overrides.DELETE(req("/api/admin/leaderboard/overrides?platform_slug=lbo")));
  });

  it("后台 reset：按范围清空点击统计，榜单随即为空", async () => {
    const reset = await import("@/app/api/admin/leaderboard/reset/route");
    const board = await import("@/app/api/leaderboard/route");
    const bad = await call(reset.POST(post({ scope: "year" })));
    expect(bad.status).toBe(400);
    const r = await call(reset.POST(post({ scope: "today" })));
    expect(r.status).toBe(200);
    expect((r.body.data as { deleted: number }).deleted).toBeGreaterThanOrEqual(6);
    const after = await call(board.GET(req("/api/leaderboard?range=today")));
    expect(after.body.items).toEqual([]);
  });
});
