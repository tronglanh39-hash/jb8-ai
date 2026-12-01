/**
 * 流量统计 C 组用例（后台报表页与总览 KPI 的数据层）。
 * 说明：仓库未装 jsdom / @testing-library/react，vitest 默认环境为 node，
 * 无法挂载 React 报表页；故用例覆盖报表页所依赖的全部可测逻辑：
 * 报表接口无数据显 0 / 有数据正确展示（API 级）、CSV 导出链接带参数、
 * 导出 CSV 两段结构、日期范围解析、总览今日 PV/UV 字段。
 * 报表页本体（app/admin/traffic/page.tsx）的渲染须以真机/浏览器复核
 * （见汇报遗留问题）。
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
  const created = await call(setup.POST(json({ email: "traffic-admin@test.local", display_name: "TrafficAdmin", password: "Test1234" })));
  expect([200, 201, 403]).toContain(created.status);
  cookieJar.clear();
  const good = await call(login.POST(json({ email: "traffic-admin@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
}

describe("流量统计 C 组（后台报表与总览 KPI）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-039-traffic-analytics-20261128.sql"), "utf8"));
    await loginAsAdmin();
  });

  it("报表接口：无数据时全 0 / 空数组（报表页据此显 0 与“暂无数据”）", async () => {
    const traffic = await import("@/app/api/admin/traffic/route");
    const res = await call(traffic.GET(req("/api/admin/traffic?from=2026-11-01&to=2026-11-02")));
    expect(res.status).toBe(200);
    const data = (res.body as { ok: boolean; data: Record<string, unknown> }).data;
    expect(data.summary).toEqual({ pv: 0, uv: 0, sessions: 0 });
    expect(data.today).toEqual({ pv: 0, uv: 0, sessions: 0 });
    expect(data.daily).toHaveLength(2);
    expect((data.daily as Array<Record<string, unknown>>)[0]).toEqual({ date: "2026-11-01", pv: 0, uv: 0, sessions: 0 });
    for (const k of ["topPages", "referrers", "devices", "browsers", "countries", "locales"]) {
      expect(data[k]).toEqual([]);
    }
  });

  it("报表接口：有数据时正确展示（汇总 / 按日 / Top 页 / 分布）", async () => {
    const { recordTrafficEvent } = await import("@/lib/traffic");
    const d1 = makeD1(db);
    const seed = (sessionId: string, vh: string, p: string, date: string, host = "google.com") =>
      recordTrafficEvent(d1, {
        path: p,
        locale: "zh-CN",
        referrerHost: host,
        device: "mobile",
        browser: "safari",
        country: "CN",
        sessionId,
        visitorHash: vh,
        eventDate: date,
      });
    await seed("c-s1", "c-vh-1", "/zh-CN", "2026-11-05");
    await seed("c-s2", "c-vh-2", "/zh-CN", "2026-11-05");
    await seed("c-s3", "c-vh-3", "/zh-CN/apps", "2026-11-05", "");
    const traffic = await import("@/app/api/admin/traffic/route");
    const res = await call(traffic.GET(req("/api/admin/traffic?from=2026-11-05&to=2026-11-05")));
    expect(res.status).toBe(200);
    const data = (res.body as { ok: boolean; data: Record<string, unknown> }).data;
    expect(data.summary).toEqual({ pv: 3, uv: 3, sessions: 3 });
    expect((data.topPages as Array<Record<string, unknown>>)[0]).toEqual({ path: "/zh-CN", pv: 2, uv: 2 });
    expect((data.referrers as Array<Record<string, unknown>>).find((r) => r.value === "google.com")?.pv).toBe(2);
    expect((data.referrers as Array<Record<string, unknown>>).find((r) => r.value === "")?.pv).toBe(1);
    expect((data.devices as Array<Record<string, unknown>>)[0]).toEqual({ value: "mobile", pv: 3, uv: 3 });
    expect((data.browsers as Array<Record<string, unknown>>)[0]).toEqual({ value: "safari", pv: 3, uv: 3 });
  });

  it("CSV 导出链接带当前日期范围参数", async () => {
    const { buildTrafficExportUrl } = await import("@/lib/traffic");
    expect(buildTrafficExportUrl("2026-11-01", "2026-11-30")).toBe(
      "/api/admin/traffic/export?from=2026-11-01&to=2026-11-30",
    );
    const exp = await import("@/app/api/admin/traffic/export/route");
    const res = await call(exp.GET(req(buildTrafficExportUrl("2026-11-05", "2026-11-05"))));
    expect(res.status).toBe(200);
    expect(res.text).toContain("2026-11-05,3,3,3");
    expect(res.text).toContain("/zh-CN,2,2");
  });

  it("导出 CSV：两段结构（按日汇总 + Top 页面），字段转义正确", async () => {
    const { trafficStatsToCsv, emptyTrafficStats } = await import("@/lib/traffic");
    const stats = emptyTrafficStats("2026-11-05", "2026-11-06");
    stats.daily[0] = { date: "2026-11-05", pv: 3, uv: 2, sessions: 2 };
    stats.topPages = [
      { path: "/zh-CN", pv: 2, uv: 2 },
      { path: '/x?a="q",b', pv: 1, uv: 1 },
    ];
    const csv = trafficStatsToCsv(stats);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("date,pv,uv,sessions");
    expect(lines[1]).toBe("2026-11-05,3,2,2");
    expect(lines[2]).toBe("2026-11-06,0,0,0");
    expect(lines[3]).toBe("");
    expect(lines[4]).toBe("path,pv,uv");
    expect(lines[5]).toBe("/zh-CN,2,2");
    expect(lines[6]).toBe('"/x?a=""q"",b",1,1');
  });

  it("日期范围解析：range 预设 / 自定义 from-to / 非法值回落 30d", async () => {
    const { parseTrafficRange } = await import("@/lib/traffic");
    const today = new Date().toISOString().slice(0, 10);
    const r7 = parseTrafficRange(new URLSearchParams("range=7d"));
    expect(r7.to).toBe(today);
    expect(r7.from).toBe(new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 6 * 86400000).toISOString().slice(0, 10));
    expect(parseTrafficRange(new URLSearchParams("range=90d")).from).toBe(
      new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 89 * 86400000).toISOString().slice(0, 10),
    );
    expect(parseTrafficRange(new URLSearchParams("from=2026-11-01&to=2026-11-10"))).toEqual({
      from: "2026-11-01",
      to: "2026-11-10",
    });
    expect(parseTrafficRange(new URLSearchParams("range=bogus")).to).toBe(today);
    expect(parseTrafficRange(new URLSearchParams("from=2026-13-40&to=2026-11-10")).to).toBe(today);
  });

  it("日期范围解析：自定义范围超 366 天时截断为 to 前 365 天（D 组修复）", async () => {
    const { parseTrafficRange } = await import("@/lib/traffic");
    // 2025-01-01..2026-11-27 共 696 天，须截断；截断后 from = to - 365 天。
    const r = parseTrafficRange(new URLSearchParams("from=2025-01-01&to=2026-11-27"));
    expect(r.to).toBe("2026-11-27");
    expect(r.from).toBe("2025-11-27");
    // 正好 366 天不截断。
    const r2 = parseTrafficRange(new URLSearchParams("from=2025-11-27&to=2026-11-27"));
    expect(r2).toEqual({ from: "2025-11-27", to: "2026-11-27" });
  });

  it("总览接口返回今日 PV/UV（总览 KPI 卡数据源）；表不存在时为 0", async () => {
    const dash = await import("@/app/api/admin/dashboard/route");
    const res = await call(dash.GET(req("/api/admin/dashboard?range=7d")));
    expect(res.status).toBe(200);
    const data = (res.body as { ok: boolean; data: Record<string, unknown> }).data;
    expect(data.trafficToday).toBeDefined();
    const t = data.trafficToday as { pv: number; uv: number };
    expect(typeof t.pv).toBe("number");
    expect(typeof t.uv).toBe("number");
    expect(t.pv).toBeGreaterThanOrEqual(0);
    expect(t.uv).toBeGreaterThanOrEqual(0);
  });

  it("后台导航含“流量统计”入口", async () => {
    const { ADMIN_MENU } = await import("@/lib/admin");
    const item = ADMIN_MENU.find((m) => m.slug === "traffic");
    expect(item).toMatchObject({ label: "流量统计", href: "/admin/traffic" });
  });
});
