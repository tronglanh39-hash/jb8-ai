/**
 * 六维“最新动态”导入与公开读实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：导入校验（整批拒绝/点名）→ 账号导入注意事项（4 处）→
 * 真实 accounts.json（v1 349 条）+ 补充批（71 条）upsert →
 * 真实动态批次（53 条）dryRun 分流（可发布 9 / 草稿 44）与去重 →
 * 公开读只读已发布 + 置顶（最多 3 条）+ 游标分页 + 缺表回退。
 * 模式与 tests/evaluation-admin.test.ts 相同：直接调用路由处理器。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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
const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

const DATA = path.resolve(process.cwd(), "../data-files/six-dim-impl-20261201");
const BATCH = path.resolve(process.cwd(), "../data-files/web-info-collection-20261201/updates/updates-20261201-13.json");
const accountsDoc = () => JSON.parse(fs.readFileSync(path.join(DATA, "accounts.json"), "utf8")) as Record<string, unknown>;
const supplementDoc = () => JSON.parse(fs.readFileSync(path.join(DATA, "accounts-supplement.json"), "utf8")) as Record<string, unknown>;
const batchDoc = () => JSON.parse(fs.readFileSync(BATCH, "utf8")) as Record<string, unknown>;

const goodItem = (over: Record<string, unknown> = {}) => ({
  platformSlug: "stake",
  module: "betting",
  channel: "x",
  accountHandle: "@Stake",
  kind: "official",
  title: "Stake 新动态",
  summary: "摘要",
  url: "https://x.com/Stake/status/100",
  mediaUrl: null,
  publishedAt: "2026-12-01T13:45:00Z",
  verified: true,
  ...over,
});

describe("六维最新动态导入与公开读（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-063-six-dim-evaluation-20261201.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("公开读：迁移未应用时回退空态，不 500", async () => {
    const empty = new DatabaseSync(":memory:");
    const page = await listPublishedUpdates(makeD1(empty), {});
    expect(page).toEqual({ items: [], nextCursor: null });
  });

  it("动态导入校验：标题/链接/渠道/类型/发布时间非法 → 400，整批不写", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const bad = {
      batch: "20261201-99",
      items: [
        goodItem({ title: "" }),
        goodItem({ url: "not-a-url", platformSlug: "stake", title: "T2" }),
        goodItem({ channel: "tiktok", platformSlug: "stake", title: "T3" }),
        goodItem({ kind: "rumor", platformSlug: "stake", title: "T4" }),
        goodItem({ publishedAt: "not-a-date", platformSlug: "stake", title: "T5" }),
      ],
    };
    const r = await call(imp.POST(json({ doc: bad, dryRun: true })));
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toContain("title");
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(0);
  });

  it("动态导入校验：platformSlug 不在 43 家内 → 400 点名", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const bad = { batch: "20261201-99", items: [goodItem({ platformSlug: "gmgn" })] };
    const r = await call(imp.POST(json({ doc: bad, dryRun: true })));
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toContain("gmgn");
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(0);
  });

  it("账号导入注意事项：Coinbase TG / MetaMask TG / Binance discord.gg/binance → 400", async () => {
    const imp = await import("@/app/api/admin/evaluation/accounts/import/route");
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ platformSlug: "coinbase", module: "cex", channel: "telegram", handle: "@coinbase", url: "https://t.me/coinbase" }, "Coinbase"],
      [{ platformSlug: "metamask", module: "dex", channel: "telegram", handle: "@metamask", url: "https://t.me/metamask" }, "MetaMask"],
      [{ platformSlug: "binance", module: "cex", channel: "discord", handle: "Binance", url: "https://discord.gg/binance" }, "discord.gg/binance"],
    ];
    for (const [row, needle] of cases) {
      const r = await call(imp.POST(json({ doc: { accounts: [row] }, dryRun: true })));
      expect(r.status).toBe(400);
      expect(r.body.error?.message).toContain(needle);
    }
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts")).toBe(0);
  });

  it("账号导入注意事项：Bitget @bitgetglobal → 警告 + isOfficial 降为 false（不拒绝）", async () => {
    const imp = await import("@/app/api/admin/evaluation/accounts/import/route");
    const row = { platformSlug: "bitget", module: "cex", channel: "x", handle: "@bitgetglobal", url: "https://twitter.com/bitgetglobal", isOfficial: true, autoPublish: true, status: "active" };
    const r = await call(imp.POST(json({ doc: { accounts: [row] }, dryRun: true })));
    expect(r.status).toBe(200);
    const d = r.body.data as { warnings: string[] };
    expect(d.warnings.length).toBe(1);
    expect(d.warnings[0]).toContain("@bitgetglobal");
    // 提交后落库为 isOfficial=0（降级生效）。
    const r2 = await call(imp.POST(json({ doc: { accounts: [row] } })));
    expect(r2.status).toBe(200);
    const saved = db.prepare(`SELECT is_official AS o, auto_publish AS a FROM evaluation_accounts WHERE handle = '@bitgetglobal'`).get() as { o: number; a: number };
    expect(saved.o).toBe(0);
    expect(saved.a).toBe(1); // 只降 isOfficial，不动 autoPublish（autoPublish 仅在 verified 且官方时生效）
    // 清理该行，后续真实导入计数不受影响。
    db.prepare(`DELETE FROM evaluation_accounts WHERE handle = '@bitgetglobal'`).run();
  });

  it("账号导入 dryRun（真实 accounts.json）：349 条 / 新增 349 / 更新 0 / 0 警告，不写库", async () => {
    const imp = await import("@/app/api/admin/evaluation/accounts/import/route");
    const r = await call(imp.POST(json({ doc: accountsDoc(), dryRun: true })));
    expect(r.status).toBe(200);
    const d = r.body.data as { accounts: number; inserted: number; updated: number; warnings: string[] };
    expect(d.accounts).toBe(349);
    expect(d.inserted).toBe(349);
    expect(d.updated).toBe(0);
    expect(d.warnings).toEqual([]);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts")).toBe(0);
  });

  it("账号导入提交（真实 accounts.json）：349 行；重导入 0 新增 349 更新", async () => {
    const imp = await import("@/app/api/admin/evaluation/accounts/import/route");
    const r = await call(imp.POST(json({ doc: accountsDoc() })));
    expect(r.status).toBe(200);
    const d = r.body.data as { accounts: number; inserted: number; updated: number };
    expect(d.accounts).toBe(349);
    expect(d.inserted).toBe(349);
    expect(d.updated).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts")).toBe(349);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts WHERE is_official = 1")).toBe(333);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts WHERE is_official = 0")).toBe(16);
    const again = await call(imp.POST(json({ doc: accountsDoc(), dryRun: true })));
    const d2 = again.body.data as { inserted: number; updated: number };
    expect(d2.inserted).toBe(0);
    expect(d2.updated).toBe(349);
  });

  it("账号补充批导入：71 条 / 新增 70 / 更新 1；总 419 行；imToken 博客 url 已修正", async () => {
    const imp = await import("@/app/api/admin/evaluation/accounts/import/route");
    const r = await call(imp.POST(json({ doc: supplementDoc() })));
    expect(r.status).toBe(200);
    const d = r.body.data as { accounts: number; inserted: number; updated: number };
    expect(d.accounts).toBe(71);
    expect(d.inserted).toBe(70);
    expect(d.updated).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts")).toBe(419);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_accounts WHERE is_official = 1")).toBe(403);
    const im = db.prepare(`SELECT url FROM evaluation_accounts WHERE platform_slug = 'imtoken' AND channel = 'blog'`).all() as Array<{ url: string }>;
    expect(im.length).toBe(1);
    expect(im[0].url).toBe("https://token.im/blog");
  });

  it("动态导入 dryRun（真实首批批次）：53 条 / 可发布 45 / 草稿 8 / 跳过 0，不写库", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const r = await call(imp.POST(json({ doc: batchDoc(), dryRun: true })));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: number; publishable: number; drafts: number; skippedDuplicate: number };
    expect(d.items).toBe(53);
    expect(d.publishable).toBe(45);
    expect(d.drafts).toBe(d.items - d.publishable);
    expect(d.skippedDuplicate).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(0);
  });

  it("动态导入提交：53 行 / 45 已发布；重导入 0 新增 53 跳过；审计有 update_import 行", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const r = await call(imp.POST(json({ doc: batchDoc() })));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: number; published: number; drafts: number; skippedDuplicate: number };
    expect(d.items).toBe(53);
    expect(d.published).toBe(45);
    expect(d.drafts).toBe(d.items - d.published);
    expect(d.skippedDuplicate).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(53);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates WHERE status = 'published'")).toBe(45);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates WHERE status = 'draft'")).toBe(d.items - d.published);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'update_import'")).toBe(1);
    const again = await call(imp.POST(json({ doc: batchDoc(), dryRun: true })));
    const d2 = again.body.data as { publishable: number; drafts: number; skippedDuplicate: number };
    expect(d2.publishable).toBe(0);
    expect(d2.drafts).toBe(0);
    expect(d2.skippedDuplicate).toBe(53);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(53);
  });

  it("公开读：只读已发布；置顶在前（最多 3 条）；第 4 条置顶仍进时间流；游标分页无重复无遗漏", async () => {
    // 合成数据（stake 品牌，与真实批次的 CEX/DEX 品牌隔离）：15 条已发布 + 1 草稿 + 1 归档。
    const ins = db.prepare(`INSERT INTO evaluation_updates (platform_slug, module, channel, kind, title, url, published_at, status, sort_order, is_pinned, verified) VALUES ('stake','betting','x','official',?, ?, ?, ?, 0, ?, 1)`);
    const ids: number[] = [];
    for (let i = 0; i < 17; i++) {
      const at = `2026-12-01T${String(10 + Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00Z`;
      const r = ins.run(`合成动态 ${i}`, `https://x.com/Stake/status/s${i}`, at, i < 15 ? "published" : i === 15 ? "draft" : "archived", 0);
      if (i < 15) ids.push(Number((r as unknown as { lastInsertRowid: number }).lastInsertRowid));
    }
    // 置顶其中 4 条（最新 4 条已发布）。
    const pinnedIds = ids.slice(-4);
    for (const id of pinnedIds) {
      db.prepare(`UPDATE evaluation_updates SET is_pinned = 1 WHERE id = ?`).run(id);
    }
    const page1 = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 10 });
    // 首屏：3 条置顶在前（置顶区）+ 10 条时间流；第 4 条置顶不在置顶区，
    // 而在时间流最前（时间流排除的只是置顶区那 3 条）。
    expect(page1.items.slice(0, 3).every((i) => i.isPinned)).toBe(true);
    expect(page1.items.filter((i) => i.isPinned).length).toBe(4);
    expect(page1.items[3].id).toBe(pinnedIds[0]); // 第 4 条置顶 = 时间流首条
    expect(page1.items.length).toBe(13);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 10, cursor: page1.nextCursor });
    // 时间流共 12 条（15 已发布 − 置顶区 3 条）；第二页 2 条。
    expect(page2.items.length).toBe(2);
    expect(page2.nextCursor).toBeNull();
    const allIds = [...page1.items, ...page2.items].map((i) => i.id);
    expect(new Set(allIds).size).toBe(15);
    expect(allIds).toHaveLength(15);
    // 草稿/归档不可见。
    const all = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 50 });
    expect(all.items.length).toBe(15);
  });

  it("游标格式：两段 published_at|id 也可解析，与三段游标同页", async () => {
    const page1 = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 5 });
    expect(page1.nextCursor).not.toBeNull();
    const lastTime = page1.items.filter((i) => !i.isPinned).at(-1);
    expect(lastTime).toBeTruthy();
    const twoPart = `${lastTime!.publishedAt}|${lastTime!.id}`;
    const viaTwo = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 5, cursor: twoPart });
    const viaThree = await listPublishedUpdates(makeD1(db), { brand: "stake", limit: 5, cursor: page1.nextCursor });
    expect(viaTwo.items.map((i) => i.id)).toEqual(viaThree.items.map((i) => i.id));
    expect(viaTwo.nextCursor).toBe(viaThree.nextCursor);
  });
});
