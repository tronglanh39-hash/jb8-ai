/**
 * 内容去重第二道定向测试（vitest + node:sqlite 内存 D1 替身）。
 * 背景：Binance 跨渠道重复 6 组（2026-12-09 诊断）——TG 腿把帖内嵌公告链接
 * 入库、回填腿把同一帖以 t.me 链接入库，URL 去重拦不住。修法 A：在导入
 * API 的 P0-1 URL 预查后加一道——同平台、publishedAt ±2h 窗口内标题归一化
 * 相同即跳过（记 skippedContentDuplicate，不入库）；日期精度行（一方为
 * UTC 午夜 00:00:00）同日历日也判重；标题尾部日期后缀保留。
 * 模式与 tests/evaluation-updates-import-p0.test.ts 相同：直接调用路由处理器。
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

const { db, cookieJar } = await import("./fake-d1");
import { normalizeUpdateTitle, isContentDuplicateWindow } from "@/lib/evaluation-updates-import";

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
  channel: "telegram",
  accountHandle: "@binance_announcements",
  kind: "official",
  title: "Binance Will Add 3 bStocks to Its Stock Token Trading - 2026-12-09",
  summary: "摘要",
  url: "https://t.me/binance_announcements/9213",
  mediaUrl: null,
  publishedAt: "2026-12-08T09:33:38Z",
  verified: true,
  ...over,
});

function seed(over: Record<string, unknown> = {}) {
  const row = {
    platformSlug: "binance",
    module: "cex",
    channel: "telegram",
    kind: "official",
    title: "Binance Will Add 3 bStocks to Its Stock Token Trading - 2026-12-09",
    summary: "摘要",
    url: "https://www.binance.com/en/support/announcement/detail/f06c83e4cb8c49b49920120335584004",
    mediaUrl: null,
    publishedAt: "2026-12-08T09:33:38Z",
    status: "published",
    verified: 1,
    ...over,
  };
  db.prepare(
    `INSERT INTO evaluation_updates
       (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status, verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.platformSlug, row.module, row.channel, row.kind, row.title, row.summary,
    row.url, row.mediaUrl, row.publishedAt, row.status, row.verified,
  );
}

type Stats = {
  items: number;
  publishable: number;
  published: number;
  drafts: number;
  skippedDuplicate: number;
  skippedContentDuplicate: number;
};

describe("内容去重第二道（导入路径）", () => {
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

  it("同平台同标题同时间跳过（复现 Binance 469/501：公告 URL 版已在库，t.me 版跳过）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed();
    const doc = { batch: "20261209-01", items: [item()] };
    const dry = await call(imp.POST(json({ doc, dryRun: true })));
    expect(dry.status).toBe(200);
    const dd = dry.body.data as Stats;
    expect(dd.publishable).toBe(0);
    expect(dd.skippedContentDuplicate).toBe(1);
    expect(dd.skippedDuplicate).toBe(0);
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(0);
    expect(d.skippedContentDuplicate).toBe(1);
    expect(d.skippedDuplicate).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(1);
  });

  it("不同平台同标题不跳过", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed();
    const doc = {
      batch: "20261209-02",
      items: [item({ platformSlug: "bybit", accountHandle: "@Bybit", url: "https://www.bybit.com/blog/same-title" })],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(1);
    expect(d.skippedContentDuplicate).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(2);
  });

  it("窗口外（5 小时，均为精确时间）不跳过", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed();
    const doc = {
      batch: "20261209-03",
      items: [item({ url: "https://t.me/binance_announcements/9300", publishedAt: "2026-12-08T14:33:38Z" })],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(1);
    expect(d.skippedContentDuplicate).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(2);
  });

  it("标题仅尾部日期不同不跳过（不同事件）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed();
    const doc = {
      batch: "20261209-04",
      items: [
        item({
          url: "https://t.me/binance_announcements/9301",
          title: "Binance Will Add 3 bStocks to Its Stock Token Trading - 2026-12-08",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(1);
    expect(d.skippedContentDuplicate).toBe(0);
  });

  it("日期精度行同日跳过（复现 HK 升级 239/201：一方 00:00:00，相差 5 小时仍同组）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed({ title: "HK 股票交易升级", publishedAt: "2026-12-04T00:00:00Z", channel: "blog" });
    const doc = {
      batch: "20261209-05",
      items: [
        item({
          url: "https://t.me/binance_announcements/9200",
          title: "HK 股票交易升级",
          publishedAt: "2026-12-04T05:02:29Z",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(0);
    expect(d.skippedContentDuplicate).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(1);
  });

  it("同批双腿：先到入库，后到跳过（库里查不到时与批内已接纳条比对）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const doc = {
      batch: "20261209-06",
      items: [
        item({
          channel: "telegram",
          accountHandle: "binance_announcements",
          url: "https://www.binance.com/en/support/announcement/detail/f06c83e4cb8c49b49920120335584004",
        }),
        item(),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(1);
    expect(d.skippedContentDuplicate).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(1);
  });

  it("草稿态已有行也挡（不限 status，已发布与草稿都算）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed({ status: "draft" });
    const doc = { batch: "20261209-07", items: [item()] };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(0);
    expect(d.skippedContentDuplicate).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(1);
  });

  it("归一化：全角/大小写/标点差异仍判重", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    seed();
    const doc = {
      batch: "20261209-08",
      items: [
        item({
          title: "ＢＩＮＡＮＣＥ　Ｗｉｌｌ　Ａｄｄ　３　ｂＳｔｏｃｋｓ，ｔｏ　Ｉｔｓ　Ｓｔｏｃｋ　Ｔｏｋｅｎ　Ｔｒａｄｉｎｇ－２０２６－１２－０９",
        }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.published).toBe(0);
    expect(d.skippedContentDuplicate).toBe(1);
  });

  it("与 P0-1 叠加：URL 重复 + 内容重复 + 新条各计其数", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const hist = db.prepare(
      `INSERT INTO evaluation_updates
         (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status, verified)
       VALUES ('binance','cex','blog','official','历史','摘要',?,NULL,'2026-12-01T00:00:00Z','published',1)`,
    );
    for (let i = 0; i < 200; i++) hist.run(`https://www.binance.com/blog/history-${i}`);
    seed({ title: "叠加目标", publishedAt: "2026-12-07T10:00:00Z", url: "https://www.binance.com/blog/history-999" });
    const doc = {
      batch: "20261209-09",
      items: [
        item({ url: "https://www.binance.com/blog/history-42", title: "重复条", publishedAt: "2026-12-07T10:00:00Z" }),
        item({ url: "https://t.me/binance_announcements/9400", title: "叠加目标", publishedAt: "2026-12-07T10:00:00Z" }),
        item({ url: "https://www.binance.com/blog/fresh-9", title: "新条", publishedAt: "2026-12-07T10:00:00Z" }),
      ],
    };
    const r = await call(imp.POST(json({ doc })));
    expect(r.status).toBe(200);
    const d = r.body.data as Stats;
    expect(d.items).toBe(3);
    expect(d.published).toBe(1);
    expect(d.skippedDuplicate).toBe(1);
    expect(d.skippedContentDuplicate).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_updates")).toBe(202);
  });
});

describe("标题归一化与时间窗（纯函数）", () => {
  it("normalizeUpdateTitle：去标点/空白、小写、NFKC，尾部日期保留", () => {
    expect(normalizeUpdateTitle("Binance Will Add 3 bStocks - 2026-12-09")).toBe(
      "binancewilladd3bstocks20261209",
    );
    expect(normalizeUpdateTitle("Binance Will Add 3 bStocks - 2026-12-08")).not.toBe(
      normalizeUpdateTitle("Binance Will Add 3 bStocks - 2026-12-09"),
    );
    expect(normalizeUpdateTitle("Ｂｉｎａｎｃｅ　Ｗｉｌｌ")).toBe("binancewill");
    expect(normalizeUpdateTitle("  A、B、C  ")).toBe("abc");
    expect(normalizeUpdateTitle("!!!")).toBe("");
  });

  it("isContentDuplicateWindow：±2h 含边界；午夜同日放宽；异日不放宽", () => {
    expect(isContentDuplicateWindow("2026-12-08T09:33:38Z", "2026-12-08T11:33:38Z")).toBe(true);
    expect(isContentDuplicateWindow("2026-12-08T09:33:38Z", "2026-12-08T11:33:39Z")).toBe(false);
    expect(isContentDuplicateWindow("2026-12-04T00:00:00Z", "2026-12-04T05:02:29Z")).toBe(true);
    expect(isContentDuplicateWindow("2026-12-04T05:02:29Z", "2026-12-04T00:00:00Z")).toBe(true);
    expect(isContentDuplicateWindow("2026-12-04T00:00:00Z", "2026-12-05T05:02:29Z")).toBe(false);
    expect(isContentDuplicateWindow("2026-12-08T09:33:38Z", "2026-12-08T14:33:38Z")).toBe(false);
    expect(isContentDuplicateWindow("not-a-date", "2026-12-08T09:33:38Z")).toBe(false);
  });
});
