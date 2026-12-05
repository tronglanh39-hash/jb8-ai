/**
 * 广告报表服务端全表聚合实测（2026-12-02，数据修复 ②③⑥）：
 * vitest + node:sqlite 内存 D1 替身 + migration-026-test-ads.sql。
 * 背景：报表页此前在浏览器端对 limit=100 的活动列表求和，100 条以外的
 * 活动事件全被漏计（生产：总曝光 15 / 总点击 0，广告主行 14 / 2；插槽
 * 活动数 slots 页每位 37，报表页 A 19、B 18）。
 * 覆盖：/api/admin/ads/report 全表聚合——总数 = 各位之和、按位活动数 =
 * 广告位页服务端计数、超 100 条的旧活动事件计入总数、0 活动广告位列出、
 * 未登录 401；⑥ 流量页 desc 为“10 语言之一”。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getAdminDict } from "@/lib/admin-i18n";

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
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; total?: number };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

/** 直接插活动（绕过接口校验）：slotId 挂指定广告位，updatedAt 显式指定以控制新旧排序。 */
function addCampaigns(slotId: string, n: number, updatedAt: string, keyPrefix: string) {
  const stmt = db.prepare(
    "INSERT INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, max_impressions, max_clicks, freq_cap_per_day, created_by, created_at, updated_at) VALUES (?, ?, ?, 'cr-test-a', 'active', NULL, NULL, 0, 1, 'all', '', '', NULL, NULL, NULL, 'report-test', ?, ?)",
  );
  for (let i = 0; i < n; i++) {
    stmt.run(`camp-report-${keyPrefix}-${i}`, `报表测试活动 ${keyPrefix}-${i}`, slotId, updatedAt, updatedAt);
  }
}

/** 直接写 ad_events（每条独立 dedupe_key）。 */
function addEvents(campaignId: string, slotCode: string, type: "impression" | "click", n: number, keyPrefix: string) {
  const stmt = db.prepare(
    "INSERT INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash, user_agent, locale, device, created_at) VALUES (?, ?, ?, ?, ?, 'hash', '', '', '', '2026-12-01 12:00:00')",
  );
  for (let i = 0; i < n; i++) {
    stmt.run(`adev-report-${keyPrefix}-${i}`, type, campaignId, slotCode, `dedup-report-${keyPrefix}-${i}`);
  }
}

