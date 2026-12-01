/**
 * 六维“最新动态”后台写 API 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：无迁移 066 时写 API 拒绝（503）/ 读空页 → 手工新建（落库草稿）→
 * 发布/下架两态（公开读只见已发布）→ 置顶开关 + 审计 → 编辑/删除写审计。
 * 模式与 tests/evaluation-admin.test.ts 相同：直接调用路由处理器。
 * 注意：迁移 066 在首个测试后才应用（先测“无迁移”拒绝），其余测试依赖它。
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
import { listPublishedUpdates } from "@/lib/evaluation-updates";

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
const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

const createBody = (over: Record<string, unknown> = {}) => ({
  platformSlug: "stake",
  module: "betting",
  channel: "x",
  kind: "official",
  title: "Stake 新动态",
  summary: "摘要",
  url: "https://x.com/Stake/status/200",
  mediaUrl: null,
  publishedAt: "2026-12-01T13:45:00Z",
  verified: true,
  ...over,
});

describe("六维最新动态后台写 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    // 只应用 063（evaluation_audit）；066 故意留到首个测试之后应用。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-063-six-dim-evaluation-20261201.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("无迁移 066 时写 API 拒绝（503），读列表返回空页不 500", async () => {
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody())));
    expect(r.status).toBe(503);
    expect(r.body.error?.code).toBe("MIGRATION");
    const list = await call(create.GET(req("/api/admin/evaluation/updates")));
    expect(list.status).toBe(200);
    const d = list.body.data as { items: unknown[]; total: number };
    expect(d.items).toEqual([]);
    expect(d.total).toBe(0);
    // 应用迁移 066，后续测试依赖它。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"), "utf8"));
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(0);
  });

  it("手工新建动态：落库为草稿；公开读不可见；审计有 update_create 行", async () => {
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody())));
    expect(r.status).toBe(200);
    const id = (r.body.data as { id: number }).id;
    expect(typeof id).toBe("number");
    const row = db.prepare(`SELECT status FROM evaluation_updates WHERE id = ?`).get(id) as { status: string };
    expect(row.status).toBe("draft");
    const page = await listPublishedUpdates(makeD1(db), { brand: "stake" });
    expect(page.items).toEqual([]);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_create'")).toBe(1);
  });

  it("发布/下架两态：发布后公开可见，下架后立即不可见；审计有 update_publish / update_unpublish 行", async () => {
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody({ url: "https://x.com/Stake/status/201", title: "第二条" }))));
    const id = (r.body.data as { id: number }).id;
    const publish = await import("@/app/api/admin/evaluation/updates/[id]/publish/route");
    const p = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    expect(p.status).toBe(200);
    expect((p.body.data as { status: string }).status).toBe("published");
    let page = await listPublishedUpdates(makeD1(db), { brand: "stake" });
    expect(page.items.map((i) => i.id)).toContain(id);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_publish'")).toBe(1);
    // 重复发布幂等：不重复写审计。
    const p2 = await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    expect(p2.status).toBe(200);
    expect((p2.body.data as { already: boolean }).already).toBe(true);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_publish'")).toBe(1);
    const unpublish = await import("@/app/api/admin/evaluation/updates/[id]/unpublish/route");
    const u = await call(unpublish.POST(req("/x"), ctx({ id: String(id) })));
    expect(u.status).toBe(200);
    expect((u.body.data as { status: string }).status).toBe("draft");
    page = await listPublishedUpdates(makeD1(db), { brand: "stake" });
    expect(page.items.map((i) => i.id)).not.toContain(id);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_unpublish'")).toBe(1);
  });

  it("置顶开关：置顶/取消置顶翻转 is_pinned；审计有 update_sort 行", async () => {
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody({ url: "https://x.com/Stake/status/202", title: "第三条" }))));
    const id = (r.body.data as { id: number }).id;
    const publish = await import("@/app/api/admin/evaluation/updates/[id]/publish/route");
    await call(publish.POST(req("/x"), ctx({ id: String(id) })));
    const pin = await import("@/app/api/admin/evaluation/updates/[id]/pin/route");
    const p1 = await call(pin.POST(json({}), ctx({ id: String(id) })));
    expect(p1.status).toBe(200);
    expect((p1.body.data as { isPinned: boolean }).isPinned).toBe(true);
    const row = db.prepare(`SELECT is_pinned AS p FROM evaluation_updates WHERE id = ?`).get(id) as { p: number };
    expect(row.p).toBe(1);
    const p2 = await call(pin.POST(json({ pinned: false }), ctx({ id: String(id) })));
    expect((p2.body.data as { isPinned: boolean }).isPinned).toBe(false);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_sort'")).toBe(2);
  });

  it("编辑写审计：改标题写 update_edit 行；改发布时间须留原因字段", async () => {
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody({ url: "https://x.com/Stake/status/203", title: "第四条" }))));
    const id = (r.body.data as { id: number }).id;
    const detail = await import("@/app/api/admin/evaluation/updates/[id]/route");
    const u = await call(
      detail.PUT(json({ title: "第四条（已修订）", publishedAt: "2026-12-01T14:00:00Z", reason: "原文时间误标" }, "PUT"), ctx({ id: String(id) })),
    );
    expect(u.status).toBe(200);
    expect((u.body.data as { changed: number }).changed).toBe(2);
    const row = db.prepare(`SELECT title, published_at AS p FROM evaluation_updates WHERE id = ?`).get(id) as { title: string; p: string };
    expect(row.title).toBe("第四条（已修订）");
    expect(row.p).toBe("2026-12-01T14:00:00.000Z");
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_edit'")).toBe(2);
    // 非法字段值 → 400，不写库。
    const bad = await call(detail.PUT(json({ url: "not-a-url" }, "PUT"), ctx({ id: String(id) })));
    expect(bad.status).toBe(400);
    const row2 = db.prepare(`SELECT url FROM evaluation_updates WHERE id = ?`).get(id) as { url: string };
    expect(row2.url).toBe("https://x.com/Stake/status/203");
  });

  it("删除写审计：删后不可见 + update_delete 行；账号删除不删历史动态", async () => {
    // 动态删除。
    const create = await import("@/app/api/admin/evaluation/updates/route");
    const r = await call(create.POST(json(createBody({ url: "https://x.com/Stake/status/204", title: "第五条" }))));
    const id = (r.body.data as { id: number }).id;
    const detail = await import("@/app/api/admin/evaluation/updates/[id]/route");
    const d = await call(detail.DELETE(req("/x"), ctx({ id: String(id) })));
    expect(d.status).toBe(200);
    expect((db.prepare(`SELECT COUNT(*) AS c FROM evaluation_updates WHERE id = ?`).get(id) as { c: number }).c).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_delete'")).toBe(1);
    // 账号删除：历史动态保留（account_id 不置空）。
    const acc = await import("@/app/api/admin/evaluation/accounts/route");
    const a = await call(acc.POST(json({ platformSlug: "stake", module: "betting", channel: "x", handle: "@Stake", url: "https://x.com/Stake", isOfficial: true, autoPublish: true, status: "active" })));
    expect(a.status).toBe(200);
    const accId = (a.body.data as { id: number }).id;
    db.prepare(`INSERT INTO evaluation_updates (platform_slug, module, account_id, channel, kind, title, url, published_at, status, verified) VALUES ('stake','betting',?,'x','official','绑账号的动态','https://x.com/Stake/status/205','2026-12-01T15:00:00Z','published',1)`).run(accId);
    const accDel = await import("@/app/api/admin/evaluation/accounts/[id]/route");
    const del = await call(accDel.DELETE(req("/x"), ctx({ id: String(accId) })));
    expect(del.status).toBe(200);
    expect((db.prepare(`SELECT COUNT(*) AS c FROM evaluation_accounts WHERE id = ?`).get(accId) as { c: number }).c).toBe(0);
    const kept = db.prepare(`SELECT account_id AS a FROM evaluation_updates WHERE url = 'https://x.com/Stake/status/205'`).get() as { a: number };
    expect(kept.a).toBe(accId);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'account_delete'")).toBe(1);
  });
});
