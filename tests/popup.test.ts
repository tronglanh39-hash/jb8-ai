/**
 * E 组弹窗广告实测（vitest + node:sqlite 内存 D1 替身 + migration-003）。
 * 覆盖：未配置不弹、后台 PUT 校验与单条记录、位置二选一切换、页面/设备匹配、
 * 服务端频控、事件去重、去重统计与 CTR、CSV 导出、lib/popup 纯函数。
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
      set: (name: string, value: string, opts?: { maxAge?: number }) => {
        if (opts?.maxAge === 0) m.cookieJar.delete(name);
        else m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, { headers: { "User-Agent": "test-agent/1.0" }, ...init });
const json = (body: unknown, method = "POST", headers: Record<string, string> = {}) =>
  req("", {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent/1.0", ...headers },
    body: JSON.stringify(body),
  });
type CallBody = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
};
const call = async (res: Promise<Response>): Promise<{ status: number; body: CallBody; text: string }> => {
  const r = await res;
  const ct = r.headers.get("content-type") ?? "";
  if (ct.includes("text/csv")) return { status: r.status, text: await r.text(), body: { ok: true } };
  const body = (await r.json()) as CallBody;
  return { status: r.status, body, text: "" };
};

const AD = {
  title: "测试弹窗",
  body: "测试文案",
  image_url: "https://example.com/ad.png",
  target_url: "https://example.com/landing",
  utm: "utm_source=jb8&utm_medium=popup",
  position: "center",
  delay_seconds: 5,
  frequency: "session",
  pages: "home",
  devices: "all",
  trigger: "delay",
  enabled: 1,
};

describe("弹窗广告（内存 D1 实测）", () => {
  // 广告总开关默认关闭（2026-12-03 用户令）；投放逻辑回归须开开关，
  // 与其余广告测试文件同款（见 tests/ads-shutdown.test.ts）。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    // 007：popup_ad 主键改为 (id, locale)；059：frequency CHECK 拓宽到 session。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-059-popup-frequency-session-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("未配置时：serve 返回 ad null；event 返回 404；后台 GET 返回 ad null", async () => {
    const serve = await import("@/app/api/ads/popup/serve/route");
    const r = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect(r.body.ok).toBe(true);
    expect((r.body.data as { ad: unknown }).ad).toBeNull();
    expect((r.body.data as { reason: string }).reason).toBe("no_ad");
    const event = await import("@/app/api/ads/popup/event/route");
    const e = await call(event.POST(json({ type: "impression" })));
    expect(e.status).toBe(404);
    const admin = await import("@/app/api/admin/popup/route");
    const g = await call(admin.GET());
    expect(g.body.ok).toBe(true);
    expect((g.body.data as { ad: unknown }).ad).toBeNull();
    expect((g.body.data as { stats: { impressions: number } }).stats.impressions).toBe(0);
  });

  it("后台 PUT 校验：缺标题 400；非法 position 400；delay 越界 400；未登录 401", async () => {
    const admin = await import("@/app/api/admin/popup/route");
    const noTitle = await call(admin.PUT(json({ ...AD, title: "" })));
    expect(noTitle.status).toBe(400);
    const badPos = await call(admin.PUT(json({ ...AD, position: "top" })));
    expect(badPos.status).toBe(400);
    const badDelay = await call(admin.PUT(json({ ...AD, delay_seconds: 999 })));
    expect(badDelay.status).toBe(400);
    const saved = cookieJar.get("jb8_admin_session");
    cookieJar.clear();
    const noAuth = await call(admin.GET());
    expect(noAuth.status).toBe(401);
    if (saved) cookieJar.set("jb8_admin_session", saved);
  });

  it("配置中央弹窗后：serve 返回广告且 UTM 已拼到落地链接；非首页不弹", async () => {
    const admin = await import("@/app/api/admin/popup/route");
    const put = await call(admin.PUT(json(AD)));
    expect(put.status).toBe(200);
    expect(((put.body.data as { ad: { position: string } }).ad).position).toBe("center");
    const serve = await import("@/app/api/ads/popup/serve/route");
    const home = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    const ad = (home.body.data as { ad: Record<string, unknown> }).ad;
    expect(ad.title).toBe("测试弹窗");
    expect(ad.position).toBe("center");
    expect(String(ad.target_url)).toContain("utm_source=jb8");
    expect(String(ad.target_url)).toContain("utm_medium=popup");
    const other = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN/apps&device=pc")));
    expect((other.body.data as { ad: unknown }).ad).toBeNull();
    expect((other.body.data as { reason: string }).reason).toBe("page_mismatch");
  });

  it("事件去重与统计：曝光/点击各记一次，重复上报不重复计；CTR=100；频控后不再 serve", async () => {
    const event = await import("@/app/api/ads/popup/event/route");
    const imp1 = await call(event.POST(json({ type: "impression" })));
    expect((imp1.body.data as { recorded: boolean }).recorded).toBe(true);
    const imp2 = await call(event.POST(json({ type: "impression" })));
    expect((imp2.body.data as { recorded: boolean }).recorded).toBe(false);
    const click = await call(event.POST(json({ type: "click" })));
    expect((click.body.data as { recorded: boolean }).recorded).toBe(true);
    const badType = await call(event.POST(json({ type: "hover" })));
    expect(badType.status).toBe(400);
    const stats = await import("@/app/api/admin/popup/stats/route");
    const s = await call(stats.GET(req("/api/admin/popup/stats")));
    const st = s.body.data as { impressions: number; clicks: number; ctr: number };
    expect(st.impressions).toBe(1);
    expect(st.clicks).toBe(1);
    expect(st.ctr).toBe(100);
    const serve = await import("@/app/api/ads/popup/serve/route");
    // session 频次：服务端不做天级拦截，曝光后同一会话仍可 serve（会话内次数由客户端管）。
    const again = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect((again.body.data as { ad: unknown }).ad).not.toBeNull();
    expect((again.body.data as { reason: string }).reason).toBe("ok");
    // day 频次：同一 viewer 当天已曝光后 serve 应被频控拦截。
    const admin = await import("@/app/api/admin/popup/route");
    const dayPut = await call(admin.PUT(json({ ...AD, frequency: "day" })));
    expect(dayPut.status).toBe(200);
    const limited = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect((limited.body.data as { ad: unknown }).ad).toBeNull();
    expect((limited.body.data as { reason: string }).reason).toBe("frequency_limited");
  });

  it("切换位置无需重新上传素材：同一条记录改 center→bottom-right，图片不变；停用后不弹；CSV 导出有表头", async () => {
    const admin = await import("@/app/api/admin/popup/route");
    const put = await call(admin.PUT(json({ ...AD, position: "bottom-right", pages: "all" })));
    expect(put.status).toBe(200);
    const ad = (put.body.data as { ad: Record<string, unknown> }).ad;
    expect(ad.position).toBe("bottom-right");
    expect(ad.image_url).toBe("https://example.com/ad.png");
    // session 频次下服务端无天级拦截，清事件仅为 hygiene（不影响 serve 判定）。
    db.exec("DELETE FROM popup_events");
    const serve = await import("@/app/api/ads/popup/serve/route");
    const r = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN/apps&device=h5")));
    expect(((r.body.data as { ad: Record<string, unknown> }).ad).position).toBe("bottom-right");
    const off = await call(admin.PUT(json({ ...AD, position: "bottom-right", pages: "all", enabled: 0 })));
    expect(off.status).toBe(200);
    const r2 = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect((r2.body.data as { ad: unknown }).ad).toBeNull();
    const stats = await import("@/app/api/admin/popup/stats/route");
    const csv = await call(stats.GET(req("/api/admin/popup/stats?format=csv")));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain("popup_id,impressions,clicks,closes,ctr_percent,close_rate_percent");
  });

  it("lib/popup 纯函数：UTM 不覆盖已有参数；matchesPage 只认语言首页", async () => {
    const lib = await import("@/lib/popup");
    expect(lib.buildTargetUrl({ target_url: "https://example.com/?utm_source=other", utm: "utm_source=jb8&utm_medium=popup" })).toContain("utm_source=other");
    expect(lib.buildTargetUrl({ target_url: "https://example.com/", utm: "utm_source=jb8" })).toContain("utm_source=jb8");
    const base = { pages: "home" as const, position: "center" as const };
    expect(lib.matchesPage({ ...base } as never, "/zh-CN")).toBe(true);
    expect(lib.matchesPage({ ...base } as never, "/zh-CN/")).toBe(true);
    expect(lib.matchesPage({ ...base } as never, "/en")).toBe(true);
    expect(lib.matchesPage({ ...base } as never, "/zh-CN/apps")).toBe(false);
    expect(lib.matchesPage({ ...base, pages: "all" } as never, "/zh-CN/apps")).toBe(true);
    const bad = lib.validatePopupInput({ title: "x", target_url: "javascript:alert(1)" });
    expect("error" in bad).toBe(true);
  });

  it("删除（F 组 2026-11-26）：DELETE 删指定语言行，serve 不再弹；重复删除 404", async () => {
    const admin = await import("@/app/api/admin/popup/route");
    const put = await call(admin.PUT(json({ ...AD, position: "center", pages: "home", enabled: 1 })));
    expect(put.status).toBe(200);
    db.exec("DELETE FROM popup_events");
    const serve = await import("@/app/api/ads/popup/serve/route");
    const before = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect((before.body.data as { ad: unknown }).ad).not.toBeNull();
    const del = await call(admin.DELETE(req("/api/admin/popup?locale=zh-CN", { method: "DELETE" })));
    expect(del.status).toBe(200);
    const after = await call(serve.GET(req("/api/ads/popup/serve?path=/zh-CN&device=pc")));
    expect((after.body.data as { ad: unknown }).ad).toBeNull();
    const got = await call(admin.GET(req("/api/admin/popup?locale=zh-CN")));
    expect((got.body.data as { ad: unknown }).ad).toBeNull();
    const again = await call(admin.DELETE(req("/api/admin/popup?locale=zh-CN", { method: "DELETE" })));
    expect(again.status).toBe(404);
  });
});

describe("upsertPopupAd 回退收口（2026-11-30 第二阶段收尾）", () => {
  it("无 059 的库（007 版 CHECK 仍为 day/week）写 frequency='session' 时报 CHECK 原错，不被回退掩盖成 ON CONFLICT", async () => {
    // 独立内存库：只应用 003 + 007（不应用 059），复现 (a)(b) 的失败链。
    const { DatabaseSync } = await import("node:sqlite");
    const { makeD1 } = await import("./fake-d1");
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    const lib = await import("@/lib/popup");
    const v = lib.validatePopupInput({ ...AD, locale: "en" });
    expect("value" in v).toBe(true);
    if (!("value" in v)) return;
    await expect(lib.upsertPopupAd(makeD1(fresh) as never, v.value)).rejects.toThrow(
      /CHECK constraint failed/,
    );
  });
});

describe("validatePopupInput 素材地址口径（2026-12-02）", () => {
  it("image_url 接受站内路径 /articles/….svg 与 http(s) 外链；拒绝 // 协议相对与 javascript:；target_url 仍只认 http(s)", async () => {
    const lib = await import("@/lib/popup");
    const base = { title: "x", target_url: "https://example.com/landing" };
    const okSite = lib.validatePopupInput({ ...base, image_url: "/articles/popup.svg" });
    expect("value" in okSite).toBe(true);
    const okHttp = lib.validatePopupInput({ ...base, image_url: "https://example.com/a.png" });
    expect("value" in okHttp).toBe(true);
    const badProtoRelative = lib.validatePopupInput({ ...base, image_url: "//evil.com/a.svg" });
    expect("error" in badProtoRelative).toBe(true);
    const badJs = lib.validatePopupInput({ ...base, image_url: "javascript:alert(1)" });
    expect("error" in badJs).toBe(true);
    const badTargetSite = lib.validatePopupInput({ title: "x", target_url: "/articles/a.svg" });
    expect("error" in badTargetSite).toBe(true);
  });
});
