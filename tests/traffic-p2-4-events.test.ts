/**
 * 流量统计 P2-4 互动事件用例（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：四类事件明细清洗（不存敏感参数 / 外链只记 host）、去重键、
 * 写入与去重、500/日防刷上限、/api/track/event 接口（400 / DNT / 机器人 /
 * 缺迁移 503 语义）、聚合时互动事件不计入 PV、后台报表含事件统计与明细、
 * beacon 纯逻辑（外链 host 提取、筛选参数解析、slug 提取、搜索页判定、
 * 上报器去重与节流）、CSV 含事件段。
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

const { db, cookieJar, makeD1 } = await import("./fake-d1");
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const text = await r.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    body = null;
  }
  return { status: r.status, body, text, headers: r.headers };
};

async function loginAsAdmin() {
  const setup = await import("@/app/api/admin/setup/route");
  const login = await import("@/app/api/admin/auth/login/route");
  const created = await call(setup.POST(json({ email: "p24@test.local", display_name: "P24", password: "Test1234" })));
  expect([200, 201, 403]).toContain(created.status);
  cookieJar.clear();
  const good = await call(login.POST(json({ email: "p24@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
}

const TODAY = new Date().toISOString().slice(0, 10);

describe("P2-4 互动事件（明细清洗）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-039-traffic-analytics-20261128.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-046-traffic-interaction-events-20261130.sql"), "utf8"));
    await loginAsAdmin();
  });

  it("search：查询词截断 100 字符，results 非整数置 null，空查询词非法", async () => {
    const { sanitizeInteractionDetail } = await import("@/lib/traffic");
    expect(JSON.parse(sanitizeInteractionDetail("search", { q: "  binance  ", results: 12 }) as string)).toEqual({
      q: "binance",
      results: 12,
    });
    expect(JSON.parse(sanitizeInteractionDetail("search", { q: "x".repeat(150), results: "12" }) as string)).toEqual({
      q: "x".repeat(100),
      results: null,
    });
    expect(sanitizeInteractionDetail("search", { q: "   " })).toBeNull();
    expect(sanitizeInteractionDetail("search", { q: "ok", results: -1 })).not.toBeNull();
    expect(JSON.parse(sanitizeInteractionDetail("search", { q: "ok", results: -1 }) as string).results).toBeNull();
  });

  it("filter：只收白名单键，token / password 等敏感键丢弃，全空非法", async () => {
    const { sanitizeInteractionDetail } = await import("@/lib/traffic");
    expect(
      JSON.parse(
        sanitizeInteractionDetail("filter", {
          params: { sort: "clicks", tag: "defi", token: "secret", password: "p", affiliate: "a1" },
        }) as string,
      ),
    ).toEqual({ params: { sort: "clicks", tag: "defi" } });
    expect(sanitizeInteractionDetail("filter", { params: { token: "secret" } })).toBeNull();
    expect(sanitizeInteractionDetail("filter", { params: {} })).toBeNull();
  });

  it("reward_expand：slug 须合法，奖励标识截断 80 字符", async () => {
    const { sanitizeInteractionDetail } = await import("@/lib/traffic");
    expect(
      JSON.parse(sanitizeInteractionDetail("reward_expand", { slug: "bybit", reward: "最高 5,100 USDT" }) as string),
    ).toEqual({ slug: "bybit", reward: "最高 5,100 USDT" });
    expect(sanitizeInteractionDetail("reward_expand", { slug: "Bybit!" })).toBeNull();
    expect(sanitizeInteractionDetail("reward_expand", { slug: "" })).toBeNull();
    const long = JSON.parse(
      sanitizeInteractionDetail("reward_expand", { slug: "okx", reward: "r".repeat(120) }) as string,
    ) as { reward: string };
    expect(long.reward).toHaveLength(80);
  });

  it("outbound_click：完整 URL 只留 host，路径与 Affiliate 参数不入库", async () => {
    const { sanitizeInteractionDetail, cleanHostname } = await import("@/lib/traffic");
    expect(
      JSON.parse(
        sanitizeInteractionDetail("outbound_click", {
          host: "https://www.binance.com/en/trade?ref=ABC123&token=zzz",
        }) as string,
      ),
    ).toEqual({ host: "www.binance.com" });
    expect(JSON.parse(sanitizeInteractionDetail("outbound_click", { host: "Example.COM:8080" }) as string)).toEqual({
      host: "example.com",
    });
    expect(sanitizeInteractionDetail("outbound_click", { host: "not a host!!" })).toBeNull();
    expect(sanitizeInteractionDetail("outbound_click", { host: "localhost" })).toBeNull();
    expect(cleanHostname("https://sub.example.co.uk/a/b?x=1")).toBe("sub.example.co.uk");
  });

  it("去重键：同一明细稳定、类型或明细不同则不同", async () => {
    const { interactionDedupeKey } = await import("@/lib/traffic");
    const a = interactionDedupeKey("s1", TODAY, "search", '{"q":"x","results":1}');
    expect(interactionDedupeKey("s1", TODAY, "search", '{"q":"x","results":1}')).toBe(a);
    expect(interactionDedupeKey("s1", TODAY, "search", '{"q":"y","results":1}')).not.toBe(a);
    expect(interactionDedupeKey("s1", TODAY, "filter", '{"q":"x","results":1}')).not.toBe(a);
  });
});

describe("P2-4 互动事件（写入、接口与聚合）", () => {
  beforeAll(async () => {
    // 同一内存库已由上一 describe 建表；此处只保证登录态。
    if (!cookieJar.get("jb8_admin_session")) await loginAsAdmin();
  });

  it("写入：首次计入、同一明细一天内去重、不同明细分别计", async () => {
    const { recordTrafficInteractionEvent } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const base = {
      path: "/zh-CN/search",
      locale: "zh-CN",
      referrerHost: "",
      device: "desktop",
      browser: "chrome",
      country: "",
      sessionId: "p24-sess-a",
      visitorHash: "vh-a",
      eventDate: TODAY,
    };
    const r1 = await recordTrafficInteractionEvent(d1, {
      ...base,
      eventType: "search",
      eventDetail: '{"q":"binance","results":3}',
    });
    expect(r1.counted).toBe(true);
    expect(r1.recorded).toBe("d1");
    const r2 = await recordTrafficInteractionEvent(d1, {
      ...base,
      eventType: "search",
      eventDetail: '{"q":"binance","results":3}',
    });
    expect(r2.counted).toBe(false);
    expect(r2.deduped).toBe(true);
    const r3 = await recordTrafficInteractionEvent(d1, {
      ...base,
      eventType: "search",
      eventDetail: '{"q":"okx","results":1}',
    });
    expect(r3.counted).toBe(true);
    const row = db
      .prepare("SELECT event_type, event_detail FROM traffic_events WHERE session_id = 'p24-sess-a' AND event_type = 'search' ORDER BY event_detail")
      .all() as Array<{ event_type: string; event_detail: string }>;
    expect(row).toHaveLength(2);
    expect(row[0]?.event_type).toBe("search");
  });

  it("500/日上限：同一 session 当日事件满 500 后 limited", async () => {
    const { recordTrafficInteractionEvent } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO traffic_events (id, event_date, path, locale, session_id, visitor_hash, dedupe_key) VALUES (?, ?, ?, '', 'p24-sess-limit', 'vh', ?)",
    );
    for (let i = 0; i < 500; i++) {
      insert.run(`tev_limit_${i}`, TODAY, `/zh-CN/limit-${i}`, `p24-sess-limit|${TODAY}|/zh-CN/limit-${i}`);
    }
    const r = await recordTrafficInteractionEvent(d1, {
      path: "/zh-CN/search",
      locale: "zh-CN",
      referrerHost: "",
      device: "desktop",
      browser: "chrome",
      country: "",
      sessionId: "p24-sess-limit",
      visitorHash: "vh",
      eventDate: TODAY,
      eventType: "search",
      eventDetail: '{"q":"x","results":null}',
    });
    expect(r.counted).toBe(false);
    expect(r.limited).toBe(true);
  });

  it("缺迁移 046 的旧库：写入报缺列错误（调用方应转 503，不静默丢弃）", async () => {
    const oldDb = new DatabaseSync(":memory:");
    oldDb.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-039-traffic-analytics-20261128.sql"), "utf8"));
    const { recordTrafficInteractionEvent } = await import("@/lib/traffic");
    const { isMissingColumnError } = await import("@/lib/d1");
    await expect(
      recordTrafficInteractionEvent(makeD1(oldDb), {
        path: "/zh-CN/search",
        locale: "zh-CN",
        referrerHost: "",
        device: "desktop",
        browser: "chrome",
        country: "",
        sessionId: "p24-sess-old",
        visitorHash: "vh",
        eventDate: TODAY,
        eventType: "search",
        eventDetail: '{"q":"x","results":null}',
      }),
    ).rejects.toThrow();
    try {
      await recordTrafficInteractionEvent(makeD1(oldDb), {
        path: "/zh-CN/search",
        locale: "zh-CN",
        referrerHost: "",
        device: "desktop",
        browser: "chrome",
        country: "",
        sessionId: "p24-sess-old",
        visitorHash: "vh",
        eventDate: TODAY,
        eventType: "search",
        eventDetail: '{"q":"x","results":null}',
      });
      expect.unreachable("应抛缺列错误");
    } catch (e) {
      expect(isMissingColumnError(e)).toBe(true);
    }
  });

  it("POST /api/track/event：四类事件均 200 计入；非法类型/明细 400；DNT 与机器人不入库", async () => {
    const route = await import("@/app/api/track/event/route");
    const base = { path: "/zh-CN/apps/cex", sessionId: "p24-sess-api" };
    for (const [type, detail] of [
      ["search", { q: "binance", results: 5 }],
      ["filter", { params: { sort: "clicks" } }],
      ["reward_expand", { slug: "bybit", reward: "最高 5,100 USDT" }],
      ["outbound_click", { host: "www.binance.com" }],
    ] as const) {
      const r = await call(route.POST(json({ ...base, type, detail })));
      expect(r.status).toBe(200);
      expect((r.body as { counted: boolean }).counted).toBe(true);
    }
    expect((await call(route.POST(json({ ...base, type: "pageview", detail: {} })))).status).toBe(400);
    expect((await call(route.POST(json({ ...base, type: "search", detail: { q: "  " } })))).status).toBe(400);
    expect((await call(route.POST(json({ ...base, type: "search", detail: { q: "x" }, path: "no-slash" })))).status).toBe(400);
    // DNT 与机器人走独立请求头构造
    const dntReq = new Request("http://localhost/api/track/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", dnt: "1" },
      body: JSON.stringify({ ...base, type: "search", detail: { q: "dnt2" } }),
    });
    const dntRes = await call(route.POST(dntReq));
    expect((dntRes.body as { counted: boolean }).counted).toBe(false);
    const botReq = new Request("http://localhost/api/track/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", "user-agent": "Googlebot/2.1" },
      body: JSON.stringify({ ...base, type: "search", detail: { q: "bot" } }),
    });
    const botRes = await call(route.POST(botReq));
    expect((botRes.body as { counted: boolean }).counted).toBe(false);
    const n = (
      db.prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE session_id = 'p24-sess-api' AND event_type <> 'pageview'").get() as { n: number }
    ).n;
    expect(n).toBe(4);
  });

  it("聚合：互动事件不计入 PV；报表含事件统计与最近明细；CSV 含事件段", async () => {
    const { getTrafficStats, trafficStatsToCsv } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const stats = await getTrafficStats(d1, { from: TODAY, to: TODAY });
    // 本文件前面写入的互动事件（sess-a 2 条 search + sess-api 4 条）均在今日
    const byType = new Map(stats.events.map((e) => [e.type, e.count]));
    expect((byType.get("search") ?? 0) >= 3).toBe(true);
    expect((byType.get("filter") ?? 0) >= 1).toBe(true);
    expect((byType.get("reward_expand") ?? 0) >= 1).toBe(true);
    expect((byType.get("outbound_click") ?? 0) >= 1).toBe(true);
    expect(stats.recentEvents.length).toBeGreaterThan(0);
    const searchRow = stats.recentEvents.find((e) => e.type === "search" && e.summary.includes("binance"));
    expect(searchRow?.summary).toMatch(/binance · \d+ 个结果/);
    // PV 只计 pageview 行：互动事件行数不应抬高今日 PV
    const pvRows = (
      db.prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE event_date = ? AND event_type = 'pageview'").get(TODAY) as { n: number }
    ).n;
    expect(stats.today.pv).toBe(pvRows);
    expect(trafficStatsToCsv(stats)).toContain("event_type,count");
    expect(trafficStatsToCsv(stats)).toContain("search,");
    // 后台报表接口同样返回事件统计
    const adminRoute = await import("@/app/api/admin/traffic/route");
    const res = await call(adminRoute.GET(req(`/api/admin/traffic?from=${TODAY}&to=${TODAY}`)));
    expect(res.status).toBe(200);
    const body = (res.body as { ok: boolean; data: { events: Array<{ type: string; count: number }>; recentEvents: unknown[] } }).data;
    expect(Array.isArray(body.events)).toBe(true);
    expect(body.events.some((e) => e.type === "search" && e.count >= 1)).toBe(true);
    expect(Array.isArray(body.recentEvents)).toBe(true);
  });

  it("旧库（仅 039）聚合不崩：PV 正常、事件统计为空", async () => {
    const oldDb = new DatabaseSync(":memory:");
    oldDb.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-039-traffic-analytics-20261128.sql"), "utf8"));
    oldDb
      .prepare("INSERT INTO traffic_events (id, event_date, path, locale, session_id, visitor_hash, dedupe_key) VALUES ('tev_old_1', ?, '/zh-CN', 'zh-CN', 's-old', 'vh', 's-old|d|/zh-CN')")
      .run(TODAY);
    const { getTrafficStats } = await import("@/lib/traffic");
    const stats = await getTrafficStats(makeD1(oldDb), { from: TODAY, to: TODAY });
    expect(stats.today.pv).toBe(1);
    expect(stats.events).toEqual([]);
    expect(stats.recentEvents).toEqual([]);
  });
});

describe("P2-4 beacon 纯逻辑（lib/traffic-beacon.ts）", () => {
  it("extractOutboundHost：外链取 host，同站/非 http/相对路径返回 null", async () => {
    const { extractOutboundHost } = await import("@/lib/traffic-beacon");
    expect(extractOutboundHost("https://www.binance.com/en?ref=ABC&x=1", "jb8-ai.tronglanh39.workers.dev")).toBe("www.binance.com");
    expect(extractOutboundHost("https://sub.example.co.uk:8080/a", "jb8-ai.tronglanh39.workers.dev")).toBe("sub.example.co.uk");
    expect(extractOutboundHost("https://jb8-ai.tronglanh39.workers.dev/zh-CN", "jb8-ai.tronglanh39.workers.dev")).toBeNull();
    expect(extractOutboundHost("/zh-CN/apps", "jb8-ai.tronglanh39.workers.dev")).toBeNull();
    expect(extractOutboundHost("mailto:a@b.com", "jb8-ai.tronglanh39.workers.dev")).toBeNull();
    expect(extractOutboundHost("javascript:void(0)", "jb8-ai.tronglanh39.workers.dev")).toBeNull();
  });

  it("parseFilterParamsFromHref：只认 sort/sub/tag/compare，q 单独出现不算筛选", async () => {
    const { parseFilterParamsFromHref } = await import("@/lib/traffic-beacon");
    expect(parseFilterParamsFromHref("/zh-CN/apps/cex?sort=clicks&tag=defi")).toEqual({ sort: "clicks", tag: "defi" });
    expect(parseFilterParamsFromHref("/zh-CN/apps/cex?sub=spot")).toEqual({ sub: "spot" });
    expect(parseFilterParamsFromHref("/zh-CN/search?q=binance")).toBeNull();
    expect(parseFilterParamsFromHref("/zh-CN/apps")).toBeNull();
    expect(parseFilterParamsFromHref("https://other.com/?sort=clicks")).toEqual({ sort: "clicks" });
  });

  it("platformSlugFromPath：提取 /platform/<slug>，非法返回 null", async () => {
    const { platformSlugFromPath } = await import("@/lib/traffic-beacon");
    expect(platformSlugFromPath("/zh-CN/platform/bybit")).toBe("bybit");
    expect(platformSlugFromPath("/en/platform/bc-game?tab=rewards")).toBe("bc-game");
    expect(platformSlugFromPath("https://x.com/zh-CN/platform/okx")).toBe("okx");
    expect(platformSlugFromPath("/zh-CN/apps/cex")).toBeNull();
    expect(platformSlugFromPath("/zh-CN/platform/Bad_Slug!")).toBeNull();
  });

  it("searchQueryFromLocation：仅搜索结果页识别 q，浏览器查询结果数由调用方定", async () => {
    const { searchQueryFromLocation } = await import("@/lib/traffic-beacon");
    expect(searchQueryFromLocation("/zh-CN/search", "?q=binance")).toEqual({ q: "binance", isSiteSearch: true });
    expect(searchQueryFromLocation("/en/explorer/result", "?q=0xabc&chain=ethereum")).toEqual({
      q: "0xabc",
      isSiteSearch: false,
    });
    expect(searchQueryFromLocation("/zh-CN/search", "")).toBeNull();
    expect(searchQueryFromLocation("/zh-CN/apps", "?q=binance")).toBeNull();
    expect(searchQueryFromLocation("/zh-CN/search", "?q=%20%20")).toBeNull();
  });

  it("createInteractionReporter：同一签名 5s 内去重、300ms 节流、DNT 与后台跳过、sendBeacon 失败回落 fetch", async () => {
    const { createInteractionReporter, TRAFFIC_INTERACTION_MIN_INTERVAL_MS } = await import("@/lib/traffic-beacon");
    let now = 10000;
    const sendBeacon = vi.fn<(url: string, body: string) => boolean>().mockReturnValue(true);
    const fetchFn = vi.fn(async () => ({}));
    const r = createInteractionReporter({ sendBeacon, fetchFn, now: () => now });
    const base = { type: "search" as const, path: "/zh-CN/search", sessionId: "s1", dnt: false };
    expect(r.report({ ...base, detail: { q: "a", results: 1 } }).sent).toBe(true);
    expect(r.report({ ...base, detail: { q: "a", results: 1 } })).toEqual({ sent: false, reason: "duplicate" });
    now += TRAFFIC_INTERACTION_MIN_INTERVAL_MS;
    expect(r.report({ ...base, detail: { q: "b", results: 1 } }).sent).toBe(true);
    now += 1;
    expect(r.report({ ...base, detail: { q: "c", results: 1 } })).toEqual({ sent: false, reason: "throttled" });
    expect(r.report({ ...base, dnt: true, detail: { q: "d", results: 1 } })).toEqual({ sent: false, reason: "dnt" });
    expect(r.report({ ...base, path: "/admin/traffic", detail: { q: "e", results: 1 } })).toEqual({
      sent: false,
      reason: "admin",
    });
    expect(sendBeacon).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(sendBeacon.mock.calls[0]?.[1]))).toEqual({
      type: "search",
      path: "/zh-CN/search",
      sessionId: "s1",
      detail: { q: "a", results: 1 },
    });
    // sendBeacon 失败回落 fetch
    const sendBeaconFail = vi.fn(() => false);
    const fetchFn2 = vi.fn<(url: string, init: unknown) => Promise<unknown>>(async () => ({}));
    const now2 = 20000;
    const r2 = createInteractionReporter({ sendBeacon: sendBeaconFail, fetchFn: fetchFn2, now: () => now2 });
    expect(r2.report({ ...base, detail: { q: "z", results: 0 } }).sent).toBe(true);
    expect(fetchFn2).toHaveBeenCalledTimes(1);
    expect(String(fetchFn2.mock.calls[0]?.[0])).toBe("/api/track/event");
  });
});