describe("广告报表服务端全表聚合（内存 D1 实测）", () => {
  beforeAll(async () => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
    // 0 活动广告位：报表应列出，活动/曝光/点击均为 0。
    db.exec(
      "INSERT INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at) VALUES ('slot-g', 'G', '报表测试空位', '', '[]', 'all', 1, datetime('now'), datetime('now'))",
    );
    // 超 100 条活动：A/B 各 36 条（较新），C 30 条（最旧，updated_at 2026-01-01，
    // 按 updated_at 倒序取前 100 时必有 C 的活动被排除——旧口径漏计的正是这些）。
    addCampaigns("slot-a", 36, "2026-12-01 12:00:00", "a");
    addCampaigns("slot-b", 36, "2026-12-01 12:00:00", "b");
    addCampaigns("slot-c", 30, "2026-01-01 00:00:00", "c");
    // 事件：C 的 30 条旧活动每条 1 次曝光（其中 5 条各再加 2 次点击），
    // A 的活动 10 次曝光 + 1 次点击，B 的活动 5 次曝光。
    for (let i = 0; i < 30; i++) addEvents(`camp-report-c-${i}`, "C", "impression", 1, `c-imp-${i}`);
    for (let i = 0; i < 5; i++) addEvents(`camp-report-c-${i}`, "C", "click", 2, `c-click-${i}`);
    for (let i = 0; i < 10; i++) addEvents(`camp-report-a-${i}`, "A", "impression", 1, `a-imp-${i}`);
    addEvents("camp-report-a-0", "A", "click", 1, "a-click-0");
    for (let i = 0; i < 5; i++) addEvents(`camp-report-b-${i}`, "B", "impression", 1, `b-imp-${i}`);
    // 后台接口鉴权：建号 + 登录（与 tests/admin-api.test.ts 同款流程）。
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.GET());
    const created = await call(
      setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("报表总数为全表聚合：等于 ad_events 全表计数，且多于旧口径前 100 条之和", async () => {
    const report = await import("@/app/api/admin/ads/report/route");
    const r = await call(report.GET());
    expect(r.status).toBe(200);
    const data = r.body.data as {
      totals: { impressions: number; clicks: number };
      bySlot: Array<{ slot: string; campaigns: number; impressions: number; clicks: number }>;
    };
    // 全表期望值直接从库里算（与接口同口径：事件 join 活动）。
    const full = db
      .prepare(
        "SELECT (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE e.event_type = 'impression') AS imp, (SELECT COUNT(*) FROM ad_events e JOIN ad_campaigns c ON c.id = e.campaign_id WHERE e.event_type = 'click') AS clk",
      )
      .get() as { imp: number; clk: number };
    expect(data.totals.impressions).toBe(full.imp);
    expect(data.totals.clicks).toBe(full.clk);
    // 旧口径（按 updated_at 倒序前 100 个活动求和）漏掉了 C 的旧活动事件。
    const oldTotal = db
      .prepare(
        "SELECT COUNT(*) AS n FROM ad_events e WHERE e.event_type = 'impression' AND e.campaign_id IN (SELECT id FROM ad_campaigns ORDER BY updated_at DESC LIMIT 100)",
      )
      .get() as { n: number };
    expect(oldTotal.n).toBeLessThan(full.imp);
    expect(data.totals.impressions).toBeGreaterThan(oldTotal.n);
    // 总数 = 各位之和。
    expect(data.bySlot.reduce((s, x) => s + x.impressions, 0)).toBe(data.totals.impressions);
    expect(data.bySlot.reduce((s, x) => s + x.clicks, 0)).toBe(data.totals.clicks);
  });

  it("按位活动数 = 广告位页服务端计数；0 活动广告位列出且全为 0", async () => {
    const report = await import("@/app/api/admin/ads/report/route");
    const r = await call(report.GET());
    const data = r.body.data as {
      totals: { impressions: number; clicks: number };
      bySlot: Array<{ slot: string; campaigns: number; impressions: number; clicks: number }>;
    };
    const slots = await import("@/app/api/admin/ads/slots/route");
    const s = await call(slots.GET(req("/api/admin/ads/slots?page=1&limit=100")));
    expect(s.status).toBe(200);
    const slotRows = (s.body.data as { items: Array<{ code: string; campaign_count: number }> }).items;
    for (const row of slotRows) {
      const bySlotRow = data.bySlot.find((x) => x.slot === row.code);
      expect(bySlotRow, `广告位 ${row.code} 应在报表中`).toBeDefined();
      expect(bySlotRow!.campaigns).toBe(row.campaign_count);
    }
    // 活动总数 = 各位活动数之和。
    const totalCamps = (db.prepare("SELECT COUNT(*) AS n FROM ad_campaigns").get() as { n: number }).n;
    expect(data.bySlot.reduce((sum, x) => sum + x.campaigns, 0)).toBe(totalCamps);
    // 空位 G：列出，活动/曝光/点击均为 0。
    const g = data.bySlot.find((x) => x.slot === "G");
    expect(g).toEqual({ slot: "G", campaigns: 0, impressions: 0, clicks: 0 });
  });

  it("未登录 401", async () => {
    cookieJar.clear();
    const report = await import("@/app/api/admin/ads/report/route");
    const r = await call(report.GET());
    expect(r.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
  });

  it("⑥ 流量页语言分布 desc 为 10 语言", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/admin/traffic/page.tsx"), "utf8");
    // 词典迁移（wave ⑤-K）后 desc 文案住在词典 traffic 分区、页面只走 t.localeDesc 接线：
    // 断言页面接线 + 词典 zh 值（同 admin-high4 修法，不改回页面硬编码中文）。
    expect(src).toContain("t.localeDesc");
    const zh = getAdminDict("zh").traffic;
    expect(zh.localeDesc).toContain("10 语言之一");
    expect(zh.localeDesc).not.toContain("9 语言之一");
  });
});
