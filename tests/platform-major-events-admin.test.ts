/**
 * 平台详情页“平台动向”左列重大事件后台 + 公开读实测
 * （vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：无迁移 071 时写 API 拒绝（503）/ 读空页 / 公开读空列表 →
 * 新建校验（无来源链接 400、非法 URL 400、未知 slug 400、来源名为空 400、
 * 类型非法 400）→ 新建落库草稿 + 审计 platform_event.create →
 * 发布/下架两态（公开读只见已发布）→ 发布守卫 400（标题为空 / 平台已删，
 * 行保持 draft）→ PATCH 编辑 + 清空 source_url 400 + 审计 →
 * 置顶上限 3 条（第 4 条 400）→ 删除 + 审计 → 公开读游标分页 →
 * 后台列表筛选 + canWrite/migrated。
 * 模式与 tests/evaluation-updates-admin.test.ts 相同：直接调用路由处理器。
 * 注意：迁移 071 在首个测试后才应用（先测“无迁移”拒绝），其余测试依赖它。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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
import { listPublishedMajorEvents } from "@/lib/platform-events";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const count = (sql: string, ...args: unknown[]) =>
  (db.prepare(sql).get(...(args as never[])) as { c: number }).c;

const createBody = (over: Record<string, unknown> = {}) => ({
  platformSlug: "stake",
  title: "Stake 重大事件",
  summary: "摘要",
  eventType: "listing",
  sourceName: "Stake 官方公告",
  sourceUrl: "https://stake.com/blog/1",
  publishedAt: "2026-12-01T10:00:00Z",
  ...over,
});

describe("重大事件后台 + 公开读 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(`INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('cex', 'CEX'), ('casino', 'Casino')`);
    db.exec(
      `INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url) VALUES
       ('p-stake', 'stake', 'Stake', 'casino', 'https://stake.com'),
       ('p-binance', 'binance', 'Binance', 'cex', 'https://www.binance.com')`,
    );
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("无迁移 071 时写 API 拒绝（503），后台读返回空页，公开读返回空列表", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const r = await call(admin.POST(json(createBody())));
    expect(r.status).toBe(503);
    expect(r.body.error?.code).toBe("MIGRATION");
    const list = await call(admin.GET(req("/api/admin/platform-events")));
    expect(list.status).toBe(200);
    const d = list.body.data as { items: unknown[]; total: number; migrated: boolean; canWrite: boolean };
    expect(d.items).toEqual([]);
    expect(d.total).toBe(0);
    expect(d.migrated).toBe(false);
    expect(d.canWrite).toBe(true);
    const pub = await import("@/app/api/platform-events/route");
    const p = await call(pub.GET(req("/api/platform-events?brand=stake")));
    expect(p.status).toBe(200);
    expect((p.body.data as { items: unknown[] }).items).toEqual([]);
    // 应用迁移 071，后续测试依赖它。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-071-platform-major-events-20261201.sql"), "utf8"));
    expect(count("SELECT COUNT(*) AS c FROM platform_major_events")).toBe(0);
  });

  it("新建校验：无来源链接 / 非法 URL / 未知 slug / 来源名为空 / 类型非法 → 全部 400", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const cases: Array<[string, Record<string, unknown>]> = [
      ["无来源链接", createBody({ sourceUrl: "" })],
      ["非法 URL", createBody({ sourceUrl: "ftp://example.com/x" })],
      ["未知 slug", createBody({ platformSlug: "no-such-platform", sourceUrl: "https://example.com/9" })],
      ["来源名为空", createBody({ sourceName: "  " })],
      ["类型非法", createBody({ eventType: "moon", sourceUrl: "https://example.com/8" })],
      ["标题为空", createBody({ title: " " })],
    ];
    for (const [label, body] of cases) {
      const r = await call(admin.POST(json(body)));
      expect(r.status, label).toBe(400);
      expect(r.body.error?.code, label).toBe("VALIDATION");
    }
    expect(count("SELECT COUNT(*) AS c FROM platform_major_events")).toBe(0);
  });

  it("新建落库为草稿；公开读不可见；审计有 platform_event.create 行", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const r = await call(admin.POST(json(createBody())));
    expect(r.status).toBe(200);
    const id = (r.body.data as { id: number }).id;
    expect(typeof id).toBe("number");
    const row = db.prepare(`SELECT status FROM platform_major_events WHERE id = ?`).get(id) as { status: string };
    expect(row.status).toBe("draft");
    const page = await listPublishedMajorEvents(makeD1(db), { brand: "stake" });
    expect(page.items).toEqual([]);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.create'")).toBe(1);
  });

  it("发布/下架两态：发布后公开可见，下架后立即不可见；审计有 publish / unpublish 行", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const r = await call(admin.POST(json(createBody({ sourceUrl: "https://stake.com/blog/2", title: "第二条" }))));
    const id = (r.body.data as { id: number }).id;
    const publish = await import("@/app/api/admin/platform-events/[id]/publish/route");
    const p = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    expect(p.status).toBe(200);
    expect((p.body.data as { status: string }).status).toBe("published");
    let page = await listPublishedMajorEvents(makeD1(db), { brand: "stake" });
    expect(page.items.map((i) => i.id)).toContain(id);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.publish'")).toBe(1);
    // 重复发布幂等：不重复写审计。
    const p2 = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    expect(p2.status).toBe(200);
    expect((p2.body.data as { already: boolean }).already).toBe(true);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.publish'")).toBe(1);
    const unpublish = await import("@/app/api/admin/platform-events/[id]/unpublish/route");
    const u = await call(unpublish.POST(req("/x"), ctx({ id: String(id) })));
    expect(u.status).toBe(200);
    expect((u.body.data as { status: string }).status).toBe("draft");
    page = await listPublishedMajorEvents(makeD1(db), { brand: "stake" });
    expect(page.items.map((i) => i.id)).not.toContain(id);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.unpublish'")).toBe(1);
  });

  it("发布守卫：标题为空 / 平台已删 → 400，行保持 draft", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const publish = await import("@/app/api/admin/platform-events/[id]/publish/route");
    // 标题为空的行（DB 层 NOT NULL 不拦空串，直接插库模拟脏数据）。
    db.exec(
      `INSERT INTO platform_major_events (platform_slug, title, summary, event_type, source_name, source_url, published_at, status)
       VALUES ('stake', '', NULL, 'other', 'Stake 官方', 'https://stake.com/blog/empty-title', '2026-12-01T09:00:00Z', 'draft')`,
    );
    const emptyTitleId = (db.prepare(`SELECT id FROM platform_major_events WHERE source_url = ?`).get("https://stake.com/blog/empty-title") as { id: number }).id;
    const p1 = await call(publish.POST(req("/x"), ctx({ id: String(emptyTitleId) })));
    expect(p1.status).toBe(400);
    expect(p1.body.error?.message).toMatch(/标题为空/);
    expect((db.prepare(`SELECT status FROM platform_major_events WHERE id = ?`).get(emptyTitleId) as { status: string }).status).toBe("draft");
    // 平台已删：先建 binance 事件，再删平台行，发布须拒绝。
    const r = await call(admin.POST(json(createBody({ platformSlug: "binance", sourceUrl: "https://www.binance.com/blog/1", title: "Binance 事件" }))));
    const id = (r.body.data as { id: number }).id;
    db.exec(`DELETE FROM platforms WHERE slug = 'binance'`);
    const p2 = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    expect(p2.status).toBe(400);
    expect(p2.body.error?.message).toMatch(/平台不存在或已下架/);
    expect((db.prepare(`SELECT status FROM platform_major_events WHERE id = ?`).get(id) as { status: string }).status).toBe("draft");
    // 恢复 binance 平台行（后续测试不用它，但保持库干净）。
    db.exec(`INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('p-binance', 'binance', 'Binance', 'cex', 'https://www.binance.com')`);
  });

  it("PATCH 编辑：改标题成功写审计；清空 source_url 400；未知 slug 400；不存在 404", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const detail = await import("@/app/api/admin/platform-events/[id]/route");
    const r = await call(admin.POST(json(createBody({ sourceUrl: "https://stake.com/blog/3", title: "待编辑" }))));
    const id = (r.body.data as { id: number }).id;
    const ok = await call(detail.PATCH(json({ title: "已编辑标题" }, "PATCH"), ctx({ id: String(id) })));
    expect(ok.status).toBe(200);
    expect((db.prepare(`SELECT title FROM platform_major_events WHERE id = ?`).get(id) as { title: string }).title).toBe("已编辑标题");
    const auditRow = db.prepare(`SELECT before_json AS b, after_json AS a FROM audit_logs WHERE action = 'platform_event.update' ORDER BY created_at DESC LIMIT 1`).get() as { b: string; a: string };
    expect(JSON.parse(auditRow.b).title).toBe("待编辑");
    expect(JSON.parse(auditRow.a).title).toBe("已编辑标题");
    expect(JSON.parse(auditRow.a).status).toBe("draft");
    const clear = await call(detail.PATCH(json({ sourceUrl: "" }, "PATCH"), ctx({ id: String(id) })));
    expect(clear.status).toBe(400);
    expect(clear.body.error?.code).toBe("VALIDATION");
    expect((db.prepare(`SELECT source_url AS u FROM platform_major_events WHERE id = ?`).get(id) as { u: string }).u).toBe("https://stake.com/blog/3");
    const badSlug = await call(detail.PATCH(json({ platformSlug: "ghost" }, "PATCH"), ctx({ id: String(id) })));
    expect(badSlug.status).toBe(400);
    const missing = await call(detail.PATCH(json({ title: "x" }, "PATCH"), ctx({ id: "999999" })));
    expect(missing.status).toBe(404);
  });

  it("置顶上限：同一平台第 4 条置顶 400；取消一条后再置顶成功；审计有 pin 行", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const pin = await import("@/app/api/admin/platform-events/[id]/pin/route");
    const ids: number[] = [];
    for (let i = 1; i <= 4; i++) {
      const r = await call(admin.POST(json(createBody({ sourceUrl: `https://stake.com/blog/pin-${i}`, title: `置顶${i}` }))));
      ids.push((r.body.data as { id: number }).id);
    }
    for (const id of ids.slice(0, 3)) {
      const p = await call(pin.POST(json({ pinned: true }), ctx({ id: String(id) })));
      expect(p.status).toBe(200);
      expect((p.body.data as { isPinned: boolean }).isPinned).toBe(true);
    }
    const over = await call(pin.POST(json({ pinned: true }), ctx({ id: String(ids[3]) })));
    expect(over.status).toBe(400);
    expect(over.body.error?.message).toMatch(/已达 3 条上限/);
    expect((db.prepare(`SELECT is_pinned AS p FROM platform_major_events WHERE id = ?`).get(ids[3]) as { p: number }).p).toBe(0);
    // 取消一条置顶，再置顶第 4 条成功。
    const unpin = await call(pin.POST(json({ pinned: false }), ctx({ id: String(ids[0]) })));
    expect(unpin.status).toBe(200);
    const retry = await call(pin.POST(json({ pinned: true }), ctx({ id: String(ids[3]) })));
    expect(retry.status).toBe(200);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.pin'")).toBe(5);
  });

  it("删除：成功写审计；再删 404", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const detail = await import("@/app/api/admin/platform-events/[id]/route");
    const r = await call(admin.POST(json(createBody({ sourceUrl: "https://stake.com/blog/del", title: "待删除" }))));
    const id = (r.body.data as { id: number }).id;
    const d = await call(detail.DELETE(req("/x", { method: "DELETE" }), ctx({ id: String(id) })));
    expect(d.status).toBe(200);
    expect(count("SELECT COUNT(*) AS c FROM platform_major_events WHERE id = ?", id)).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'platform_event.delete'")).toBe(1);
    const again = await call(detail.DELETE(req("/x", { method: "DELETE" }), ctx({ id: String(id) })));
    expect(again.status).toBe(404);
  });

  it("公开读游标分页：limit=5 时 6 条分两页，无重复、无遗漏", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const publish = await import("@/app/api/admin/platform-events/[id]/publish/route");
    const pub = await import("@/app/api/platform-events/route");
    // 用新品牌 binance 隔离（stake 已有若干行）。
    const ids: number[] = [];
    for (let i = 1; i <= 6; i++) {
      const r = await call(admin.POST(json(createBody({
        platformSlug: "binance",
        sourceUrl: `https://www.binance.com/blog/page-${i}`,
        title: `分页${i}`,
        publishedAt: `2026-12-01T0${i}:00:00Z`,
      }))));
      const id = (r.body.data as { id: number }).id;
      ids.push(id);
      const p = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
      expect(p.status).toBe(200);
    }
    const page1 = await call(pub.GET(req("/api/platform-events?brand=binance&limit=5")));
    expect(page1.status).toBe(200);
    const d1 = page1.body.data as { items: Array<{ id: number }>; nextCursor: string | null; total: null };
    expect(d1.items).toHaveLength(5);
    expect(d1.total).toBeNull();
    // 联调形状：Lane A 的 MajorEventItem 字段须原样返回（组件直接取用）。
    expect(Object.keys(d1.items[0]).sort()).toEqual(
      ["eventType", "id", "isPinned", "platformSlug", "publishedAt", "sourceName", "sourceUrl", "summary", "title"].sort(),
    );
    expect(typeof d1.nextCursor).toBe("string");
    const page2 = await call(pub.GET(req(`/api/platform-events?brand=binance&limit=5&cursor=${encodeURIComponent(d1.nextCursor!)}`)));
    const d2 = page2.body.data as { items: Array<{ id: number }>; nextCursor: string | null };
    expect(d2.items).toHaveLength(1);
    expect(d2.nextCursor).toBeNull();
    const all = [...d1.items, ...d2.items].map((i) => i.id).sort((a, b) => a - b);
    expect(all).toEqual([...ids].sort((a, b) => a - b));
  });

  it("后台列表筛选：brand / status / eventType 均生效；migrated 与 canWrite 为 true", async () => {
    const admin = await import("@/app/api/admin/platform-events/route");
    const all = await call(admin.GET(req("/api/admin/platform-events")));
    const dAll = all.body.data as { total: number; migrated: boolean; canWrite: boolean };
    expect(dAll.migrated).toBe(true);
    expect(dAll.canWrite).toBe(true);
    expect(dAll.total).toBeGreaterThan(0);
    const byBrand = await call(admin.GET(req("/api/admin/platform-events?brand=binance")));
    const dBrand = byBrand.body.data as { items: Array<{ platformSlug: string }>; total: number };
    // binance 共 7 行：发布守卫测试留下的 1 条草稿 + 分页测试的 6 条。
    expect(dBrand.total).toBe(7);
    expect(dBrand.items.every((i) => i.platformSlug === "binance")).toBe(true);
    const byStatus = await call(admin.GET(req("/api/admin/platform-events?status=draft")));
    const dStatus = byStatus.body.data as { items: Array<{ status: string }> };
    expect(dStatus.items.every((i) => i.status === "draft")).toBe(true);
    const byType = await call(admin.GET(req("/api/admin/platform-events?eventType=listing")));
    const dType = byType.body.data as { items: Array<{ eventType: string }> };
    expect(dType.items.length).toBeGreaterThan(0);
    expect(dType.items.every((i) => i.eventType === "listing")).toBe(true);
    const badType = await call(admin.GET(req("/api/admin/platform-events?eventType=moon")));
    expect(badType.status).toBe(400);
  });
});
