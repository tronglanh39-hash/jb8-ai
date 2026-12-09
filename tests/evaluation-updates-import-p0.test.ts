/**
 * 1102 缓解 P0 定向测试（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：P0-1 去重只查本批 URL（品牌已有 200 条历史时仍精确）→ P0-3 导入
 * 翻译全改 pending 入队（请求内无同步 published 行）→ P0-4 运行记录一次
 * batch 写 s+1 行 → P0-2 提交自带全量校验（非法批直接提交 400、零写，
 * 脚本不再需要 dryRun 预检）→ 定时扫覆盖 hot 条。
 * 模式与 tests/evaluation-updates.test.ts 相同：直接调用路由处理器。
 */
import { describe, expect, it, vi, beforeAll, beforeEach } from "vitest";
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
import { sweepUpdateTranslations } from "@/lib/update-translations";
import type { AiBinding } from "@/lib/workers-ai";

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

const item = (over: Record<string, unknown> = {}) => ({
  platformSlug: "binance",
  module: "cex",
  channel: "x",
  accountHandle: "@Binance",
  kind: "official",
  title: "Binance 新动态",
  summary: "摘要",
  url: "https://www.binance.com/blog/p0-1",
  mediaUrl: null,
  publishedAt: "2026-12-07T10:00:00Z",
  verified: true,
  ...over,
});

function makeFakeAi(): {
  ai: AiBinding;
  calls: Array<{ text: string; source: string; target: string }>;
} {
  const calls: Array<{ text: string; source: string; target: string }> = [];
  const ai: AiBinding = {
    async run(_model: string, inputs: Record<string, unknown>) {
      calls.push({
        text: String(inputs.text ?? ""),
        source: String(inputs.source_lang ?? ""),
        target: String(inputs.target_lang ?? ""),
      });
      return { translated_text: `[${String(inputs.target_lang ?? "")}]${String(inputs.text ?? "")}` };
    },
  };
  return { ai, calls };
}

describe("1102 缓解 P0（导入路径）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-063-six-dim-evaluation-20261201.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-071-platform-major-events-20261201.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-080-evaluation-update-translations-20261203.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  beforeEach(() => {
    db.exec("DELETE FROM evaluation_updates");
    db.exec("DELETE FROM evaluation_update_translations");
    db.exec("DELETE FROM evaluation_collection_runs");
    db.exec("DELETE FROM evaluation_audit");
  });

  it("P0-1：品牌已有 200 条历史 URL 时，去重仍精确（只认本批 URL）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const seed = db.prepare(
      `INSERT INTO evaluation_updates
         (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status, verified)
       VALUES ('binance','cex','blog','official','历史','摘要',?,NULL,'2026-12-01T00:00:00Z','published',1)`,
    );
    for (let i = 0; i < 200; i++) seed.run(`https://www.binance.com/blog/history-${i}`);
    const doc = {
      batch: "20261207-01",
      items: [
        item({ url: "https://www.binance.com/blog/history-42", title: "重复条" }),
        item({ url: "https://www.binance.com/blog/history-420", title: "前缀近似条（应判新）" }),
        item({ url: "https://www.binance.com/blog/fresh-1", title: "新条" }),
        item({
          platformSlug: "bybit",
          module: "cex",
          accountHandle: "@Bybit",
          url: "https://www.bybit.com/blog/fresh-1",
          title: "Bybit 新条",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: number; published: number; drafts: number; skippedDuplicate: number };
    expect(d.items).toBe(4);
    expect(d.published).toBe(3);
    expect(d.skippedDuplicate).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(203);
    // 重导入同一批：全部跳过。
    const again = await call(imp.POST(json({ doc, dryRun: true })));
    const d2 = again.body.data as { publishable: number; drafts: number; skippedDuplicate: number };
    expect(d2.publishable).toBe(0);
    expect(d2.drafts).toBe(0);
    expect(d2.skippedDuplicate).toBe(4);
  });

  it("P0-3：导入已发布条全部插 pending 行，不在请求内同步译完", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const doc = {
      batch: "20261207-02",
      items: [
        item({ url: "https://www.binance.com/blog/p03-1", title: "中文标题一" }),
        item({
          platformSlug: "bybit",
          module: "cex",
          accountHandle: "@Bybit",
          url: "https://www.bybit.com/blog/p03-1",
          title: "中文标题二",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    expect((r.body.data as { published: number }).published).toBe(2);
    // 每条 9 个目标语种 pending 行，共 18 行；同步 published 行为 0。
    expect(count("SELECT COUNT(*) AS c FROM evaluation_update_translations WHERE status = 'pending'")).toBe(18);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_update_translations WHERE status = 'published'")).toBe(0);
  });

  it("P0-4：成功后运行记录写 s+1 行（每品牌 + 全站汇总），计数正确", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const doc = {
      batch: "20261207-03",
      items: [
        // 标题须互不相同：内容去重第二道会把同平台同标题 ±2h 内条目判重。
        item({ url: "https://www.binance.com/blog/p04-1", title: "P0-4 标题一" }),
        item({ url: "https://www.binance.com/blog/p04-2", title: "P0-4 标题二", verified: false }),
        item({
          platformSlug: "bybit",
          module: "cex",
          accountHandle: "@Bybit",
          url: "https://www.bybit.com/blog/p04-1",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const rows = db
      .prepare(
        `SELECT platform_slug AS slug, status, items_published AS p, items_draft AS d, items_skipped AS s
         FROM evaluation_collection_runs WHERE batch = '20261207-03' ORDER BY platform_slug`,
      )
      .all() as Array<{ slug: string; status: string; p: number; d: number; s: number }>;
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ slug: "", status: "success", p: 2, d: 1, s: 0 });
    expect(rows[1]).toEqual({ slug: "binance", status: "success", p: 1, d: 1, s: 0 });
    expect(rows[2]).toEqual({ slug: "bybit", status: "success", p: 1, d: 0, s: 0 });
  });

  it("P0-2：提交自带全量校验——非法批直接提交 400、零写（脚本不再需要 dryRun 预检）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const bad = { batch: "20261207-99", items: [item({ title: "" })] };
    const r = await call(imp.POST(json({ doc: bad })));
    expect(r.status).toBe(400);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(0);
    // 校验失败记一行 failed 运行记录。
    expect(
      count("SELECT COUNT(*) AS c FROM evaluation_collection_runs WHERE batch = '20261207-99' AND status = 'failed'"),
    ).toBe(1);
  });

  it("定时扫：hot 条缺译文也被补译（导入全改 pending 后 hot 不再依赖同步翻译）", async () => {
    const d1 = makeD1(db);
    const info = db
      .prepare(
        `INSERT INTO evaluation_updates
           (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status)
         VALUES ('binance','cex','blog','hot','Gate.io 完成下架与回购','Gate.io 已完成下架','https://www.binance.com/blog/hot-1',NULL,?, 'published')`,
      )
      .run(new Date().toISOString());
    const hotId = Number(info.lastInsertRowid);
    const { ai } = makeFakeAi();
    const out = await sweepUpdateTranslations(ai, d1);
    expect(out.ok).toBe(true);
    expect(out.checked).toBe(1);
    expect(out.translated).toBe(9);
    expect(
      count(
        `SELECT COUNT(*) AS c FROM evaluation_update_translations WHERE update_id = ${hotId} AND status = 'published'`,
      ),
    ).toBe(9);
  });
});
