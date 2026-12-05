/**
 * JB8.ai V3.8 F 组（P0-7 后台重构）实测：文字 / 导航 / 排布 / 评分调整 / 总览扩展。
 * 内存 D1（node:sqlite）+ migration-003（site_texts / nav_items / page_layouts /
 * platform_rating_adjustments 等），直接调用路由处理器实测。
 */
import fs from "node:fs";
import path from "node:path";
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

const { cookieJar, db } = await import("./fake-d1");
// migration-003 的新表（内存库只含 d1-schema，需先应用；远程 D1 已应用）。
db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
type CallBody = {
  ok: boolean;
  data?: Record<string, unknown> & { items?: unknown[]; total?: number };
  error?: { code: string; message: string };
};
const call = async (res: Promise<Response>): Promise<{ status: number; body: CallBody | null; text: string }> => {
  const r = await res;
  const ct = r.headers.get("content-type") ?? "";
  if (ct.includes("text/csv")) return { status: r.status, text: await r.text(), body: null };
  const body = (await r.json()) as CallBody;
  return { status: r.status, body, text: "" };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

async function loginAs(email: string, password: string) {
  const login = await import("@/app/api/admin/auth/login/route");
  const r = await call(login.POST(json({ email, password })));
  expect(r.status).toBe(200);
}

describe("V3.8 后台重构（F 组）", () => {
  beforeAll(async () => {
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.GET());
    expect(r.body?.ok).toBe(true);
    const created = await call(
      setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
    );
    expect(created.status).toBe(201);
    await loginAs("admin@test.local", "Test1234");
  });

  it("文案：非法语言/键 400；保存草稿→发布→列表筛选→历史有审计→CSV 导出", async () => {
    const texts = await import("@/app/api/admin/texts/route");
    const badLocale = await call(texts.POST(json({ page: "home", key: "hero_title", locale: "xx", value: "x" })));
    expect(badLocale.status).toBe(400);
    const badKey = await call(texts.POST(json({ page: "home", key: "Hero Title!", locale: "zh-CN", value: "x" })));
    expect(badKey.status).toBe(400);
    const draft = await call(texts.POST(json({ page: "home", key: "hero_title", locale: "zh-CN", value: "JB8 Web3 伙伴", status: "draft" })));
    expect(draft.status).toBe(200);
    expect(((draft.body?.data as { items: Array<{ status: string }> }).items[0]).status).toBe("draft");
    const pub = await call(texts.POST(json({ page: "home", key: "hero_title", locale: "zh-CN", value: "JB8 Web3 伙伴", status: "published" })));
    expect(((pub.body?.data as { items: Array<{ status: string }> }).items[0]).status).toBe("published");
    const list = await call(texts.GET(req("/api/admin/texts?page=home&q=hero")));
    expect(((list.body?.data as { total: number }).total)).toBeGreaterThanOrEqual(1);
    expect(((list.body?.data as { catalog: unknown[] }).catalog).length).toBeGreaterThan(10);
    const hist = await call(texts.GET(req("/api/admin/texts?history=1&page=home&key=hero_title")));
    expect(((hist.body?.data as { items: unknown[] }).items).length).toBeGreaterThanOrEqual(2);
    const csv = await call(texts.GET(req("/api/admin/texts?format=csv&page=home")));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain("hero_title");
    const del = await call(texts.DELETE(req("/api/admin/texts?page=home&key=hero_title&locale=zh-CN")));
    expect(del.status).toBe(200);
    const gone = await call(texts.GET(req("/api/admin/texts?page=home&key=hero_title")));
    expect(((gone.body?.data as { total: number }).total)).toBe(0);
  });

  it("文案批量导入：一次导入多条；关键文案普通管理员发布降级为草稿", async () => {
    const texts = await import("@/app/api/admin/texts/route");
    const users = await import("@/app/api/admin/users/route");
    const bulk = await call(
      texts.POST(
        json({
          items: [
            { page: "home", key: "search_placeholder", locale: "zh-CN", value: "搜索平台 / 地址…", status: "published" },
            { page: "home", key: "search_placeholder", locale: "en", value: "Search platforms / addresses…", status: "published" },
          ],
        }),
      ),
    );
    expect(bulk.status).toBe(200);
    expect(((bulk.body?.data as { items: unknown[] }).items)).toHaveLength(2);
    // 建一个 operator：footer 风险提示发布应被降级为草稿（须超级管理员确认）。
    const op = await call(users.POST(json({ email: "op@test.local", display_name: "Op", password: "Op123456", role: "operator" })));
    expect(op.status).toBe(201);
    cookieJar.clear();
    await loginAs("op@test.local", "Op123456");
    const downgraded = await call(texts.POST(json({ page: "footer", key: "risk_notice", locale: "zh-CN", value: "投资有风险", status: "published" })));
    expect(downgraded.status).toBe(200);
    const item = ((downgraded.body?.data as { items: Array<{ status: string; downgraded: boolean }> }).items[0]);
    expect(item.status).toBe("draft");
    expect(item.downgraded).toBe(true);
    cookieJar.clear();
    await loginAs("admin@test.local", "Test1234");
    // 30s：用例内动态 import 两条管理端路由，并行负载下转换偶超默认 5s，断言本身不变。
  }, 30000);

  it("导航：非法链接 400；新增→改名（九语言）→排序→核心项不可删→删除新增项", async () => {
    const nav = await import("@/app/api/admin/nav/route");
    const one = await import("@/app/api/admin/nav/[id]/route");
    const badHref = await call(nav.POST(json({ labels: { "zh-CN": "测试" }, href: "not-a-link" })));
    expect(badHref.status).toBe(400);
    const noName = await call(nav.POST(json({ labels: {}, href: "/test" })));
    expect(noName.status).toBe(400);
    const created = await call(nav.POST(json({ labels: { "zh-CN": "测试导航", en: "Test Nav" }, href: "/test", devices: "all", auth_state: "all" })));
    expect(created.status).toBe(201);
    const id = (created.body?.data as { id: string }).id;
    const list = await call(nav.GET());
    expect(((list.body?.data as { items: unknown[] }).items)).toHaveLength(4); // 3 个种子 + 1 个新增
    const patched = await call(one.PATCH(json({ labels: { "zh-TW": "測試導航", ko: "테스트" } }, "PATCH"), ctx({ id })));
    expect(((patched.body?.data as { labels: Record<string, string> }).labels)["zh-TW"]).toBe("測試導航");
    expect(((patched.body?.data as { labels: Record<string, string> }).labels).ko).toBe("테스트");
    const delCore = await call(one.DELETE(req("/x", { method: "DELETE" }), ctx({ id: "home" })));
    expect(delCore.status).toBe(400);
    const del = await call(one.DELETE(req("/x", { method: "DELETE" }), ctx({ id })));
    expect(del.status).toBe(200);
    const after = await call(nav.GET());
    expect(((after.body?.data as { items: unknown[] }).items)).toHaveLength(3);
  });

  it("排布：种子首页 5 模块；未知模块自动剔除并提示（F2 G2，不再 400）；草稿-发布-回滚三步走", async () => {
    const layouts = await import("@/app/api/admin/layouts/route");
    const one = await import("@/app/api/admin/layouts/[page]/route");
    const all = await call(layouts.GET());
    expect(((all.body?.data as { items: Array<{ page: string }> }).items).map((i) => i.page)).toEqual(expect.arrayContaining(["home", "apps", "community"]));
    const home = await call(one.GET(req("/x"), ctx({ page: "home" })));
    expect(((home.body?.data as { modules: string[] }).modules)).toEqual(["search", "partners", "prices", "official", "community"]);
    // F2 G2（2026-11-28）：未知模块不再 400，自动剔除并返回提示（旧断言 400 已随行为变更而更新）。
    const bad = await call(one.PUT(json({ modules: ["search", "nope"] }, "PUT"), ctx({ page: "home" })));
    expect(bad.status).toBe(200);
    expect(((bad.body?.data as { removed: string[] }).removed)).toEqual(["nope"]);
    expect(((bad.body?.data as { draft: string[] }).draft)).toEqual(["search"]);
    expect(String(((bad.body?.data as { warning: string | null }).warning ?? ""))).toContain("nope");
    const draft = await call(one.PUT(json({ modules: ["search", "partners"] }, "PUT"), ctx({ page: "home" })));
    expect(draft.status).toBe(200);
    const withDraft = await call(one.GET(req("/x"), ctx({ page: "home" })));
    expect(((withDraft.body?.data as { draft: string[] }).draft)).toEqual(["search", "partners"]);
    expect(((withDraft.body?.data as { modules: string[] }).modules)).toEqual(["search", "partners", "prices", "official", "community"]); // 未发布前台不受影响
    const pub1 = await call(one.POST(json({ action: "publish" }), ctx({ page: "home" })));
    expect(((pub1.body?.data as { modules: string[] }).modules)).toEqual(["search", "partners"]);
    await call(one.PUT(json({ modules: ["search"] }, "PUT"), ctx({ page: "home" })));
    const pub2 = await call(one.POST(json({ action: "publish" }), ctx({ page: "home" })));
    expect(((pub2.body?.data as { modules: string[] }).modules)).toEqual(["search"]);
    const back = await call(one.POST(json({ action: "rollback" }), ctx({ page: "home" })));
    expect(back.status).toBe(200);
    expect(((back.body?.data as { modules: string[] }).modules)).toEqual(["search", "partners"]);
  });

  it("评分：无原因 400；超范围/两位小数 400；手动锁定→生效→改回自动", async () => {
    const list = await import("@/app/api/admin/platforms/route");
    const rating = await import("@/app/api/admin/platforms/[id]/rating/route");
    const found = await call(list.GET(req("/api/admin/platforms?q=binance&limit=1")));
    const id = ((found.body?.data as { items: Array<{ id: string }> }).items[0]).id;
    const noReason = await call(rating.POST(json({ rating: 4.5, reason: "" }), ctx({ id })));
    expect(noReason.status).toBe(400);
    const over = await call(rating.POST(json({ rating: 5.5, reason: "测试" }), ctx({ id })));
    expect(over.status).toBe(400);
    const twoDecimals = await call(rating.POST(json({ rating: 4.55, reason: "测试" }), ctx({ id })));
    expect(twoDecimals.status).toBe(400);
    const before = await call(rating.GET(req("/x"), ctx({ id })));
    expect(((before.body?.data as { lockedManual: boolean }).lockedManual)).toBe(false);
    // P1 遗留 2：后台 GET 已对齐前台新规则——无真实评价时 effectiveRating 为 null，
    // 不再默认五星（默认值仍由 defaultRating 字段返回）。
    expect(((before.body?.data as { effectiveRating: number | null }).effectiveRating)).toBeNull();
    const set = await call(rating.POST(json({ rating: 4.5, reason: "合作方最新评测上调" }), ctx({ id })));
    expect(set.status).toBe(200);
    expect(((set.body?.data as { lockedManual: boolean }).lockedManual)).toBe(true);
    const after = await call(rating.GET(req("/x"), ctx({ id })));
    expect(((after.body?.data as { effectiveRating: number }).effectiveRating)).toBe(4.5);
    expect(((after.body?.data as { history: unknown[] }).history)).toHaveLength(1);
    const revert = await call(rating.POST(json({ action: "revert" }), ctx({ id })));
    expect(revert.status).toBe(200);
    expect(((revert.body?.data as { lockedManual: boolean }).lockedManual)).toBe(false);
    const again = await call(rating.GET(req("/x"), ctx({ id })));
    // 改回自动后无评价 → 仍为 null（P1 遗留 2：不再回落默认五星）。
    expect(((again.body?.data as { effectiveRating: number | null }).effectiveRating)).toBeNull();
  });

  it("总览扩展：30 天趋势序列、待办、弹窗、异常字段齐全；旧字段不变", async () => {
    const dash = await import("@/app/api/admin/dashboard/route");
    const r = await call(dash.GET(req("/api/admin/dashboard?range=30d")));
    expect(r.status).toBe(200);
    const d = r.body?.data as {
      platforms: { total: number; active: number };
      trend: { days: string[]; clicks: number[]; posts: number[] };
      pending: { communityPosts: number; reportsOpen: number };
      popup: { enabled: number; impressionsToday: number };
      alerts: { chainsDegraded: number; bansActive: number };
    };
    expect(d.platforms.total).toBe(43);
    expect(d.trend.days).toHaveLength(30);
    expect(d.trend.clicks).toHaveLength(30);
    expect(d.trend.posts).toHaveLength(30);
    expect(d.pending.communityPosts).toBe(0);
    expect(d.pending.reportsOpen).toBe(0);
    expect(d.popup.enabled).toBe(0);
    expect(d.alerts.chainsDegraded).toBe(0);
  });

  it("品牌主题：经现有 settings API 写入 brand_theme 后可读回", async () => {
    const settings = await import("@/app/api/admin/settings/route");
    const theme = { logo_url: "/brand/logo.svg", animation_enabled: true, animation_speed_s: 10, primary_color: "#7C5CFF", button_style: "rounded", radius: "12", font: "system" };
    const saved = await call(settings.PUT(json({ settings: { brand_theme: JSON.stringify(theme) } }, "PUT")));
    expect(saved.status).toBe(200);
    const got = await call(settings.GET());
    const row = ((got.body?.data as { items: Array<{ key: string; value: string }> }).items).find((s) => s.key === "brand_theme");
    expect(JSON.parse(row?.value ?? "{}").primary_color).toBe("#7C5CFF");
  });

  it("未登录：文案/导航/排布/评分写接口一律 401", async () => {
    cookieJar.clear();
    const texts = await import("@/app/api/admin/texts/route");
    const nav = await import("@/app/api/admin/nav/route");
    const layouts = await import("@/app/api/admin/layouts/[page]/route");
    const rating = await import("@/app/api/admin/platforms/[id]/rating/route");
    const t = await call(texts.GET(req("/api/admin/texts")));
    expect(t.status).toBe(401);
    const n = await call(nav.GET());
    expect(n.status).toBe(401);
    const l = await call(layouts.GET(req("/x"), ctx({ page: "home" })));
    expect(l.status).toBe(401);
    const r = await call(rating.GET(req("/x"), ctx({ id: "whatever" })));
    expect(r.status).toBe(401);
  });
});
