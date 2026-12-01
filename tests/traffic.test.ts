/**
 * 流量统计 A 组用例（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：去重、防刷（500/日上限）、机器人过滤、聚合正确、无 D1 降级、
 * pageview 公开接口（DNT / 非法 path / 机器人）、后台接口未登录 401、
 * 登录后报表与 CSV 导出。只写 A 组相关的用例。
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

const DAY_A = "2026-11-20";
const DAY_B = "2026-11-21";
const AGG_A = "2026-11-22";
const AGG_B = "2026-11-23";

async function loginAsAdmin() {
  const setup = await import("@/app/api/admin/setup/route");
  const login = await import("@/app/api/admin/auth/login/route");
  const created = await call(setup.POST(json({ email: "traffic@test.local", display_name: "Traffic", password: "Test1234" })));
  expect([200, 201, 403]).toContain(created.status);
  cookieJar.clear();
  const good = await call(login.POST(json({ email: "traffic@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
}

describe("流量统计 A 组（数据层与接口）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-039-traffic-analytics-20261128.sql"), "utf8"));
    await loginAsAdmin();
  });

  it("去重：同一会话同一页一天只计一次 PV，不同页 / 不同会话分别计", async () => {
    const { recordTrafficEvent } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const base = {
      path: "/zh-CN",
      locale: "zh-CN",
      referrerHost: "",
      device: "desktop",
      browser: "chrome",
      country: "",
      sessionId: "dedup-s1",
      visitorHash: "vh1",
      eventDate: DAY_A,
    };
    const first = await recordTrafficEvent(d1, base);
    expect(first.counted).toBe(true);
    expect(first.deduped).toBe(false);
    const again = await recordTrafficEvent(d1, base);
    expect(again.counted).toBe(false);
    expect(again.deduped).toBe(true);
    const otherPage = await recordTrafficEvent(d1, { ...base, path: "/zh-CN/apps" });
    expect(otherPage.counted).toBe(true);
    const otherSession = await recordTrafficEvent(d1, { ...base, sessionId: "dedup-s2" });
    expect(otherSession.counted).toBe(true);
    const otherDay = await recordTrafficEvent(d1, { ...base, eventDate: DAY_B });
    expect(otherDay.counted).toBe(true);
  });

  it("防刷：同一 session 当日 500 条后返回 limited，不再入库", async () => {
    const { recordTrafficEvent } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    let last: { counted: boolean; deduped: boolean; limited?: boolean } = { counted: true, deduped: false, limited: false };
    for (let i = 0; i < 501; i++) {
      last = await recordTrafficEvent(d1, {
        path: `/cap/${i}`,
        locale: "",
        referrerHost: "",
        device: "desktop",
        browser: "chrome",
        country: "",
        sessionId: "cap-s1",
        visitorHash: `cap-vh-${i}`,
        eventDate: "2026-11-10",
      });
    }
    expect(last.counted).toBe(false);
    expect(last.limited).toBe(true);
    const row = await d1
      .prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE session_id = ? AND event_date = ?")
      .bind("cap-s1", "2026-11-10")
      .first<{ n: number }>();
    expect(row?.n).toBe(500);
  });

  it("机器人 UA 过滤与 UA 解析、path 归一化", async () => {
    const { isBotUserAgent, parseUserAgent, normalizePath, localeFromPath } = await import("@/lib/traffic");
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("HeadlessChrome/120.0")).toBe(true);
    expect(isBotUserAgent("curl/8.0")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36")).toBe(false);
    expect(isBotUserAgent("")).toBe(false);
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36")).toEqual({ device: "desktop", browser: "chrome" });
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toEqual({ device: "mobile", browser: "safari" });
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0")).toEqual({ device: "desktop", browser: "edge" });
    expect(parseUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0")).toEqual({ device: "desktop", browser: "firefox" });
    expect(normalizePath("/zh-CN/apps?utm_source=google&utm_medium=cpc&tab=cex")).toBe("/zh-CN/apps?tab=cex");
    expect(normalizePath("/en/?utm_campaign=x")).toBe("/en/");
    expect(normalizePath("https://evil.example/x")).toBeNull();
    expect(normalizePath("relative/path")).toBeNull();
    expect(normalizePath(`/${"a".repeat(600)}`)?.length).toBe(500);
    expect(localeFromPath("/zh-CN/apps")).toBe("zh-CN");
    expect(localeFromPath("/ar/explorer")).toBe("ar");
    expect(localeFromPath("/xx/apps")).toBe("");
    expect(localeFromPath("/")).toBe("");
  });

  it("访客哈希：同日同输入稳定、跨日不同", async () => {
    const { trafficVisitorHash } = await import("@/lib/traffic");
    const a = await trafficVisitorHash("1.2.3.4", "UA-1", DAY_A);
    const b = await trafficVisitorHash("1.2.3.4", "UA-1", DAY_A);
    const c = await trafficVisitorHash("1.2.3.4", "UA-1", DAY_B);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a.length).toBeGreaterThan(0);
  });

  it("聚合正确：按日序列补 0、汇总 UV 按区间去重、Top 页面排序", async () => {
    const { recordTrafficEvent, getTrafficStats } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const seed = async (sessionId: string, visitorHash: string, p: string, date: string) =>
      recordTrafficEvent(d1, {
        path: p,
        locale: "zh-CN",
        referrerHost: "google.com",
        device: "desktop",
        browser: "chrome",
        country: "CN",
        sessionId,
        visitorHash,
        eventDate: date,
      });
    // 同一访客两天各 1 次：按日 UV 各 1，区间汇总 UV 为 1（不能按日相加）。
    await seed("agg-s1", "agg-vh-1", "/zh-CN", AGG_A);
    await seed("agg-s1", "agg-vh-1", "/zh-CN", AGG_B);
    await seed("agg-s2", "agg-vh-2", "/zh-CN/apps", AGG_A);
    await seed("agg-s3", "agg-vh-3", "/zh-CN/apps", AGG_A);
    const stats = await getTrafficStats(d1, { from: AGG_A, to: AGG_B });
    expect(stats.daily).toHaveLength(2);
    expect(stats.daily[0]).toEqual({ date: AGG_A, pv: 3, uv: 3, sessions: 3 });
    expect(stats.daily[1]).toEqual({ date: AGG_B, pv: 1, uv: 1, sessions: 1 });
    expect(stats.summary).toEqual({ pv: 4, uv: 3, sessions: 3 });
    const topZh = stats.topPages.find((r) => r.path === "/zh-CN");
    expect(topZh?.pv).toBe(2);
    expect(stats.topPages[0].path).toBe("/zh-CN");
    expect(stats.referrers.find((r) => r.value === "google.com")?.pv).toBe(4);
    expect(stats.devices.find((r) => r.value === "desktop")?.pv).toBe(4);
    expect(stats.countries.find((r) => r.value === "CN")?.pv).toBe(4);
    expect(stats.locales.find((r) => r.value === "zh-CN")?.pv).toBe(4);
  });

  it("聚合降级：无 D1 与表不存在时返回空结果不抛错", async () => {
    const { getTrafficStats } = await import("@/lib/traffic");
    const empty = await getTrafficStats(null, { from: DAY_A, to: DAY_B });
    expect(empty.summary).toEqual({ pv: 0, uv: 0, sessions: 0 });
    expect(empty.daily).toHaveLength(2);
    expect(empty.topPages).toEqual([]);
    const fresh = new DatabaseSync(":memory:");
    const noTable = await getTrafficStats(makeD1(fresh), { from: DAY_A, to: DAY_B });
    expect(noTable.summary).toEqual({ pv: 0, uv: 0, sessions: 0 });
    expect(noTable.daily).toHaveLength(2);
  });

  it("无 D1 回落内存去重：同键只计一次，上限内可计", async () => {
    const { recordTrafficEvent } = await import("@/lib/traffic");
    const input = {
      path: "/mem-only",
      locale: "",
      referrerHost: "",
      device: "desktop",
      browser: "chrome",
      country: "",
      sessionId: "mem-s1",
      visitorHash: "mem-vh",
      eventDate: DAY_A,
    };
    const first = await recordTrafficEvent(null, input);
    expect(first).toMatchObject({ counted: true, recorded: "memory" });
    const again = await recordTrafficEvent(null, input);
    expect(again).toMatchObject({ counted: false, deduped: true, recorded: "memory" });
  });

  it("POST /api/track/pageview：DNT 跳过、非法 path 400、机器人不计、正常计一次且去重", async () => {
    const pageview = await import("@/app/api/track/pageview/route");
    const d1 = makeD1(db);
    const countRows = async () => {
      const row = await d1
        .prepare("SELECT COUNT(*) AS n FROM traffic_events WHERE path = ?")
        .bind("/zh-CN/pv-test")
        .first<{ n: number }>();
      return row?.n ?? 0;
    };
    const dnt = await call(
      pageview.POST(req("/api/track/pageview", { method: "POST", headers: { "Content-Type": "application/json", DNT: "1", "User-Agent": "UA" }, body: JSON.stringify({ path: "/zh-CN/pv-test", sessionId: "pv-s1" }) })),
    );
    expect(dnt.status).toBe(200);
    expect(dnt.body).toMatchObject({ ok: true, counted: false, dnt: true });
    expect(await countRows()).toBe(0);
    const bad = await call(pageview.POST(json({ path: "no-slash" })));
    expect(bad.status).toBe(400);
    const bot = await call(
      pageview.POST(req("/api/track/pageview", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Googlebot/2.1" }, body: JSON.stringify({ path: "/zh-CN/pv-test", sessionId: "pv-s1" }) })),
    );
    expect(bot.body).toMatchObject({ ok: true, counted: false, reason: "bot" });
    expect(await countRows()).toBe(0);
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
    const first = await call(
      pageview.POST(req("/api/track/pageview", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": ua, "cf-ipcountry": "us" }, body: JSON.stringify({ path: "/zh-CN/pv-test?utm_source=x&tab=1", referrer: "https://www.google.com/search?q=x", sessionId: "pv-s1" }) })),
    );
    expect(first.body).toMatchObject({ ok: true, counted: true, deduped: false, recorded: "d1" });
    expect(await countRows()).toBe(0); // utm 去掉后存的是 /zh-CN/pv-test?tab=1
    const stored = await d1
      .prepare("SELECT path, locale, referrer_host, device, browser, country FROM traffic_events WHERE session_id = ?")
      .bind("pv-s1")
      .first<{ path: string; locale: string; referrer_host: string; device: string; browser: string; country: string }>();
    expect(stored).toMatchObject({ path: "/zh-CN/pv-test?tab=1", locale: "zh-CN", referrer_host: "www.google.com", device: "desktop", browser: "chrome", country: "US" });
    const again = await call(
      pageview.POST(req("/api/track/pageview", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": ua }, body: JSON.stringify({ path: "/zh-CN/pv-test?tab=1", sessionId: "pv-s1" }) })),
    );
    expect(again.body).toMatchObject({ ok: true, counted: false, deduped: true });
  });

  it("GET /api/admin/traffic：未登录 401；登录后 200 且结构完整", async () => {
    const traffic = await import("@/app/api/admin/traffic/route");
    cookieJar.clear();
    const noAuth = await call(traffic.GET(req("/api/admin/traffic?range=7d")));
    expect(noAuth.status).toBe(401);
    await loginAsAdmin();
    const authed = await call(traffic.GET(req(`/api/admin/traffic?from=${AGG_A}&to=${AGG_B}`)));
    expect(authed.status).toBe(200);
    const data = (authed.body as { ok: boolean; data: Record<string, unknown> }).data;
    expect(data.summary).toEqual({ pv: 4, uv: 3, sessions: 3 });
    expect(Array.isArray(data.daily)).toBe(true);
    for (const k of ["topPages", "referrers", "devices", "browsers", "countries", "locales"]) {
      expect(Array.isArray(data[k])).toBe(true);
    }
  });

  it("GET /api/admin/traffic/export：未登录 401；登录后 CSV 含 BOM、两段结构与附件头", async () => {
    const exp = await import("@/app/api/admin/traffic/export/route");
    cookieJar.clear();
    const noAuth = await call(exp.GET(req(`/api/admin/traffic/export?from=${AGG_A}&to=${AGG_B}`)));
    expect(noAuth.status).toBe(401);
    await loginAsAdmin();
    // 注意：Response.text() 会按 UTF-8 解码规范剥掉 BOM，故用 arrayBuffer
    // 验 wire 上的 BOM 字节（EF BB BF），再用 ignoreBOM 解码验内容。
    const raw = await exp.GET(req(`/api/admin/traffic/export?from=${AGG_A}&to=${AGG_B}`));
    expect(raw.status).toBe(200);
    const bytes = new Uint8Array(await raw.arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain("date,pv,uv,sessions");
    expect(text).toContain(`${AGG_A},3,3,3`);
    expect(text).toContain("path,pv,uv");
    expect(text).toContain("/zh-CN,2,1");
    expect(raw.headers.get("content-disposition")).toContain("attachment");
    expect(raw.headers.get("content-disposition")).toContain(`traffic-${AGG_A}_to_${AGG_B}.csv`);
  });
});
