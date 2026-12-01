/**
 * Affiliate 结算状态人工流转实测（vitest + node:sqlite 内存 D1 替身）。
 * 2026-11-25 质量审计新增：此前只有回传写入与只读列表，结算流程是断的
 *（没有任何接口能把事件改为 confirmed/settled/rejected）。
 * 覆盖：未登录 401、不存在 404、缺原因/非法状态 400、点击事件不可确认/结算、
 * pending→settled 成功且记审计、终态不可再改、pending→rejected。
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

const { db, cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const patch = (body: unknown) =>
  req("", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const data = (b: Record<string, unknown>) => b.data as Record<string, unknown>;

function seedEvent(id: string, clickId: string, type: string, status: string, amount = "12.50") {
  db.exec(
    `INSERT INTO affiliate_events (id, click_id, platform_slug, event_type, sub_id, utm_source, utm_medium, utm_campaign, amount, currency, status) VALUES ('${id}', '${clickId}', 'binance', '${type}', '', 'google', 'cpc', 'launch', '${amount}', 'USD', '${status}')`,
  );
}

describe("Affiliate 结算流转（2026-11-25 质量审计新增）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const created = await call(
      setup.POST(
        req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" }) }),
      ),
    );
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const logged = await call(
      login.POST(
        req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", password: "Test1234" }) }),
      ),
    );
    expect(logged.status).toBe(200);
    seedEvent("evt-conv-1", "ck-conv-1", "conversion", "pending");
    seedEvent("evt-click-1", "ck-click-1", "click", "pending", "");
    seedEvent("evt-reg-1", "ck-reg-1", "register", "pending");
  });

  it("未登录 PATCH → 401", async () => {
    cookieJar.clear();
    const route = await import("@/app/api/admin/affiliate-events/[id]/route");
    const r = await call(route.PATCH(patch({ status: "settled", reason: "x" }), ctx({ id: "evt-conv-1" })));
    expect(r.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    const logged = await call(
      login.POST(
        req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", password: "Test1234" }) }),
      ),
    );
    expect(logged.status).toBe(200);
  });

  it("不存在的事件 → 404；缺原因 → 400；非法状态 → 400", async () => {
    const route = await import("@/app/api/admin/affiliate-events/[id]/route");
    const nf = await call(route.PATCH(patch({ status: "settled", reason: "已到账" }), ctx({ id: "evt-nope" })));
    expect(nf.status).toBe(404);
    const noReason = await call(route.PATCH(patch({ status: "settled", reason: "  " }), ctx({ id: "evt-conv-1" })));
    expect(noReason.status).toBe(400);
    const badStatus = await call(route.PATCH(patch({ status: "paid", reason: "已到账" }), ctx({ id: "evt-conv-1" })));
    expect(badStatus.status).toBe(400);
  });

  it("点击事件不可确认/结算（点击不产生佣金），只能拒绝", async () => {
    const route = await import("@/app/api/admin/affiliate-events/[id]/route");
    const r = await call(route.PATCH(patch({ status: "settled", reason: "结算" }), ctx({ id: "evt-click-1" })));
    expect(r.status).toBe(400);
    const ok = await call(route.PATCH(patch({ status: "rejected", reason: "无效点击" }), ctx({ id: "evt-click-1" })));
    expect(ok.status).toBe(200);
    expect(data(ok.body).status).toBe("rejected");
  });

  it("conversion pending→settled 成功，DB 状态更新且记审计；终态不可再改", async () => {
    const route = await import("@/app/api/admin/affiliate-events/[id]/route");
    const r = await call(route.PATCH(patch({ status: "settled", reason: "2026-11 佣金已到账" }), ctx({ id: "evt-conv-1" })));
    expect(r.status).toBe(200);
    expect(data(r.body).status).toBe("settled");
    const row = db.prepare("SELECT status FROM affiliate_events WHERE id = 'evt-conv-1'").get() as { status: string };
    expect(row.status).toBe("settled");
    const auditRow = db
      .prepare("SELECT action, entity_id FROM audit_logs WHERE action = 'affiliate_event.settle' AND entity_id = 'evt-conv-1'")
      .get() as { action: string; entity_id: string } | undefined;
    expect(auditRow?.action).toBe("affiliate_event.settle");
    const again = await call(route.PATCH(patch({ status: "rejected", reason: "反悔" }), ctx({ id: "evt-conv-1" })));
    expect(again.status).toBe(400);
  });

  it("register pending→confirmed 成功", async () => {
    const route = await import("@/app/api/admin/affiliate-events/[id]/route");
    const r = await call(route.PATCH(patch({ status: "confirmed", reason: "合作方确认注册有效" }), ctx({ id: "evt-reg-1" })));
    expect(r.status).toBe(200);
    expect(data(r.body).status).toBe("confirmed");
  });
});
