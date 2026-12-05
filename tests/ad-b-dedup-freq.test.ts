/**
 * AD-B 单元测试（2026-11-30）：serveAd 去重 + 每日频次校验。
 * vitest + node:sqlite 内存 D1 替身 + migration-026-test-ads.sql。
 * 覆盖：
 *  - NULL 上限 = 未设置、默认不限频（freq_cap_per_day / max_impressions /
 *    max_clicks 全库 NULL 时大量曝光后仍投放；serveAd 回传 freqCapPerDay null）；
 *  - 频次上限生效：当日曝光达 cap 即停投，调高 cap / 改回 NULL 即恢复，
 *    且后台 PATCH 后前台 serveAd 立即反映（实时生效，无需重新部署）；
 *  - 昨日曝光不计入当日频次；
 *  - 跨插槽去重：excludeCreativeIds 跳过该创意、取次优；同一页面同一
 *    创意只出现一次（getAdForSlot：先渲染的插槽优先，后续插槽取次优；
 *    同一插槽重复取数不互相排除，浏览器详情页 hasAdA 预检 + AdSlot
 *    二次取数仍取到同一创意）。请求级自动登记用 React cache() 实现，
 *    vitest 无请求上下文故自动登记本身不在本文件断言（显式排除验收
 *    同一条去重链路），须在预发布环境端到端验证；
 *  - 后台活动接口返回三项上限字段（NULL 时前端表格显“未设置”）。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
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
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

const utcDayStr = (d: Date) => d.toISOString().slice(0, 10);
const today = () => utcDayStr(new Date());
const yesterday = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return utcDayStr(d);
};

/** 直接写 ad_events（绕过 dedupe_key 去重逻辑，每条用独立 key）。 */
function addImpressions(campaignId: string, slotCode: string, n: number, day: string, keyPrefix: string) {
  const stmt = db.prepare(
    "INSERT INTO ad_events (id, event_type, campaign_id, slot_code, dedupe_key, ip_hash, user_agent, locale, device, created_at) VALUES (?, 'impression', ?, ?, ?, 'hash', '', '', '', ?)",
  );
  for (let i = 0; i < n; i++) {
    stmt.run(`adev-${keyPrefix}-${i}`, campaignId, slotCode, `dedup-${keyPrefix}-${i}`, `${day} 12:00:00`);
  }
}

