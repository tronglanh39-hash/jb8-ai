/**
 * 管理端写权限校验落地（安全 P0，Lane A）实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：
 * - guard("模块", "write")：只读角色（analyst/editor）调写接口 → 403；
 *   有写权限的 operator 调同一写接口 → 过守卫（业务校验 400/404，非 403）。
 * - 原裸 guard() 的评测发布/下架：analyst → 403，operator → 过守卫。
 * - 读接口不受影响：analyst 调 GET /api/admin/auth/me → 200。
 * - Affiliate 回传：未配 AFFILIATE_POSTBACK_SECRET → 503 拒绝写入，
 *   点击行不变；配密钥 + 有效签名 → 200 confirmed；lib 层纵深防御
 *   handleAffiliatePostback(secretConfigured=false) 直接拒绝。
 * 模式与 tests/role-permissions.test.ts 相同：直接调用路由处理器。
 */
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";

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
import { hashPassword } from "@/lib/auth";
import { newId } from "@/lib/d1";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const SUPER = { email: "admin@test.local", password: "Test1234" };
const OPERATOR = { email: "operator@test.local", password: "Operator123" };
const EDITOR = { email: "editor@test.local", password: "Editor1234" };
const ANALYST = { email: "analyst@test.local", password: "Analyst123" };

const loginAs = async (email: string, password: string) => {
  const login = await import("@/app/api/admin/auth/login/route");
  const r = await call(login.POST(json({ email, password })));
  expect(r.status).toBe(200);
};

const CLICK_ID = "jb8_test_click_1";
const POSTBACK_SECRET = "test-postback-secret";

describe("管理端写权限校验（安全 P0）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-068-role-permissions-20261201.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: SUPER.email, display_name: "Test Admin", password: SUPER.password })));
    expect(r.status).toBe(201);
    // 直插 operator / editor / analyst（setup 只允许首个 super_admin）。
    for (const [u, role] of [
      [OPERATOR, "operator"],
      [EDITOR, "editor"],
      [ANALYST, "analyst"],
    ] as const) {
      const { hash, salt } = await hashPassword(u.password);
      db.prepare(
        "INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))",
      ).run(newId("admin"), u.email, `Test ${role}`, hash, salt, role);
    }
    // 一次真实点击，供回传测试用。
    db.prepare(
      "INSERT INTO affiliate_events (id, click_id, platform_slug, event_type, sub_id, utm_source, utm_medium, utm_campaign, amount, currency, status) VALUES (?, ?, 'binance', 'click', '', '', '', '', '', '', 'pending')",
    ).run(newId("aff"), CLICK_ID);
  });

  afterAll(() => {
    delete process.env.AFFILIATE_POSTBACK_SECRET;
  });

  it("analyst 调 platforms 写接口 → 403", async () => {
    await loginAs(ANALYST.email, ANALYST.password);
    const route = await import("@/app/api/admin/platforms/route");
    const r = await call(route.POST(json({})));
    expect(r.status).toBe(403);
    expect(r.body.error?.code).toBe("FORBIDDEN");
  });

  it("editor 调 platforms 写接口 → 403（editor 无 platforms 模块）", async () => {
    await loginAs(EDITOR.email, EDITOR.password);
    const route = await import("@/app/api/admin/platforms/route");
    const r = await call(route.POST(json({})));
    expect(r.status).toBe(403);
  });

  it("operator 调 platforms 写接口 → 过守卫（空体 400 校验，非 403）", async () => {
    await loginAs(OPERATOR.email, OPERATOR.password);
    const route = await import("@/app/api/admin/platforms/route");
    const r = await call(route.POST(json({})));
    expect(r.status).not.toBe(403);
    expect(r.status).toBe(400);
  });

  it("analyst 调评测发布（原裸 guard）→ 403", async () => {
    await loginAs(ANALYST.email, ANALYST.password);
    const publish = await import("@/app/api/admin/evaluation/brands/[slug]/publish/route");
    const r = await call(publish.POST(req("/x?module=betting"), ctx({ slug: "stake" })));
    expect(r.status).toBe(403);
  });

  it("operator 调评测发布 → 过守卫（迁移 063 未应用故 404，非 403）", async () => {
    await loginAs(OPERATOR.email, OPERATOR.password);
    const publish = await import("@/app/api/admin/evaluation/brands/[slug]/publish/route");
    const r = await call(publish.POST(req("/x?module=betting"), ctx({ slug: "stake" })));
    expect(r.status).not.toBe(403);
    expect(r.status).toBe(404);
  });

  it("analyst 读接口仍放行：GET /api/admin/auth/me → 200", async () => {
    await loginAs(ANALYST.email, ANALYST.password);
    const me = await import("@/app/api/admin/auth/me/route");
    const r = await call(me.GET());
    expect(r.status).toBe(200);
    expect(((r.body.data as { user?: { email?: string } } | undefined)?.user)?.email).toBe(ANALYST.email);
  });

  it("未配密钥时回传拒绝写入（503），点击行不变", async () => {
    delete process.env.AFFILIATE_POSTBACK_SECRET;
    const route = await import("@/app/api/affiliate/postback/route");
    const r = await call(
      route.POST(json({ click_id: CLICK_ID, event_type: "conversion", amount: "999", currency: "USD" })),
    );
    expect(r.status).toBe(503);
    expect(r.body.error?.code).toBe("POSTBACK_NOT_CONFIGURED");
    const row = db
      .prepare("SELECT event_type, amount, status FROM affiliate_events WHERE click_id = ?")
      .get(CLICK_ID) as { event_type: string; amount: string; status: string };
    expect(row.event_type).toBe("click");
    expect(row.amount).toBe("");
    expect(row.status).toBe("pending");
  });

  it("配密钥 + 有效签名时回传通过（200，confirmed）", async () => {
    process.env.AFFILIATE_POSTBACK_SECRET = POSTBACK_SECRET;
    const sig = createHmac("sha256", POSTBACK_SECRET)
      .update(`${CLICK_ID}|conversion|999|USD`)
      .digest("hex");
    const route = await import("@/app/api/affiliate/postback/route");
    const r = await call(
      route.POST(
        json({ click_id: CLICK_ID, event_type: "conversion", amount: "999", currency: "USD", sig }),
      ),
    );
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    const row = db
      .prepare("SELECT event_type, amount, status FROM affiliate_events WHERE click_id = ?")
      .get(CLICK_ID) as { event_type: string; amount: string; status: string };
    expect(row.event_type).toBe("conversion");
    expect(row.amount).toBe("999");
    expect(row.status).toBe("confirmed");
  });

  it("lib 纵深防御：handleAffiliatePostback(secretConfigured=false) 直接拒绝不写入", async () => {
    const { handleAffiliatePostback } = await import("@/lib/affiliate");
    const { makeD1 } = await import("./fake-d1");
    const before = db
      .prepare("SELECT COUNT(*) AS c FROM affiliate_events WHERE event_type = 'conversion'")
      .get() as { c: number };
    const result = await handleAffiliatePostback(
      makeD1(db),
      { clickId: CLICK_ID, eventType: "conversion", amount: "12345", currency: "USD" },
      { secretConfigured: false, signatureValid: false },
    );
    expect(result.ok).toBe(false);
    expect(result.code).toBe("POSTBACK_NOT_CONFIGURED");
    const after = db
      .prepare("SELECT COUNT(*) AS c FROM affiliate_events WHERE event_type = 'conversion'")
      .get() as { c: number };
    expect(after.c).toBe(before.c);
  });
});
