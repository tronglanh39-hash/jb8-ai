/**
 * 横幅 locale 小修定向测试（locale-banner lane）：
 * GET /api/community/banner 优先用 ?locale=（须为 10 语种之一），非法或缺省回退
 * Accept-Language；POST 事件带 body.locale，非法或缺省回退 Accept-Language；
 * 事件归属的活动须与展示时用的 locale 一致。
 * 用法与 tests/community.test.ts 同款（fake-d1 内存库）。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { setAdsEnabled } from "@/lib/ads";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");
const route = await import("@/app/api/community/banner/route");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const data = (b: Record<string, unknown>) => b.data as Record<string, unknown>;

beforeAll(() => {
  db.exec(`INSERT OR IGNORE INTO ad_slots (id, code, name, active) VALUES ('slot-banner', 'COMMUNITY_BANNER', '社区横幅', 1)`);
  db.exec(`INSERT OR IGNORE INTO ad_creatives (id, slot_id, title, body, image_url, target_url, locale, status) VALUES
    ('cr-zh', 'slot-banner', '横幅中文', '', '', 'https://example.test/zh', 'zh-CN', 'approved'),
    ('cr-en', 'slot-banner', 'Banner EN', '', '', 'https://example.test/en', 'en', 'approved')`);
  db.exec(`INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, locale, priority, weight, created_at) VALUES
    ('camp-zh', 'zh 活动', 'slot-banner', 'cr-zh', 'active', 'zh-CN', 0, 1, '2026-12-01T00:00:00.000Z'),
    ('camp-en', 'en campaign', 'slot-banner', 'cr-en', 'active', 'en', 0, 1, '2026-12-01T00:00:00.000Z')`);
});

describe("community banner locale", () => {
  // 广告总开关默认关闭（2026-12-03 用户令）：locale 逻辑测试须开开关，否则
  // getCommunityBanner 直接返回 null；每个用例后关回默认。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));

  it("GET ?locale=en 优先于 Accept-Language zh-CN", async () => {
    const { body } = await call(
      route.GET(req("/api/community/banner?locale=en", { headers: { "accept-language": "zh-CN" } })),
    );
    expect((data(body).banner as { title: string }).title).toBe("Banner EN");
  });

  it("GET ?locale=xx 非法时回退 Accept-Language", async () => {
    const { body } = await call(
      route.GET(req("/api/community/banner?locale=xx", { headers: { "accept-language": "en-US" } })),
    );
    expect((data(body).banner as { title: string }).title).toBe("Banner EN");
  });

  it("GET 无参数时按 Accept-Language 取活动", async () => {
    const { body } = await call(
      route.GET(req("/api/community/banner", { headers: { "accept-language": "zh-CN" } })),
    );
    expect((data(body).banner as { title: string }).title).toBe("横幅中文");
  });

  it("POST body.locale=zh-CN 归属中文活动（与浏览器语言 en 不同）", async () => {
    const { body } = await call(
      route.POST(
        req("/api/community/banner", {
          method: "POST",
          headers: { "Content-Type": "application/json", "accept-language": "en-US", "cf-connecting-ip": "1.1.1.1" },
          body: JSON.stringify({ type: "impression", locale: "zh-CN" }),
        }),
      ),
    );
    expect(data(body).recorded).toBe(true);
    const row = db.prepare("SELECT campaign_id FROM ad_events WHERE event_type = 'impression'").get() as { campaign_id: string };
    expect(row.campaign_id).toBe("camp-zh");
  });

  it("POST 无 locale 时回退 Accept-Language 归属英文活动", async () => {
    const { body } = await call(
      route.POST(
        req("/api/community/banner", {
          method: "POST",
          headers: { "Content-Type": "application/json", "accept-language": "en-US", "cf-connecting-ip": "2.2.2.2" },
          body: JSON.stringify({ type: "click" }),
        }),
      ),
    );
    expect(data(body).recorded).toBe(true);
    const row = db.prepare("SELECT campaign_id FROM ad_events WHERE event_type = 'click'").get() as { campaign_id: string };
    expect(row.campaign_id).toBe("camp-en");
  });

  it("POST body.locale=xx 非法时回退 Accept-Language", async () => {
    const { body } = await call(
      route.POST(
        req("/api/community/banner", {
          method: "POST",
          headers: { "Content-Type": "application/json", "accept-language": "zh-CN", "cf-connecting-ip": "3.3.3.3" },
          body: JSON.stringify({ type: "click", locale: "xx" }),
        }),
      ),
    );
    expect(data(body).recorded).toBe(true);
    // 归属中文活动的 click 应为 1 行（上一项 click 归属英文活动）
    const zh = db
      .prepare("SELECT COUNT(*) AS n FROM ad_events WHERE event_type = 'click' AND campaign_id = 'camp-zh'")
      .get() as { n: number };
    expect(zh.n).toBe(1);
    const count = db.prepare("SELECT COUNT(*) AS n FROM ad_events WHERE event_type = 'click'").get() as { n: number };
    expect(count.n).toBe(2);
  });
});

describe("广告总开关关闭时社区横幅不投放（2026-12-03 用户令，补漏缺口①）", () => {
  // 每个用例后关回默认，避免开关状态漏到别的用例。
  afterEach(() => setAdsEnabled(false));

  it("默认关闭：库里有 active 横幅活动，GET 仍返回 banner: null", async () => {
    setAdsEnabled(false);
    const { body } = await call(
      route.GET(req("/api/community/banner?locale=zh-CN", { headers: { "accept-language": "zh-CN" } })),
    );
    expect(data(body).banner).toBeNull();
  });

  it("开关打开时正常返回横幅；关回后再次为 null（开关可逆）", async () => {
    setAdsEnabled(true);
    const { body: onBody } = await call(
      route.GET(req("/api/community/banner?locale=zh-CN", { headers: { "accept-language": "zh-CN" } })),
    );
    expect((data(onBody).banner as { title: string }).title).toBe("横幅中文");
    setAdsEnabled(false);
    const { body: offBody } = await call(
      route.GET(req("/api/community/banner?locale=zh-CN", { headers: { "accept-language": "zh-CN" } })),
    );
    expect(data(offBody).banner).toBeNull();
  });

  it("开关关闭时 POST 事件不归属（无横幅可归属，recorded: false）", async () => {
    setAdsEnabled(false);
    const { body } = await call(
      route.POST(
        req("/api/community/banner", {
          method: "POST",
          headers: { "Content-Type": "application/json", "accept-language": "zh-CN", "cf-connecting-ip": "9.9.9.9" },
          body: JSON.stringify({ type: "impression", locale: "zh-CN" }),
        }),
      ),
    );
    expect(data(body).recorded).toBe(false);
  });
});
