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

const { db, cookieJar } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";
import fs from "node:fs";
import path from "node:path";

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
    // 文章 CMS 表（合并基线 2026-11-28：migration-001 建新表，migration-030 并入旧表与静态种子）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    // SEO 原创检测表（migration-061）：发布拦截关 checkPublishGate 读 seo_originality_checks，
    // 未应用时一律拒绝发布（见 docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §8.4）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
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

  it("Dashboard：种子后平台 43 家，其他计数为 0（不编造）", async () => {
    const dash = await import("@/app/api/admin/dashboard/route");
    const r = await call(dash.GET());
    expect(r.status).toBe(200);
    const d = r.body.data as { platforms: { total: number; active: number }; funSitesPending: number; adsToday: { impressions: number }; affiliate: { clicksTotal: number }; chainQueries7d: number; auditRecent: unknown[] };
    expect(d.platforms.total).toBe(43);
    // 下线口径（2026-12-06 lane platform-active-fallback-fix）：种子不再把
    // coinex/sportsbet 写成 active=1，在营 41 家，与生产 D1 一致。
    expect(d.platforms.active).toBe(41);
    expect(d.funSitesPending).toBe(0);
    expect(d.adsToday.impressions).toBe(0);
    expect(d.affiliate.clicksTotal).toBe(0);
    expect(d.chainQueries7d).toBe(0);
    expect(d.auditRecent.length).toBeGreaterThan(0); // 建号+登录已写审计
  });

  it("Dashboard：链查询总数与 donut 同源（GROUP BY 求和，不再单独 COUNT）", async () => {
    // 插 3 条 7 天内日志：ethereum 2 条、bitcoin 1 条。
    const ins = db.prepare(
      "INSERT INTO browser_query_logs (id, chain, query_type, query_hash, status, latency_ms) VALUES (?, ?, 'address', 'h', 'ok', 1)",
    );
    ins.run("q1", "ethereum");
    ins.run("q2", "ethereum");
    ins.run("q3", "bitcoin");
    const dash = await import("@/app/api/admin/dashboard/route");
    const r = await call(dash.GET());
    expect(r.status).toBe(200);
    const d = r.body.data as {
      chainQueries7d: number;
      chainQueriesByChain7d: Array<{ chain: string; n: number }>;
    };
    const byChainSum = d.chainQueriesByChain7d.reduce((s, x) => s + x.n, 0);
    expect(byChainSum).toBe(3);
    expect(d.chainQueries7d).toBe(3);
    expect(d.chainQueries7d).toBe(byChainSum);
  });

  it("公开内容 API：D1 来源，平台 41 家（在营；coinex/sportsbet 已下线）", async () => {
    const content = await import("@/app/api/content/route");
    const r = await call(content.GET(req("/api/content?type=platforms")));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: unknown[]; categories: unknown[] };
    expect((r.body as unknown as { source: string }).source).toBe("d1");
    expect(d.items).toHaveLength(41);
    expect(d.categories).toHaveLength(3);
  });

  it("平台：列表/搜索/分页；重复 slug 409；非法 URL 400；排序冲突自动顺移", async () => {
    const list = await import("@/app/api/admin/platforms/route");
    const all = await call(list.GET(req("/api/admin/platforms?page=1&limit=5")));
    expect((all.body.data as { total: number }).total).toBe(43);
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
    expect((list.body.data as { total: number }).total).toBe(7);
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

  it("社区：无链接启用 400；配链接后启用成功；note 备注可写可读", async () => {
    // 本文件 fake-d1 只含 d1-schema.sql：先应用 migration-024（note 列 + 五家数据），
    // 否则 GET 选 note 列会报 no such column。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-024-communities-five.sql"), "utf8"));
    const comm = await import("@/app/api/admin/communities/route");
    const one = await import("@/app/api/admin/communities/[slug]/route");
    const list = await call(comm.GET());
    expect(((list.body.data as { items: unknown[] }).items)).toHaveLength(8);
    // 五家已落地：Telegram 真实链接，其余四家为官方首页占位链接（带占位备注）。
    const items = (list.body.data as { items: Array<{ slug: string; url: string | null; enabled: number; note: string }> }).items;
    const bySlug = Object.fromEntries(items.map((c) => [c.slug, c]));
    expect(bySlug.telegram.url).toBe("https://t.me/wwnn");
    expect(bySlug.youtube.url).toBe("https://www.youtube.com");
    expect(bySlug.youtube.note).toMatch(/占位/);
    expect(bySlug.tiktok.enabled).toBe(0);
    expect(bySlug.tiktok.url).toBeNull();
    // TikTok 无链接（2026-11-28 决定：禁用且链接为空），启用须 400。
    const bad = await call(one.PATCH(json({ enabled: true }, "PATCH"), ctx({ slug: "tiktok" })));
    expect(bad.status).toBe(400);
    const okRes = await call(one.PATCH(json({ url: "https://t.me/jb8ai", enabled: true }, "PATCH"), ctx({ slug: "telegram" })));
    expect(((okRes.body.data as { enabled: number }).enabled)).toBe(1);
    // note 备注可写：改 YouTube 备注后 GET 读回。
    const noted = await call(one.PATCH(json({ note: "占位链接：待替换为官方账号" }, "PATCH"), ctx({ slug: "youtube" })));
    expect(noted.status).toBe(200);
    expect(((noted.body.data as { note: string }).note)).toBe("占位链接：待替换为官方账号");
  });

  it("文章：新增/发布/批量归档；设置读写；审计只读有记录", async () => {
    const arts = await import("@/app/api/admin/cms-articles/route");
    const artOne = await import("@/app/api/admin/cms-articles/[id]/route");
    const artTr = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const artBatch = await import("@/app/api/admin/cms-articles/batch/route");
    const settings = await import("@/app/api/admin/settings/route");
    const auditRoute = await import("@/app/api/admin/audit/route");
    // 合并后唯一入口 /api/admin/cms-articles：新建一律草稿，旧的三态直发已下线。
    const created = await call(arts.POST(json({ slug: "test-article", category: "announcements" })));
    expect(created.status).toBe(201);
    expect((created.body.data as { status: string }).status).toBe("draft");
    const id = (created.body.data as { id: string }).id;
    // 草稿批量归档失败（归档仅 published → withdrawn）。
    const bad = await call(artBatch.POST(json({ ids: [id], action: "archive" })));
    expect((bad.body.data as { succeeded: number }).succeeded).toBe(0);
    // 走完整流程：提交审核 → 发布翻译 → 发布 → 批量归档。
    const inReview = await call(artOne.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect(inReview.status).toBe(200);
    const savedTr = await call(artTr.PUT(json({
      locale: "zh-CN", seo_title: "测试公告", meta_description: "测试公告摘要。",
      h1: "测试公告", body_markdown: "正文", keywords: ["测试"], status: "published",
    }, "PUT"), ctx({ id })));
    expect(savedTr.status).toBe(200);
    // 发布前置条件（设计 §8.4）：先跑原创检测并通过，单篇发布的拦截关才放行。
    const { runOriginalityCheck } = await import("@/lib/seo/originality");
    const report = await runOriginalityCheck(makeD1(db), id, "zh-CN");
    expect(report.overall_risk).toBe("low");
    const pub = await call(artOne.PATCH(json({ status: "published" }, "PATCH"), ctx({ id })));
    expect(pub.status).toBe(200);
    expect((pub.body.data as { status: string }).status).toBe("published");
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
