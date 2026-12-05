/**
 * F4 组广告主独立表（2026-11-28，G13，migration-031）实测：
 * 内存 D1（node:sqlite）+ d1-schema + migration-031。
 * 断言：回填去重（同名不同写法只建一行、空广告主不建行、素材挂行）、
 * 回填幂等、素材接口 advertiser_id（校验/双写/按名自动关联）、
 * 改名一次生效（含无 advertiser_id 的旧文本素材）、停用联动投放
 * （serveAd 排除、素材 approved 状态不动、恢复即恢复）、draft 不投放、
 * 按广告主聚合报表（含旧文本素材归属）、CRUD 守卫（重名 409、邮箱校验、
 * 有素材拒绝删除）与审计。
 * 本地内存 D1 实测，不动线上库。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { setAdsEnabled } from "@/lib/ads";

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

const { db, makeD1, cookieJar } = await import("./fake-d1");
const d1 = makeD1(db);

const migration028 = fs.readFileSync(
  path.join(process.cwd(), "database/migration-031-advertisers.sql"),
  "utf8",
);

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

// 固定事件日：报表 from/to 用同一天，避免跨日导致数字漂移。
const DAY = "2026-11-28";

let acmeId = "";
let betaId = "";

beforeAll(async () => {
  db.exec(`INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at) VALUES
    ('slot-a', 'A', '浏览器地址详情右侧', 'p', '["300x250"]', 'all', 1, datetime('now'), datetime('now')),
    ('slot-b', 'B', '首页 Banner', 'p', '["970x250"]', 'all', 1, datetime('now'), datetime('now'));`);
  // 回填夹具：先插素材、再跑 migration-031，回填（§1/§3）据此建行挂行。
  // Acme 三种写法（同名打字）、Beta 两行、空广告主一行、测试广告主
  // （与 migration-026 测试广告同名）。
  db.exec(`INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at) VALUES
    ('cr-acme-1', 'slot-a', 'Acme', 'Acme A1', '', '', '', 'https://example.com/a1', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
    ('cr-acme-2', 'slot-a', 'Acme ', 'Acme A2', '', '', '', 'https://example.com/a2', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
    ('cr-acme-3', 'slot-b', 'ACME', 'Acme B1', '', '', '', 'https://example.com/a3', 'zh-CN', 'draft', 1, datetime('now'), datetime('now')),
    ('cr-beta-1', 'slot-a', 'Beta', 'Beta A1', '', '', '', 'https://example.com/b1', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
    ('cr-beta-2', 'slot-b', 'Beta', 'Beta B1', '', '', '', 'https://example.com/b2', 'zh-CN', 'approved', 1, datetime('now'), datetime('now')),
    ('cr-noname', 'slot-a', '', 'NoName A1', '', '', '', 'https://example.com/n1', 'zh-CN', 'draft', 1, datetime('now'), datetime('now')),
    ('cr-testad', 'slot-b', '测试广告主（TEST）', 'Test Ad B1', '', '', '', 'https://example.com/t1', 'zh-CN', 'approved', 1, datetime('now'), datetime('now'));`);
  db.exec(migration028);
  db.exec(`INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, advertiser_id, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at) VALUES
    ('cr-legacy', 'slot-b', 'Acme', NULL, 'Acme Legacy', '', '', '', 'https://example.com/legacy', 'zh-CN', 'approved', 1, datetime('now'), datetime('now'));`);
  db.exec(`INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, created_by, created_at, updated_at) VALUES
    ('camp-acme-a', 'Acme 活动 A', 'slot-a', 'cr-acme-1', 'active', '2026-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z', 10, 1, 'all', '', '', 'test', datetime('now'), datetime('now')),
    ('camp-beta-a', 'Beta 活动 A', 'slot-a', 'cr-beta-1', 'active', '2026-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z', 5, 1, 'all', '', '', 'test', datetime('now'), datetime('now')),
    ('camp-beta-b', 'Beta 活动 B', 'slot-b', 'cr-beta-2', 'active', '2026-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z', 10, 1, 'all', '', '', 'test', datetime('now'), datetime('now')),
    ('camp-legacy', 'Acme 旧文本活动', 'slot-b', 'cr-legacy', 'active', '2026-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z', 1, 1, 'all', '', '', 'test', datetime('now'), datetime('now'));`);
  const ev = (id: string, type: string, camp: string, ip: string) =>
    `('${id}', '${type}', '${camp}', 'A', 'dk-${id}', '${ip}', '', '', '', '${DAY} 10:00:00')`;
  db.exec(`INSERT OR IGNORE INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash, user_agent, locale, device, created_at) VALUES
    ${ev("ev1", "impression", "camp-acme-a", "h1")},
    ${ev("ev2", "impression", "camp-acme-a", "h2")},
    ${ev("ev3", "impression", "camp-acme-a", "h3")},
    ${ev("ev4", "impression", "camp-acme-a", "h4")},
    ${ev("ev5", "click", "camp-acme-a", "h1")},
    ${ev("ev6", "impression", "camp-beta-a", "h1")},
    ${ev("ev7", "impression", "camp-beta-a", "h5")},
    ${ev("ev8", "click", "camp-beta-a", "h5")},
    ${ev("ev9", "impression", "camp-legacy", "h6")},
    ${ev("ev10", "impression", "camp-legacy", "h7")},
    ${ev("ev11", "impression", "camp-beta-b", "h1")};`);
  // 后台 API 用管理员：建号 + 登录（与 admin-api.test.ts 同款）。
  const setup = await import("@/app/api/admin/setup/route");
  const s = await call(setup.GET());
  expect(s.body.ok).toBe(true);
  const created = await call(
    setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
  );
  expect(created.status).toBe(201);
  const login = await import("@/app/api/admin/auth/login/route");
  const logged = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  expect(logged.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();

  const rows = db.prepare("SELECT id, name FROM advertisers").all() as Array<{ id: string; name: string }>;
  acmeId = rows.find((r) => r.name.toLowerCase() === "acme")?.id ?? "";
  betaId = rows.find((r) => r.name === "Beta")?.id ?? "";
  expect(acmeId).toBeTruthy();
  expect(betaId).toBeTruthy();
});

describe("G13：migration-031 回填去重", () => {
  it("三种写法的 Acme 只建一行、Beta 一行、测试广告主一行；空广告主不建行", () => {
    const rows = db.prepare("SELECT name, status FROM advertisers ORDER BY name").all() as Array<{
      name: string;
      status: string;
    }>;
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.name.toLowerCase()).sort()).toEqual(
      ["acme", "beta", "测试广告主（test）"].sort(),
    );
    expect(rows.every((r) => r.status === "active")).toBe(true);
  });

  it("素材挂行：Acme 三行同 advertiser_id、Beta 两行同 id、空广告主仍为 NULL", () => {
    const rows = db
      .prepare("SELECT id, advertiser, advertiser_id FROM ad_creatives ORDER BY id")
      .all() as Array<{ id: string; advertiser: string; advertiser_id: string | null }>;
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get("cr-acme-1")?.advertiser_id).toBe(acmeId);
    expect(byId.get("cr-acme-2")?.advertiser_id).toBe(acmeId);
    expect(byId.get("cr-acme-3")?.advertiser_id).toBe(acmeId);
    expect(byId.get("cr-beta-1")?.advertiser_id).toBe(betaId);
    expect(byId.get("cr-beta-2")?.advertiser_id).toBe(betaId);
    expect(byId.get("cr-noname")?.advertiser_id).toBeNull();
    // 迁移后新增的旧文本素材保持 NULL（由报表文本归属覆盖，见报表组）。
    expect(byId.get("cr-legacy")?.advertiser_id).toBeNull();
    expect(byId.get("cr-testad")?.advertiser_id).toBeTruthy();
  });

  it("幂等：重跑回填段（去掉只执行一次的 ALTER），广告主与关联行数不变；重跑的 UPDATE 会把遗留的旧文本素材也挂上行", () => {
    const backfillOnly = migration028
      .split("\n")
      .filter((line) => !line.startsWith("ALTER TABLE"))
      .join("\n");
    db.exec(backfillOnly);
    const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    expect(n("SELECT COUNT(*) AS n FROM advertisers")).toBe(3);
    // 重跑前已挂 6 行；重跑的 UPDATE 按名把 cr-legacy（旧文本 Acme）也挂上行，共 7 行。
    expect(n("SELECT COUNT(*) AS n FROM ad_creatives WHERE advertiser_id IS NOT NULL")).toBe(7);
    expect(
      (db.prepare("SELECT advertiser_id FROM ad_creatives WHERE id = 'cr-legacy'").get() as { advertiser_id: string })
        .advertiser_id,
    ).toBe(acmeId);
    db.exec(backfillOnly);
    expect(n("SELECT COUNT(*) AS n FROM advertisers")).toBe(3);
    expect(n("SELECT COUNT(*) AS n FROM ad_creatives WHERE advertiser_id IS NOT NULL")).toBe(7);
  });
});

describe("G13：素材接口 advertiser_id（双写/自动关联）", () => {
  it("未登录 POST 401；未知 advertiser_id 400", async () => {
    const route = await import("@/app/api/admin/ads/creatives/route");
    cookieJar.clear();
    const unauth = await call(
      route.POST(json({ slot_id: "slot-a", title: "X", target_url: "https://example.com", advertiser_id: acmeId })),
    );
    expect(unauth.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    const bad = await call(
      route.POST(json({ slot_id: "slot-a", title: "X", target_url: "https://example.com", advertiser_id: "adv_nope" })),
    );
    expect(bad.status).toBe(400);
    expect(bad.body.error?.message).toMatch(/广告主不存在/);
  });

  it("传 advertiser_id：201，展示文本自动取广告主标准名", async () => {
    const route = await import("@/app/api/admin/ads/creatives/route");
    const created = await call(
      route.POST(
        json({ slot_id: "slot-a", title: "Acme 新素材", target_url: "https://example.com/new", advertiser_id: acmeId, advertiser: "随便写的旧名" }),
      ),
    );
    expect(created.status).toBe(201);
    const id = (created.body.data as { id: string }).id;
    const row = db.prepare("SELECT advertiser, advertiser_id FROM ad_creatives WHERE id = ?").get(id) as {
      advertiser: string;
      advertiser_id: string;
    };
    expect(row.advertiser_id).toBe(acmeId);
    expect(row.advertiser.toLowerCase()).toBe("acme");
  });

  it("只传文本：与已建广告主同名（大小写不限）自动关联并规范写法；全新名保持纯文本", async () => {
    const route = await import("@/app/api/admin/ads/creatives/route");
    const linked = await call(
      route.POST(json({ slot_id: "slot-a", title: "Beta 小写素材", target_url: "https://example.com/b", advertiser: "beta", status: "draft" })),
    );
    expect(linked.status).toBe(201);
    const lid = (linked.body.data as { id: string }).id;
    const lrow = db.prepare("SELECT advertiser, advertiser_id FROM ad_creatives WHERE id = ?").get(lid) as {
      advertiser: string;
      advertiser_id: string | null;
    };
    expect(lrow.advertiser_id).toBe(betaId);
    expect(lrow.advertiser).toBe("Beta");
    const plain = await call(
      route.POST(json({ slot_id: "slot-a", title: "Gamma 素材", target_url: "https://example.com/g", advertiser: "Gamma", status: "draft" })),
    );
    expect(plain.status).toBe(201);
    const gid = (plain.body.data as { id: string }).id;
    const grow = db.prepare("SELECT advertiser, advertiser_id FROM ad_creatives WHERE id = ?").get(gid) as {
      advertiser: string;
      advertiser_id: string | null;
    };
    expect(grow.advertiser).toBe("Gamma");
    expect(grow.advertiser_id).toBeNull();
  });

  it("列表返回解析后的广告主名与状态；PATCH 可换关联、传 null 解除关联", async () => {
    const route = await import("@/app/api/admin/ads/creatives/route");
    const list = await call(route.GET(req("/api/admin/ads/creatives?q=Acme%20A1")));
    expect(list.status).toBe(200);
    const item = (list.body.data?.items ?? [])[0] as Record<string, unknown>;
    expect(item.advertiser_name).toBeTruthy();
    expect(String(item.advertiser_name).toLowerCase()).toBe("acme");
    expect(item.advertiser_status).toBe("active");
    expect(item.advertiser_id).toBe(acmeId);
    const one = await import("@/app/api/admin/ads/creatives/[id]/route");
    const moved = await call(
      one.PATCH(json({ advertiser_id: betaId }), ctx({ id: "cr-acme-3" })),
    );
    expect(moved.status).toBe(200);
    expect((moved.body.data as Record<string, unknown>).advertiser_id).toBe(betaId);
    expect((moved.body.data as Record<string, unknown>).advertiser).toBe("Beta");
    const unlinked = await call(one.PATCH(json({ advertiser_id: null, advertiser: "自由文本" }), ctx({ id: "cr-acme-3" })));
    expect(unlinked.status).toBe(200);
    expect((unlinked.body.data as Record<string, unknown>).advertiser_id).toBeNull();
    expect((unlinked.body.data as Record<string, unknown>).advertiser).toBe("自由文本");
    // 恢复夹具：cr-acme-3 挂回 Acme（后续改名组计数以此为准）。
    const back = await call(one.PATCH(json({ advertiser_id: acmeId }), ctx({ id: "cr-acme-3" })));
    expect(back.status).toBe(200);
  });
});

describe("G13：停用联动投放（serveAd）", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  it("停用前 A 位投 Acme（优先级 10）；停用后投 Beta；素材 approved 状态不动；恢复后回到 Acme", async () => {
    const { serveAd } = await import("@/lib/ads");
    const before = await serveAd(d1, "A", { locale: "zh-CN", device: "desktop" });
    expect(before?.campaignId).toBe("camp-acme-a");
    const one = await import("@/app/api/admin/ads/advertisers/[id]/route");
    const suspended = await call(one.PATCH(json({ status: "suspended" }), ctx({ id: acmeId })));
    expect(suspended.status).toBe(200);
    // 名下已审核素材：cr-acme-1、cr-acme-2 与 cr-legacy（幂等组重跑回填后已挂行）；
    // 本文件前面新建的 Acme 素材是 draft，不计。
    expect((suspended.body.data as { suspended_creative_count: number }).suspended_creative_count).toBe(3);
    const during = await serveAd(d1, "A", { locale: "zh-CN", device: "desktop" });
    expect(during?.campaignId).toBe("camp-beta-a");
    const creative = db.prepare("SELECT status FROM ad_creatives WHERE id = 'cr-acme-1'").get() as { status: string };
    expect(creative.status).toBe("approved");
    const resumed = await call(one.PATCH(json({ status: "active" }), ctx({ id: acmeId })));
    expect(resumed.status).toBe(200);
    const after = await serveAd(d1, "A", { locale: "zh-CN", device: "desktop" });
    expect(after?.campaignId).toBe("camp-acme-a");
  });

  it("draft 广告主的素材不投放；旧文本素材（无 advertiser_id）仍可投放", async () => {
    const advRoute = await import("@/app/api/admin/ads/advertisers/route");
    const created = await call(
      advRoute.POST(json({ name: "Drafty", status: "draft", contact_email: "d@example.com" })),
    );
    expect(created.status).toBe(201);
    const draftId = (created.body.data as { id: string }).id;
    const crRoute = await import("@/app/api/admin/ads/creatives/route");
    const cr = await call(
      crRoute.POST(json({ slot_id: "slot-b", title: "Drafty 素材", target_url: "https://example.com/d", advertiser_id: draftId, status: "approved" })),
    );
    expect(cr.status).toBe(201);
    const crId = (cr.body.data as { id: string }).id;
    const campRoute = await import("@/app/api/admin/ads/campaigns/route");
    const camp = await call(
      campRoute.POST(json({ name: "Drafty 活动", slot_id: "slot-b", creative_id: crId, status: "active", priority: 99 })),
    );
    expect(camp.status).toBe(201);
    const campId = (camp.body.data as { id: string }).id;
    const { serveAd } = await import("@/lib/ads");
    const served = await serveAd(d1, "B", { locale: "zh-CN", device: "desktop" });
    // B 位有 Beta（优先级 10）与旧文本 Acme 活动（优先级 1）；draft 的 99 优先级活动须被跳过。
    expect(served?.campaignId).toBe("camp-beta-b");
    // 清理：删活动 → 删素材 → 删广告主（删广告主守卫见 CRUD 组，此处应放行）。
    const campOne = await import("@/app/api/admin/ads/campaigns/[id]/route");
    expect((await call(campOne.DELETE(req("", { method: "DELETE" }), ctx({ id: campId })))).status).toBe(200);
    const crOne = await import("@/app/api/admin/ads/creatives/[id]/route");
    expect((await call(crOne.DELETE(req("", { method: "DELETE" }), ctx({ id: crId })))).status).toBe(200);
    const advOne = await import("@/app/api/admin/ads/advertisers/[id]/route");
    expect((await call(advOne.DELETE(req("", { method: "DELETE" }), ctx({ id: draftId })))).status).toBe(200);
  });
});

describe("G13：按广告主聚合报表", () => {
  it("Acme：曝光 8（活动 4 + 已挂行旧活动 2 + 新插纯文本素材活动 2）、点击 1、三个活动、独立用户 8；Beta 不含 Acme 事件", async () => {
    // 旧文本归属夹具：直接插一行无 advertiser_id、文本为 Acme 的素材 + 活动 + 事件
    // （写接口会自动关联，故只能直接插库；幂等组已把旧 cr-legacy 挂上行，本行专测文本归属）。
    db.exec(`INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, advertiser_id, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at) VALUES
      ('cr-legacy2', 'slot-b', 'Acme', NULL, 'Acme 纯文本 2', '', '', '', 'https://example.com/legacy2', 'zh-CN', 'approved', 1, datetime('now'), datetime('now'));`);
    db.exec(`INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, created_by, created_at, updated_at) VALUES
      ('camp-legacy2', 'Acme 纯文本活动 2', 'slot-b', 'cr-legacy2', 'active', '2026-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z', 1, 1, 'all', '', '', 'test', datetime('now'), datetime('now'));`);
    db.exec(`INSERT OR IGNORE INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash, user_agent, locale, device, created_at) VALUES
      ('ev12', 'impression', 'camp-legacy2', 'B', 'dk-ev12', 'h8', '', '', '', '${DAY} 10:00:00'),
      ('ev13', 'impression', 'camp-legacy2', 'B', 'dk-ev13', 'h9', '', '', '', '${DAY} 10:00:00');`);
    const route = await import("@/app/api/admin/ads/advertisers/[id]/report/route");
    const acme = await call(route.GET(req(`/api/admin/ads/advertisers/${acmeId}/report?from=${DAY}&to=${DAY}`), ctx({ id: acmeId })));
    expect(acme.status).toBe(200);
    const data = acme.body.data as {
      advertiserName: string;
      totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null; campaigns: number };
      rows: Array<{ campaignId: string; impressions: number; clicks: number }>;
    };
    expect(data.totals).toEqual({ impressions: 8, clicks: 1, uniqueUsers: 8, ctr: 1 / 8, campaigns: 3 });
    expect(data.rows.map((r) => r.campaignId).sort()).toEqual(["camp-acme-a", "camp-legacy", "camp-legacy2"]);
    expect(data.rows.find((r) => r.campaignId === "camp-acme-a")).toMatchObject({ impressions: 4, clicks: 1 });
    expect(data.rows.find((r) => r.campaignId === "camp-legacy")).toMatchObject({ impressions: 2, clicks: 0 });
    expect(data.rows.find((r) => r.campaignId === "camp-legacy2")).toMatchObject({ impressions: 2, clicks: 0 });
    const beta = await call(route.GET(req(`/api/admin/ads/advertisers/${betaId}/report?from=${DAY}&to=${DAY}`), ctx({ id: betaId })));
    expect(beta.status).toBe(200);
    const bdata = beta.body.data as { totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null; campaigns: number } };
    expect(bdata.totals).toEqual({ impressions: 3, clicks: 1, uniqueUsers: 2, ctr: 1 / 3, campaigns: 2 });
    const missing = await call(route.GET(req("/api/admin/ads/advertisers/adv_nope/report"), ctx({ id: "adv_nope" })));
    expect(missing.status).toBe(404);
  });

  it("广告主列表附曝光/点击计数：Acme 8/1、Beta 3/1", async () => {
    const route = await import("@/app/api/admin/ads/advertisers/route");
    const list = await call(route.GET(req("/api/admin/ads/advertisers?limit=100")));
    expect(list.status).toBe(200);
    const items = list.body.data?.items ?? [];
    const acme = items.find((x) => x.id === acmeId) as Record<string, unknown>;
    const beta = items.find((x) => x.id === betaId) as Record<string, unknown>;
    expect(acme.impressions).toBe(8);
    expect(acme.clicks).toBe(1);
    expect(beta.impressions).toBe(3);
    expect(beta.clicks).toBe(1);
  });

  it("lib 层：未知广告主报表返回 null", async () => {
    const { getAdvertiserReport } = await import("@/lib/advertisers");
    expect(await getAdvertiserReport(d1, "adv_nope", {})).toBeNull();
  });
});

describe("G13：广告主 CRUD 守卫与改名一次生效", () => {
  it("新建：重名（大小写不限）409、邮箱格式错 400；空名 400", async () => {
    const route = await import("@/app/api/admin/ads/advertisers/route");
    expect((await call(route.POST(json({ name: "BETA" })))).status).toBe(409);
    expect((await call(route.POST(json({ name: "BadMail", contact_email: "not-an-email" })))).status).toBe(400);
    expect((await call(route.POST(json({ name: "   " })))).status).toBe(400);
    const created = await call(
      route.POST(json({ name: "Gamma", contact_name: "小明", contact_email: "gm@example.com", contact_im: "@gamma", notes: "结算月结" })),
    );
    expect(created.status).toBe(201);
    const row = db.prepare("SELECT contact_name, notes FROM advertisers WHERE name = 'Gamma'").get() as {
      contact_name: string;
      notes: string;
    };
    expect(row.contact_name).toBe("小明");
    expect(row.notes).toBe("结算月结");
  });

  it("改名一次生效：Acme 改 Acme Corp，关联素材与旧文本素材的展示名全改；改成已有的 Beta 409", async () => {
    const one = await import("@/app/api/admin/ads/advertisers/[id]/route");
    const before = db
      .prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE advertiser_id = ? OR (advertiser_id IS NULL AND advertiser = 'Acme')")
      .get(acmeId) as { n: number };
    const renamed = await call(one.PATCH(json({ name: "Acme Corp" }), ctx({ id: acmeId })));
    expect(renamed.status).toBe(200);
    expect((renamed.body.data as { renamed_creative_count: number }).renamed_creative_count).toBe(before.n);
    expect(before.n).toBeGreaterThanOrEqual(5);
    const rows = db
      .prepare("SELECT advertiser FROM ad_creatives WHERE advertiser_id = ? OR advertiser = 'Acme Corp' ORDER BY id")
      .all(acmeId) as Array<{ advertiser: string }>;
    expect(rows.length).toBe(before.n);
    expect(rows.every((r) => r.advertiser === "Acme Corp")).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE advertiser = 'Acme'").get()).toEqual({ n: 0 });
    const dup = await call(one.PATCH(json({ name: "Beta" }), ctx({ id: acmeId })));
    expect(dup.status).toBe(409);
    // 恢复原名（不影响后续断言；恢复本身也是一次改名同步）。
    const back = await call(one.PATCH(json({ name: "Acme" }), ctx({ id: acmeId })));
    expect(back.status).toBe(200);
  });

  it("删除守卫：有素材的 Beta 409；Gamma 先因纯文本素材被拒，删素材后可删；详情含名下素材摘要", async () => {
    const one = await import("@/app/api/admin/ads/advertisers/[id]/route");
    const blocked = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: betaId })));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error?.message).toMatch(/素材/);
    const detail = await call(one.GET(req(""), ctx({ id: betaId })));
    expect(detail.status).toBe(200);
    expect(((detail.body.data as Record<string, unknown>).creatives as unknown[]).length).toBeGreaterThanOrEqual(2);
    const gamma = db.prepare("SELECT id FROM advertisers WHERE name = 'Gamma'").get() as { id: string };
    // Gamma 有一行纯文本素材（素材组建的 Gamma 素材，未关联 id），删除同样被拦截。
    const gammaBlocked = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: gamma.id })));
    expect(gammaBlocked.status).toBe(409);
    const gammaCreative = db
      .prepare("SELECT id FROM ad_creatives WHERE advertiser = 'Gamma' AND advertiser_id IS NULL")
      .get() as { id: string };
    const crOne = await import("@/app/api/admin/ads/creatives/[id]/route");
    expect((await call(crOne.DELETE(req("", { method: "DELETE" }), ctx({ id: gammaCreative.id })))).status).toBe(200);
    const gone = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: gamma.id })));
    expect(gone.status).toBe(200);
    expect(db.prepare("SELECT COUNT(*) AS n FROM advertisers WHERE name = 'Gamma'").get()).toEqual({ n: 0 });
    const missing = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: "adv_nope" })));
    expect(missing.status).toBe(404);
  });

  it("审计：广告主创建/改名/删除、素材创建均有 audit_logs 行", () => {
    const rows = db
      .prepare("SELECT action, entity FROM audit_logs WHERE action LIKE 'advertiser%' OR action LIKE 'ad_creative%' ORDER BY created_at")
      .all() as Array<{ action: string; entity: string }>;
    const actions = rows.map((r) => r.action);
    expect(actions).toContain("advertiser.create");
    expect(actions).toContain("advertiser.update");
    expect(actions).toContain("advertiser.delete");
    expect(actions).toContain("ad_creative.create");
    expect(rows.filter((r) => r.action.startsWith("advertiser.")).every((r) => r.entity === "advertisers")).toBe(true);
  });
});
