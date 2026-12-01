/**
 * JB8.ai 后台全功能审计（E 组）实测：vitest + node:sqlite 内存 D1 替身。
 * 覆盖本组修复的后端行为（前端页面本身由人工逐项点检，见汇报与
 * docs/FRONTEND_BACKEND_MAP.md）：
 * 1. 登录方式配置状态接口：未登录 401；无环境变量时 Google/Telegram 为
 *    未配置；配齐后为已配置；只返回布尔值，绝不返回密钥。
 * 2. 角色权限单一来源：lib/role-permissions.ts 与 lib/auth.ts、
 *    lib/admin.ts 三处同一份数据；hasPermission 对 super_admin 的 "*"
 *    生效、对 analyst 拒绝写权限。
 * 3. 链健康字段：GET /api/admin/chains 返回的每条链含错误率/平均延迟/
 *    最近成功/数据源/限速（前端此前全部丢弃，只显示查询数）。
 * 4. 链配置 PATCH：停用落库且记审计；小写 api_key_name 400。
 * 5. 榜单重置按范围生效：scope=today 只删当日点击，scope=all 全删，
 *    且返回删除条数（前端此前文案写“对应范围”却永远传 all）。
 * 6. 弹窗按语言分行：PUT 带 locale=en 只写英文行；GET ?locale=en 只读
 *    英文行，默认读中文行（管理页此前无语言选择器，只能改中文行）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";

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
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const data = (b: Record<string, unknown>) => b.data as Record<string, unknown>;

async function login() {
  const loginRoute = await import("@/app/api/admin/auth/login/route");
  const r = await call(
    loginRoute.POST(
      json({ email: "admin@test.local", password: "Test1234" }),
    ),
  );
  expect(r.status).toBe(200);
}

describe("后台全功能审计 E 组", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    // 059（2026-11-30，第二阶段）：popup_ad.frequency CHECK 拓宽到 session；
    // 后台 PUT 不传 frequency 时默认 'session'，无 059 时 upsert 触 CHECK 失败。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-059-popup-frequency-session-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const created = await call(
      setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    await login();
    // 榜单重置需要 platform_clicks 表（migration-003 已建）。
    const today = new Date().toISOString().slice(0, 10);
    db.exec(
      `INSERT INTO platform_clicks (id, platform_slug, viewer_hash, day, created_at) VALUES
       ('ck-today-1', 'binance', 'h1', '${today}', datetime('now')),
       ('ck-today-2', 'binance', 'h2', '${today}', datetime('now')),
       ('ck-old-1', 'binance', 'h3', '2020-01-01', '2020-01-01T00:00:00.000Z')`,
    );
    // 链健康：给 eth 写 2 次 ok + 1 次 error 查询日志。
    db.exec(
      `INSERT INTO browser_query_logs (id, chain, query_type, query_hash, status, latency_ms, source, created_at) VALUES
       ('q1', 'eth', 'address', 'h1', 'ok', 120, 'test', datetime('now')),
       ('q2', 'eth', 'address', 'h2', 'ok', 180, 'test', datetime('now')),
       ('q3', 'eth', 'address', 'h3', 'error', 900, 'test', datetime('now'))`,
    );
  });

  afterAll(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_ID;
  });

  it("登录方式配置状态：未登录 401；无环境变量时 Google/Telegram 未配置、邮箱已开通", async () => {
    const route = await import("@/app/api/admin/auth/providers/route");
    cookieJar.clear();
    const noAuth = await call(route.GET());
    expect(noAuth.status).toBe(401);
    await login();
    const r = await call(route.GET());
    expect(r.status).toBe(200);
    const d = data(r.body) as {
      google: { configured: boolean };
      telegram: { configured: boolean };
      email: { configured: boolean };
    };
    expect(d.google.configured).toBe(false);
    expect(d.telegram.configured).toBe(false);
    expect(d.email.configured).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain("secret");
    expect(JSON.stringify(r.body)).not.toContain("TOKEN_VALUE");
  });

  it("登录方式配置状态：配齐环境变量后显示已配置；只配一半仍为未配置", async () => {
    const route = await import("@/app/api/admin/auth/providers/route");
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";
    const half = await call(route.GET());
    expect((data(half.body) as { telegram: { configured: boolean } }).telegram.configured).toBe(false);
    expect((data(half.body) as { google: { configured: boolean } }).google.configured).toBe(true);
    process.env.TELEGRAM_BOT_ID = "123456";
    const full = await call(route.GET());
    expect((data(full.body) as { telegram: { configured: boolean } }).telegram.configured).toBe(true);
  });

  it("角色权限单一来源：三处同一份数据；hasPermission 语义正确", async () => {
    const rp = await import("@/lib/role-permissions");
    const auth = await import("@/lib/auth");
    const admin = await import("@/lib/admin");
    expect(auth.ROLE_PERMISSIONS).toEqual(rp.ROLE_PERMISSIONS);
    expect(admin.PERMISSIONS).toEqual(rp.ROLE_PERMISSIONS);
    expect(rp.describePermissions("super_admin")).toBe("全部权限");
    expect(rp.describePermissions("analyst")).toContain("总览");
    expect(admin.hasPermission("super_admin", "platforms")).toBe(true);
    expect(admin.hasPermission("super_admin", "settings")).toBe(true);
    expect(admin.hasPermission("analyst", "platforms")).toBe(false);
    expect(admin.hasPermission("operator", "chains")).toBe(true);
    expect(admin.hasPermission("editor", "settings")).toBe(false);
  });

  it("链健康字段：GET /api/admin/chains 返回错误率/平均延迟/最近成功/数据源/限速", async () => {
    const route = await import("@/app/api/admin/chains/route");
    const r = await call(route.GET());
    expect(r.status).toBe(200);
    const items = (data(r.body) as { items: Array<Record<string, unknown>> }).items;
    const eth = items.find((c) => c.chain === "eth") as Record<string, unknown>;
    expect(eth).toBeDefined();
    expect(eth.queries7d).toBe(3);
    expect(eth.errors7d).toBe(1);
    expect(eth.errorRate7d).toBeCloseTo(1 / 3, 3);
    expect(eth.avgLatencyMs7d).toBe(400);
    expect(typeof eth.lastSuccessAt).toBe("string");
    expect(typeof eth.source).toBe("string");
    expect(typeof eth.rateLimitPerMin).toBe("number");
  });

  it("链配置 PATCH：停用落库且记审计；小写 api_key_name 400", async () => {
    const route = await import("@/app/api/admin/chains/[chain]/route");
    const bad = await call(route.PATCH(json({ api_key_name: "lower_case_key" }, "PATCH"), ctx({ chain: "eth" })));
    expect(bad.status).toBe(400);
    const r = await call(route.PATCH(json({ status: "disabled" }, "PATCH"), ctx({ chain: "eth" })));
    expect(r.status).toBe(200);
    const row = db.prepare("SELECT status FROM browser_chains WHERE chain = 'eth'").get() as { status: string };
    expect(row.status).toBe("disabled");
    const auditRow = db
      .prepare("SELECT action FROM audit_logs WHERE action = 'chain.update' AND entity_id = 'eth'")
      .get() as { action: string } | undefined;
    expect(auditRow?.action).toBe("chain.update");
    // 恢复 active，避免影响其他测试文件（同文件内后续测试不依赖 eth 状态）。
    await call(route.PATCH(json({ status: "active" }, "PATCH"), ctx({ chain: "eth" })));
  });

  it("弹窗按语言分行：PUT locale=en 只写英文行；GET 按 locale 取行", async () => {
    const route = await import("@/app/api/admin/popup/route");
    const zh = await call(route.PUT(json({ locale: "zh-CN", title: "中文弹窗", body: "中文文案", position: "center", delay_seconds: 5, enabled: 1 })));
    expect(zh.status).toBe(200);
    const en = await call(route.PUT(json({ locale: "en", title: "English popup", body: "English body", position: "bottom-right", delay_seconds: 5, enabled: 1 })));
    expect(en.status).toBe(200);
    const getEn = await call(route.GET(req("/api/admin/popup?locale=en")));
    expect(getEn.status).toBe(200);
    expect((data(getEn.body) as { ad: { title: string } }).ad.title).toBe("English popup");
    const getZh = await call(route.GET(req("/api/admin/popup")));
    expect((data(getZh.body) as { ad: { title: string } }).ad.title).toBe("中文弹窗");
    const badLocale = await call(route.PUT(json({ locale: "xx", title: "x", position: "center" })));
    expect(badLocale.status).toBe(400);
  });

  it("榜单重置按范围生效：scope=today 只删当日，scope=all 全删并返回删除条数", async () => {
    const route = await import("@/app/api/admin/leaderboard/reset/route");
    const today = await call(route.POST(json({ scope: "today" })));
    expect(today.status).toBe(200);
    expect((data(today.body) as { deleted: number }).deleted).toBe(2);
    const remaining = db.prepare("SELECT COUNT(*) AS n FROM platform_clicks").get() as { n: number };
    expect(remaining.n).toBe(1); // 2020 年那条还在
    const all = await call(route.POST(json({ scope: "all" })));
    expect((data(all.body) as { deleted: number }).deleted).toBe(1);
    const none = db.prepare("SELECT COUNT(*) AS n FROM platform_clicks").get() as { n: number };
    expect(none.n).toBe(0);
    const bad = await call(route.POST(json({ scope: "yesterday" })));
    expect(bad.status).toBe(400);
  });
});
