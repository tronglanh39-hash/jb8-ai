/**
 * 后台管理 API 实测（vitest + node:sqlite 内存 D1 替身）。
 * 背景：本地 wrangler dev 与线上 Workers 均存在与本任务无关的既有问题——
 * 任何带 Cookie 的请求都会在 OpenNext middleware 转换层 500
 *（线上 /api/health 带 Cookie 同样 500，未改代码前即如此），
 * 因此鉴权后的接口改用内存 D1 直接调用路由处理器实测。
 */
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

const { cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: Record<string, unknown> & { items?: unknown[]; total?: number }; error?: { code: string; message: string } };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

describe("后台管理 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.GET());
    expect(r.body.ok).toBe(true);
  });

  it("首次建号：弱密码 400；成功 201；再次建号 403", async () => {
    const setup = await import("@/app/api/admin/setup/route");
    const weak = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test", password: "123" })));
    expect(weak.status).toBe(400);
    const okRes = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(okRes.status).toBe(201);
    expect((okRes.body.data as { user: { role: string } }).user.role).toBe("super_admin");
    const again = await call(setup.POST(json({ email: "x@test.local", display_name: "X", password: "Test1234" })));
    expect(again.status).toBe(403);
    const needed = await call(setup.GET());
    expect((needed.body.data as { setupNeeded: boolean }).setupNeeded).toBe(false);
  });

  it("登录：错密码 401；正确登录后 me 200；无 Cookie 时 me 401", async () => {
    const login = await import("@/app/api/admin/auth/login/route");
    const me = await import("@/app/api/admin/auth/me/route");
    const bad = await call(login.POST(json({ email: "admin@test.local", password: "wrong123" })));
    expect(bad.status).toBe(401);
    cookieJar.clear();
    const noAuth = await call(me.GET());
    expect(noAuth.status).toBe(401);
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    const authed = await call(me.GET());
    expect(authed.status).toBe(200);
    expect((authed.body.data as { user: { email: string } }).user.email).toBe("admin@test.local");
  });

  it("Dashboard：种子后平台 31 家，其他计数为 0（不编造）", async () => {
    const dash = await import("@/app/api/admin/dashboard/route");
    const r = await call(dash.GET());
    expect(r.status).toBe(200);
    const d = r.body.data as { platforms: { total: number; active: number }; funSitesPending: number; adsToday: { impressions: number }; affiliate: { clicksTotal: number }; chainQueries7d: number; auditRecent: unknown[] };
    expect(d.platforms.total).toBe(31);
    expect(d.platforms.active).toBe(31);
    expect(d.funSitesPending).toBe(0);
    expect(d.adsToday.impressions).toBe(0);
    expect(d.affiliate.clicksTotal).toBe(0);
    expect(d.chainQueries7d).toBe(0);
    expect(d.auditRecent.length).toBeGreaterThan(0); // 建号+登录已写审计
  });

  it("公开内容 API：D1 来源，平台 31 家", async () => {
    const content = await import("@/app/api/content/route");
    const r = await call(content.GET(req("/api/content?type=platforms")));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: unknown[]; categories: unknown[] };
    expect((r.body as unknown as { source: string }).source).toBe("d1");
    expect(d.items).toHaveLength(31);
    expect(d.categories).toHaveLength(3);
  });

  it("平台：列表/搜索/分页；重复 slug 409；非法 URL 400；排序冲突自动顺移", async () => {
    const list = await import("@/app/api/admin/platforms/route");
    const all = await call(list.GET(req("/api/admin/platforms?page=1&limit=5")));
    expect((all.body.data as { total: number }).total).toBe(31);
    const q = await call(list.GET(req("/api/admin/platforms?q=binance")));
    expect((q.body.data as { items: Array<{ slug: string }> }).items[0].slug).toBe("binance");
    const dup = await call(list.POST(json({ slug: "binance", name: "X", category: "cex", official_url: "https://example.com" })));
    expect(dup.status).toBe(409);
    const badUrl = await call(list.POST(json({ slug: "test-new", name: "X", category: "cex", official_url: "not-a-url" })));
    expect(badUrl.status).toBe(400);
    // 在 cex 排序 10 处插入：原 binance(10) 应顺移到 11
    const created = await call(list.POST(json({ slug: "test-new", name: "Test New", category: "cex", official_url: "https://example.com", sort_order: 10 })));
    expect(created.status).toBe(201);
    const after = await call(list.GET(req("/api/admin/platforms?category=cex&limit=100")));
    const items = (after.body.data as { items: Array<{ slug: string; sort_order: number }> }).items;
    expect(items.find((p) => p.slug === "test-new")?.sort_order).toBe(10);
    expect(items.find((p) => p.slug === "binance")?.sort_order).toBe(11);
  });

  it("平台：编辑/批量/软删除/恢复", async () => {
    const list = await import("@/app/api/admin/platforms/route");
    const detail = await import("@/app/api/admin/platforms/[id]/route");
    const batch = await import("@/app/api/admin/platforms/batch/route");
    const restore = await import("@/app/api/admin/platforms/[id]/restore/route");
    const created = await call(list.GET(req("/api/admin/platforms?q=test-new")));
    const id = ((created.body.data as { items: Array<{ id: string }> }).items[0]).id;
    const got = await call(detail.GET(req("/x"), ctx({ id })));
    expect((got.body.data as { references: { affiliateEvents: number } }).references.affiliateEvents).toBe(0);
    const patched = await call(detail.PATCH(json({ name: "Test Renamed", affiliate_url: "https://example.com/go" }, "PATCH"), ctx({ id })));
    expect((patched.body.data as { name: string }).name).toBe("Test Renamed");
    const b = await call(batch.POST(json({ ids: [id, "missing-id"], action: "disable" })));
    expect((b.body.data as { succeeded: number; failed: number }).succeeded).toBe(1);
    expect((b.body.data as { succeeded: number; failed: number }).failed).toBe(1);
    const del = await call(detail.DELETE(req("/x", { method: "DELETE" }), ctx({ id })));
    expect(del.status).toBe(200);
    const gone = await call(list.GET(req("/api/admin/platforms?q=test-new")));
    expect((gone.body.data as { total: number }).total).toBe(0);
    const back = await call(restore.POST(req("/x", { method: "POST" }), ctx({ id })));
    expect(back.status).toBe(200);
    const again = await call(list.GET(req("/api/admin/platforms?q=test-new")));
    expect((again.body.data as { total: number }).total).toBe(1);
  });

  it("趣站：新增默认 pending；驳回无意见 400；通过后 approved", async () => {
    const fun = await import("@/app/api/admin/fun-sites/route");
    const review = await import("@/app/api/admin/fun-sites/[id]/review/route");
    const created = await call(fun.POST(json({ slug: "test-fun", title: "Test Fun", url: "https://example.com", category: "tools" })));
    expect(created.status).toBe(201);
    expect(((created.body.data as { status: string }).status)).toBe("pending");
    const id = (created.body.data as { id: string }).id;
    const noNote = await call(review.POST(json({ action: "reject" }), ctx({ id })));
    expect(noNote.status).toBe(400);
    const okRes = await call(review.POST(json({ action: "approve", note: "ok" }), ctx({ id })));
    expect(((okRes.body.data as { status: string }).status)).toBe("approved");
  });

  it("广告：广告位/素材/活动 CRUD；未审核素材不能投放；被引用删除 409", async () => {
    const slots = await import("@/app/api/admin/ads/slots/route");
    const slotDetail = await import("@/app/api/admin/ads/slots/[id]/route");
    const creatives = await import("@/app/api/admin/ads/creatives/route");
    const campaigns = await import("@/app/api/admin/ads/campaigns/route");
    const list = await call(slots.GET(req("/api/admin/ads/slots")));
    expect((list.body.data as { total: number }).total).toBe(5);
    const slotId = ((list.body.data as { items: Array<{ id: string }> }).items[0]).id;
    const cr = await call(creatives.POST(json({ slot_id: slotId, title: "Draft Ad", target_url: "https://example.com" })));
    expect(cr.status).toBe(201);
    const crId = (cr.body.data as { id: string }).id;
    const blocked = await call(campaigns.POST(json({ name: "Camp 1", slot_id: slotId, creative_id: crId, status: "active" })));
    expect(blocked.status).toBe(400);
    const camp = await call(campaigns.POST(json({ name: "Camp 1", slot_id: slotId, creative_id: crId, status: "draft" })));
    expect(camp.status).toBe(201);
    const delSlot = await call(slotDetail.DELETE(req("/x", { method: "DELETE" }), ctx({ id: slotId })));
    expect(delSlot.status).toBe(409); // 仍被活动引用
  });

  it("社区：无链接启用 400；配链接后启用成功", async () => {
    const comm = await import("@/app/api/admin/communities/route");
    const one = await import("@/app/api/admin/communities/[slug]/route");
    const list = await call(comm.GET());
    expect(((list.body.data as { items: unknown[] }).items)).toHaveLength(8);
    const bad = await call(one.PATCH(json({ enabled: true }, "PATCH"), ctx({ slug: "telegram" })));
    expect(bad.status).toBe(400);
    const okRes = await call(one.PATCH(json({ url: "https://t.me/jb8ai", enabled: true }, "PATCH"), ctx({ slug: "telegram" })));
    expect(((okRes.body.data as { enabled: number }).enabled)).toBe(1);
  });

  it("文章：新增/发布/批量归档；设置读写；审计只读有记录", async () => {
    const arts = await import("@/app/api/admin/articles/route");
    const artBatch = await import("@/app/api/admin/articles/batch/route");
    const settings = await import("@/app/api/admin/settings/route");
    const auditRoute = await import("@/app/api/admin/audit/route");
    const created = await call(arts.POST(json({ slug: "test-article", title: "Test", body: "hello", status: "published" })));
    expect(created.status).toBe(201);
    expect((created.body.data as { status: string }).status).toBe("published");
    const id = (created.body.data as { id: string }).id;
    const b = await call(artBatch.POST(json({ ids: [id], action: "archive" })));
    expect((b.body.data as { succeeded: number }).succeeded).toBe(1);
    const saved = await call(settings.PUT(json({ settings: { site_name: "JB8 Test" } }, "PUT")));
    expect(saved.status).toBe(200);
    const got = await call(settings.GET());
    expect(((got.body.data as { items: Array<{ key: string; value: string }> }).items).find((s) => s.key === "site_name")?.value).toBe("JB8 Test");
    const logs = await call(auditRoute.GET(req("/api/admin/audit?entity=platforms")));
    expect(((logs.body.data as { total: number }).total)).toBeGreaterThan(0);
  });

  it("角色权限：operator 可读平台、不可管管理员；登出后 me 401", async () => {
    const users = await import("@/app/api/admin/users/route");
    const created = await call(users.POST(json({ email: "op@test.local", display_name: "Op", password: "Op123456", role: "operator" })));
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const me = await import("@/app/api/admin/auth/me/route");
    const list = await import("@/app/api/admin/platforms/route");
    cookieJar.clear();
    await call(login.POST(json({ email: "op@test.local", password: "Op123456" })));
    const plats = await call(list.GET(req("/api/admin/platforms?limit=1")));
    expect(plats.status).toBe(200);
    const forbidden = await call(users.GET(req("/api/admin/users?kind=admin")));
    expect(forbidden.status).toBe(403);
    const logout = await import("@/app/api/admin/auth/logout/route");
    await call(logout.POST());
    cookieJar.clear();
    const after = await call(me.GET());
    expect(after.status).toBe(401);
  });
});