describe("AD-B：serveAd 去重 + 每日频次校验（内存 D1 实测）", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  beforeAll(async () => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
    // 跨插槽去重场景：E 位再挂一条高优先级活动，复用 B 位创意 cr-test-b
    //（模拟同一创意被配到两个插槽；后台 API 会拒绝跨位素材，此处直接插库）。
    db.exec(
      `INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, max_impressions, max_clicks, freq_cap_per_day, created_by, created_at, updated_at)
       VALUES ('camp-dedup-e', 'AD-B 去重测试：E 位复用 B 创意', 'slot-e', 'cr-test-b', 'active', '2026-11-27T00:00:00.000Z', '2027-05-28T23:59:59.000Z', 20, 1, 'all', '', '', NULL, NULL, NULL, 'ad-b-test', datetime('now'), datetime('now'))`,
    );
    // 后台活动接口鉴权：建号 + 登录（与 tests/admin-api.test.ts 同款流程）。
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

  it("NULL 上限 = 未设置、默认不限频：5 次当日曝光后 B 位仍投放，freqCapPerDay 为 null", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    addImpressions("camp-test-b", "B", 5, today(), "b-null-cap");
    const ad = await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" });
    expect(ad).not.toBeNull();
    expect(ad!.creativeId).toBe("cr-test-b");
    expect(ad!.freqCapPerDay).toBeNull();
    expect(ad!.source).toBe("d1");
    // max_impressions / max_clicks 同为 NULL 时也不限（5 次曝光不触发停投）。
    const row = db
      .prepare("SELECT max_impressions, max_clicks, freq_cap_per_day FROM ad_campaigns WHERE id = 'camp-test-b'")
      .get() as { max_impressions: number | null; max_clicks: number | null; freq_cap_per_day: number | null };
    expect(row.max_impressions).toBeNull();
    expect(row.max_clicks).toBeNull();
    expect(row.freq_cap_per_day).toBeNull();
  });

  it("后台频次改动前台实时生效：PATCH 设 cap=2 即停投（已 5 次曝光），改回 NULL 即恢复", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const patch = await import("@/app/api/admin/ads/campaigns/[id]/route");
    const list = await import("@/app/api/admin/ads/campaigns/route");

    // 后台列表返回三项上限字段；NULL 时前端据此显“未设置”。
    const before = await call(list.GET(req("/api/admin/ads/campaigns?page=1&limit=100")));
    expect(before.status).toBe(200);
    const bRow = (before.body.data!.items as Array<Record<string, unknown>>).find((c) => c.id === "camp-test-b");
    expect(bRow).toBeDefined();
    expect(bRow!.freq_cap_per_day).toBeNull();
    expect(bRow!.max_impressions).toBeNull();
    expect(bRow!.max_clicks).toBeNull();

    // cap=2 < 已有 5 次当日曝光 → 立即停投，无需重新部署。
    const capped = await call(
      patch.PATCH(json({ freq_cap_per_day: 2 }, "PATCH"), ctx({ id: "camp-test-b" })),
    );
    expect(capped.status).toBe(200);
    expect(await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" })).toBeNull();

    // 调高到 6 > 5 次曝光 → 恢复投放。
    const raised = await call(
      patch.PATCH(json({ freq_cap_per_day: 6 }, "PATCH"), ctx({ id: "camp-test-b" })),
    );
    expect(raised.status).toBe(200);
    const back = await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" });
    expect(back).not.toBeNull();
    expect(back!.freqCapPerDay).toBe(6);

    // 改回 NULL（未设置）→ 默认不限频，恢复投放；恢复现场，不影响后续测试。
    const cleared = await call(
      patch.PATCH(json({ freq_cap_per_day: null }, "PATCH"), ctx({ id: "camp-test-b" })),
    );
    expect(cleared.status).toBe(200);
    expect(await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" })).not.toBeNull();
  });

  it("昨日曝光不计入当日频次：cap=1 时 1 次昨日曝光仍投放，再补 1 次当日曝光即停投", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    db.exec("UPDATE ad_campaigns SET freq_cap_per_day = 1 WHERE id = 'camp-test-c'");
    addImpressions("camp-test-c", "C", 1, yesterday(), "c-yesterday");
    expect(await serveAd(d1 as never, "C", { locale: "zh-CN", device: "desktop" })).not.toBeNull();
    addImpressions("camp-test-c", "C", 1, today(), "c-today");
    expect(await serveAd(d1 as never, "C", { locale: "zh-CN", device: "desktop" })).toBeNull();
    db.exec("UPDATE ad_campaigns SET freq_cap_per_day = NULL WHERE id = 'camp-test-c'");
    expect(await serveAd(d1 as never, "C", { locale: "zh-CN", device: "desktop" })).not.toBeNull();
  });

  it("跨插槽去重（serveAd excludeCreativeIds）：排除的创意跳过、取次优", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    // E 位：高优先级活动复用 cr-test-b；不排除时取它。
    const first = await serveAd(d1 as never, "E", { locale: "zh-CN", device: "mobile" });
    expect(first).not.toBeNull();
    expect(first!.creativeId).toBe("cr-test-b");
    expect(first!.campaignId).toBe("camp-dedup-e");
    // 排除 cr-test-b 后取次优 cr-test-e。
    const next = await serveAd(d1 as never, "E", {
      locale: "zh-CN",
      device: "mobile",
      excludeCreativeIds: ["cr-test-b"],
    });
    expect(next).not.toBeNull();
    expect(next!.creativeId).toBe("cr-test-e");
    // B 位只有一个创意，排除后无投放（调用方隐藏容器，不留空白）。
    expect(
      await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop", excludeCreativeIds: ["cr-test-b"] }),
    ).toBeNull();
  });

  it("同一页面同一创意只出现一次（getAdForSlot）：显式排除先渲染插槽的创意后取次优", async () => {
    const { getAdForSlot } = await import("@/lib/content");
    // 先渲染的插槽（B）取到 cr-test-b；后续插槽（E）把该创意加入排除列表后取次优。
    // 注：请求级登记表用 React cache() 实现，只在 RSC 请求上下文内共享；
    // vitest 无请求上下文（cache() 每次调用返回独立实例），故此处用显式
    // excludeCreativeIds 验收同一条去重链路；跨插槽自动登记须在预发布
    // 环境用“同一页两个插槽共用一个创意”验证（见包验收说明）。
    const b = await getAdForSlot("B", "zh-CN");
    expect(b).not.toBeNull();
    expect(b!.id).toBe("cr-test-b");
    const e = await getAdForSlot("E", "zh-CN", { excludeCreativeIds: [b!.id] });
    expect(e).not.toBeNull();
    expect(e!.id).toBe("cr-test-e");
    // 同一插槽重复取数不互相排除（浏览器详情页 hasAdA 预检 + AdSlot 二次取数）。
    const bAgain = await getAdForSlot("B", "zh-CN");
    expect(bAgain).not.toBeNull();
    expect(bAgain!.id).toBe("cr-test-b");
  });
});
