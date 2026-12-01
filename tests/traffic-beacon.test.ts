/**
 * 流量统计 B 组用例（组件行为逻辑层）。
 * 说明：仓库未装 jsdom / @testing-library/react，vitest 默认环境为 node，
 * 无法挂载 React 组件；故用例覆盖组件所委托的全部决策逻辑
 * （lib/traffic-beacon.ts）：DNT 跳过、同一 path 会话内只发一次、
 * 后台路由不发、sendBeacon 失败回落 fetch、300ms 节流、sessionId 生成。
 * 组件本体（components/TrafficBeacon.tsx）为上述逻辑的薄接线，
 * 挂载后行为须以真机/浏览器复核（见汇报遗留问题）。
 */
import { describe, expect, it, vi } from "vitest";
import {
  buildPageviewPath,
  createPageviewReporter,
  getOrCreateSessionId,
  isAdminPath,
  stripMarketingParams,
  TRAFFIC_REPORT_MIN_INTERVAL_MS,
  TRAFFIC_SESSION_KEY,
} from "@/lib/traffic-beacon";

function fakeStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    _store: store,
  };
}

describe("流量上报 B 组（beacon 逻辑）", () => {
  it("去营销参数：utm_* 全部去掉，其余参数保留", () => {
    expect(stripMarketingParams("?utm_source=google&utm_medium=cpc&tab=cex")).toBe("?tab=cex");
    expect(stripMarketingParams("?UTM_CAMPAIGN=x&a=1")).toBe("?a=1");
    expect(stripMarketingParams("?utm_source=x")).toBe("");
    expect(stripMarketingParams("")).toBe("");
    expect(stripMarketingParams("tab=cex")).toBe("?tab=cex");
    expect(buildPageviewPath("/zh-CN/apps", "?utm_source=x&tab=cex")).toBe("/zh-CN/apps?tab=cex");
    expect(buildPageviewPath("/en", "")).toBe("/en");
  });

  it("后台路由判定：/admin 与 /admin/* 不计，前台路径计", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/traffic")).toBe(true);
    expect(isAdminPath("/admin/login")).toBe(true);
    expect(isAdminPath("/zh-CN")).toBe(false);
    expect(isAdminPath("/zh-CN/admin")).toBe(false);
    expect(isAdminPath("/administrator")).toBe(false);
  });

  it("sessionId：已有复用、没有生成并存入；randomUUID 不可用时回落", () => {
    const s1 = fakeStorage();
    const id = getOrCreateSessionId(s1, () => "uuid-123");
    expect(id).toBe("uuid-123");
    expect(s1._store.get(TRAFFIC_SESSION_KEY)).toBe("uuid-123");
    expect(getOrCreateSessionId(s1, () => "uuid-999")).toBe("uuid-123");
    const s2 = fakeStorage();
    const fallback = getOrCreateSessionId(s2, () => {
      throw new Error("no crypto");
    });
    expect(fallback.startsWith("s_")).toBe(true);
    expect(s2._store.get(TRAFFIC_SESSION_KEY)).toBe(fallback);
  });

  it("DNT=1 时不上报（不调 sendBeacon 也不调 fetch）", () => {
    const sendBeacon = vi.fn<(url: string, body: string) => boolean>().mockReturnValue(true);
    const fetchFn = vi.fn<(url: string, init: unknown) => Promise<unknown>>().mockResolvedValue({});
    const r = createPageviewReporter({ sendBeacon, fetchFn });
    expect(r.report({ path: "/zh-CN", referrerHost: "", sessionId: "s1", dnt: true })).toEqual({
      sent: false,
      reason: "dnt",
    });
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("后台路由不发", () => {
    const sendBeacon = vi.fn(() => true);
    const r = createPageviewReporter({ sendBeacon, fetchFn: vi.fn(async () => ({})) });
    expect(r.report({ path: "/admin/traffic", referrerHost: "", sessionId: "s1", dnt: false })).toEqual({
      sent: false,
      reason: "admin",
    });
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("同一 path 会话内只发一次；不同 path 可发", () => {
    let now = 1000;
    const sendBeacon = vi.fn<(url: string, body: string) => boolean>().mockReturnValue(true);
    const r = createPageviewReporter({ sendBeacon, now: () => now });
    expect(r.report({ path: "/zh-CN", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    now += 1000;
    expect(r.report({ path: "/zh-CN", referrerHost: "", sessionId: "s1", dnt: false })).toEqual({
      sent: false,
      reason: "duplicate",
    });
    expect(r.report({ path: "/zh-CN/apps", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(sendBeacon.mock.calls[0][1]))).toEqual({
      path: "/zh-CN",
      referrer: "",
      sessionId: "s1",
    });
  });

  it("节流：两次上报间隔 < 300ms 时跳过后一次", () => {
    let now = 5000;
    const sendBeacon = vi.fn(() => true);
    const r = createPageviewReporter({ sendBeacon, now: () => now });
    expect(r.report({ path: "/a", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    now += TRAFFIC_REPORT_MIN_INTERVAL_MS - 1;
    expect(r.report({ path: "/b", referrerHost: "", sessionId: "s1", dnt: false })).toEqual({
      sent: false,
      reason: "throttled",
    });
    now += 1;
    expect(r.report({ path: "/b", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });

  it("sendBeacon 成功时不调 fetch；返回 false 或抛错时回落 fetch(keepalive)", async () => {
    const fetchFn = vi.fn<(url: string, init: unknown) => Promise<unknown>>().mockResolvedValue({});
    const r1 = createPageviewReporter({ sendBeacon: () => true, fetchFn });
    expect(r1.report({ path: "/a", referrerHost: "google.com", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(fetchFn).not.toHaveBeenCalled();

    const r2 = createPageviewReporter({ sendBeacon: () => false, fetchFn });
    expect(r2.report({ path: "/a", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe("/api/track/pageview");
    expect(fetchFn.mock.calls[0][1]).toMatchObject({ method: "POST", keepalive: true });

    const r3 = createPageviewReporter({
      sendBeacon: () => {
        throw new Error("beacon blocked");
      },
      fetchFn,
    });
    expect(r3.report({ path: "/b", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("无 sendBeacon 时直接用 fetch；两者都失败时静默返回 failed、不抛错", async () => {
    const fetchFn = vi.fn<(url: string, init: unknown) => Promise<unknown>>().mockResolvedValue({});
    const r1 = createPageviewReporter({ fetchFn });
    expect(r1.report({ path: "/a", referrerHost: "", sessionId: "s1", dnt: false }).sent).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    const failingFetch = vi.fn(() => {
      throw new Error("offline");
    });
    const r2 = createPageviewReporter({ sendBeacon: () => false, fetchFn: failingFetch });
    expect(() => r2.report({ path: "/a", referrerHost: "", sessionId: "s1", dnt: false })).not.toThrow();
    expect(r2.report({ path: "/b", referrerHost: "", sessionId: "s1", dnt: false })).toEqual({
      sent: false,
      reason: "failed",
    });
    const r3 = createPageviewReporter({});
    expect(r3.report({ path: "/a", referrerHost: "", sessionId: "s1", dnt: false })).toEqual({
      sent: false,
      reason: "failed",
    });
  });
});
