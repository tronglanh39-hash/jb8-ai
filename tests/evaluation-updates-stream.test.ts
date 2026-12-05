/**
 * Lane C 右列实时推送 + 采集状态实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：
 *  - SSE 端点：新行 5 秒内推送（测试用环境变量把轮询压到 50ms 计时）、
 *    55 秒 done（测试用 TTL 300ms 计时）、重连 since 回放不丢不重、
 *    超限 429；非法参数 400；缺 brand 400。
 *  - 公开读扩展：lastCollectedAt / lastRunStatus（成功行、失败行、
 *    表未建回退 MAX(collected_at)、全空为 null）。
 *  - 导入写运行行：提交成功写 success 行（每品牌 + 全站汇总 '' 行），
 *    校验失败写 failed 行；dryRun 不写行。
 *  - 前端降级逻辑（纯函数级——本仓库 vitest 环境为 node、无 jsdom，
 *    挂载组件的浏览器级验证留待部署后真机复验，见文件末尾注释）：
 *    合并去重 + 置顶在前 + 恒 5 条、退避序列 1s→2s→5s→30s、
 *    满 3 次失败进轮询、“更新于”绝对时间格式。
 * 模式与 tests/evaluation-updates.test.ts 相同：共享 fake-d1 内存库 +
 * 直接调用路由处理器；迁移 066 / 071 用仓库真实迁移文件建表。
 */
import { describe, expect, it, vi, beforeAll, afterEach } from "vitest";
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
import { GET as streamGET, resetUpdatesStreamLimitsForTests } from "@/app/api/evaluation/updates/stream/route";
import { GET as getUpdates } from "@/app/api/evaluation/updates/route";
import type { UpdateItem } from "@/lib/evaluation-updates";
import {
  mergeLiveItems,
  nextReconnectDelayMs,
  shouldStartPolling,
  formatLastCollected,
  liveCursorFor,
  JUST_NOW_MS,
} from "@/components/evaluation/PlatformUpdatesLive";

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

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

let seedCounter = 0;
function seedUpdate(overrides: Record<string, unknown> = {}) {
  const n = seedCounter++;
  const row = {
    platform_slug: "stake",
    module: "betting",
    account_id: null,
    channel: "x",
    kind: "official",
    title: `动态标题 ${n}`,
    summary: `摘要 ${n}`,
    url: `https://x.com/stake/status/${2000 + n}`,
    media_url: null,
    published_at: "2026-12-01T10:00:00.000Z",
    collected_at: "2026-12-01T10:05:00.000Z",
    status: "published",
    sort_order: 0,
    is_pinned: 0,
    source_batch: "20261201-13",
    verified: 1,
    ...overrides,
  };
  const info = db.prepare(
    `INSERT INTO evaluation_updates
     (platform_slug, module, account_id, channel, kind, title, summary, url,
      media_url, published_at, collected_at, status, sort_order, is_pinned, source_batch, verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.platform_slug, row.module, row.account_id, row.channel, row.kind,
    row.title, row.summary, row.url, row.media_url, row.published_at,
    row.collected_at, row.status, row.sort_order, row.is_pinned, row.source_batch, row.verified,
  );
  return { ...row, id: Number(info.lastInsertRowid) };
}

function seedRun(over: Record<string, unknown> = {}) {
  const row = {
    platform_slug: "stake",
    batch: "20261201-14",
    status: "success",
    items_published: 3,
    items_draft: 0,
    items_skipped: 0,
    error: null,
    ran_at: "2026-12-01T09:41:00.000Z",
    run_by: "import-api",
    ...over,
  };
  db.prepare(
    `INSERT INTO evaluation_collection_runs
     (platform_slug, batch, status, items_published, items_draft, items_skipped, error, ran_at, run_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.platform_slug, row.batch, row.status, row.items_published, row.items_draft,
    row.items_skipped, row.error, row.ran_at, row.run_by,
  );
  return row;
}

const goodItem = (over: Record<string, unknown> = {}) => ({
  platformSlug: "stake",
  module: "betting",
  channel: "x",
  accountHandle: "@Stake",
  kind: "official",
  title: "Stake 新动态",
  summary: "摘要",
  url: "https://x.com/Stake/status/3000",
  mediaUrl: null,
  publishedAt: "2026-12-01T13:45:00Z",
  verified: true,
  ...over,
});

/** 读 SSE 流直到 predicate(累计文本) 为真或超时；返回累计文本与取消函数。 */
async function readStreamUntil(
  res: Response,
  predicate: (text: string) => boolean,
  timeoutMs = 5000,
): Promise<{ text: string; cancel: () => void }> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let done = false;
  const cancel = () => {
    done = true;
    void reader.cancel().catch(() => undefined);
  };
  const deadline = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`SSE 超时未等到目标事件，已收到：${text.slice(0, 500)}`)), timeoutMs);
  });
  const pump = (async () => {
    while (!done) {
      const { value, done: readerDone } = await reader.read();
      if (readerDone) break;
      text += decoder.decode(value, { stream: true });
      if (predicate(text)) break;
    }
    // 释放读锁：调用方可能继续用新 reader 读尾部（如 done 后确认流关闭）。
    reader.releaseLock();
    return text;
  })();
  const out = await Promise.race([pump, deadline]).catch((e) => {
    cancel();
    throw e;
  });
  return { text: out, cancel };
}

/** 取首个 update 事件的 data JSON。 */
function firstUpdateData(text: string): { items: UpdateItem[]; lastCollectedAt: string | null } | null {
  const m = /event: update\ndata: (\{.*?\})\n\n/.exec(text);
  if (!m) return null;
  return JSON.parse(m[1]) as { items: UpdateItem[]; lastCollectedAt: string | null };
}

describe("Lane C：SSE 实时推送（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-063-six-dim-evaluation-20261201.sql"));
    db.exec(read("database/migration-066-evaluation-updates-20261201.sql"));
    db.exec(read("database/migration-071-platform-major-events-20261201.sql"));
    // 导入路由写运行行要走管理端 guard：建管理员并登录（与
    // tests/evaluation-updates.test.ts 同法）。
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    // 导入自动发布要用的官方账号行。
    db.prepare(
      `INSERT INTO evaluation_accounts
       (platform_slug, module, channel, handle, url, display_name, is_official, auto_publish, status)
       VALUES ('stake', 'betting', 'x', '@Stake', 'https://x.com/Stake', 'Stake', 1, 1, 'active')`,
    ).run();
    // 测试用计时：轮询 50ms、TTL 60 秒（各用例按需覆盖 TTL）。
    process.env.UPDATES_STREAM_POLL_MS = "50";
    process.env.UPDATES_STREAM_TTL_MS = "60000";
    process.env.UPDATES_STREAM_HEARTBEAT_MS = "60000";
  });

  afterEach(() => {
    resetUpdatesStreamLimitsForTests();
    delete process.env.UPDATES_STREAM_MAX_PER_IP;
    delete process.env.UPDATES_STREAM_GLOBAL_MAX;
    process.env.UPDATES_STREAM_TTL_MS = "60000";
  });

  it("参数校验：缺 brand 400、非法 module 400", async () => {
    const noBrand = await streamGET(req("/api/evaluation/updates/stream"));
    expect(noBrand.status).toBe(400);
    const badModule = await streamGET(req("/api/evaluation/updates/stream?brand=stake&module=nope"));
    expect(badModule.status).toBe(400);
  });

  it("SSE：新行在轮询间隔内推送（update 事件含新条目）", async () => {
    const seeded = seedUpdate({ title: "推送前已发布" });
    expect(seeded.id).toBeGreaterThan(0);
    const ac = new AbortController();
    const res = await streamGET(
      req("/api/evaluation/updates/stream?brand=stake&module=betting", { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    // 流建立后 100ms 再插新行 → 最迟下一轮询 tick（50ms）后应推送。
    const insertedAt = Date.now();
    setTimeout(() => {
      seedUpdate({ title: "推送中新动态", published_at: "2026-12-01T11:00:00.000Z" });
    }, 100);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("推送中新动态"),
      5000,
    );
    const pushedAt = Date.now();
    const data = firstUpdateData(text);
    expect(data).not.toBeNull();
    expect(data!.items.some((i) => i.title === "推送中新动态")).toBe(true);
    // 新行入库 → 出现在已打开的页面：本例实测 < 1 秒（设计要求 ≤ 10 秒，
    // 服务端轮询 5 秒 + 客户端立即渲染）。
    expect(pushedAt - insertedAt).toBeLessThan(10_000);
    cancel();
    ac.abort();
  });

  it("SSE 首字节加速：首个事件即 heartbeat，不等 D1 初始化", async () => {
    const ac = new AbortController();
    const res = await streamGET(
      req("/api/evaluation/updates/stream?brand=stake&module=betting", { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("event: heartbeat"),
      5000,
    );
    // 首个事件就是 heartbeat：流一建立即发出，不等回放/D1 初始化。
    // 修前首字节是 25 秒后的 heartbeat（D1 慢时 28–31 秒）。
    expect(text.startsWith("event: heartbeat")).toBe(true);
    cancel();
    ac.abort();
  });

  it("SSE 首字节加速：带 since 回放时 heartbeat 仍先于 update", async () => {
    const first = seedUpdate({ title: "回放基线 hb", published_at: "2026-12-01T10:00:00.000Z" });
    seedUpdate({ title: "回放目标 hb", published_at: "2026-12-01T11:00:00.000Z" });
    const since = `${first.published_at}|${first.id}`;
    const ac = new AbortController();
    const res = await streamGET(
      req(`/api/evaluation/updates/stream?brand=stake&since=${encodeURIComponent(since)}`, { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("回放目标 hb"),
      5000,
    );
    expect(text.indexOf("event: heartbeat")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("event: heartbeat")).toBeLessThan(text.indexOf("event: update"));
    cancel();
    ac.abort();
  });

  it("SSE：服务端 TTL 到期发 done（reason timeout）后关闭", async () => {
    process.env.UPDATES_STREAM_TTL_MS = "300";
    const ac = new AbortController();
    const res = await streamGET(
      req("/api/evaluation/updates/stream?brand=stake", { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes('event: done'),
      5000,
    );
    expect(text).toContain('"reason":"timeout"');
    // done 后流关闭：再读应结束。
    const reader = res.body!.getReader();
    const tail = await reader.read();
    expect(tail.done).toBe(true);
    cancel();
    ac.abort();
  });

  it("SSE：重连带 since 回放 since 之后的新行，不丢不重", async () => {
    const first = seedUpdate({ title: "回放基线", published_at: "2026-12-01T10:00:00.000Z" });
    const second = seedUpdate({ title: "回放目标", published_at: "2026-12-01T11:00:00.000Z" });
    const third = seedUpdate({ title: "回放目标2", published_at: "2026-12-01T12:00:00.000Z" });
    const since = `${first.published_at}|${first.id}`;
    const ac = new AbortController();
    const res = await streamGET(
      req(`/api/evaluation/updates/stream?brand=stake&since=${encodeURIComponent(since)}`, { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("回放目标2"),
      5000,
    );
    const data = firstUpdateData(text);
    expect(data).not.toBeNull();
    const titles = data!.items.map((i) => i.title);
    expect(titles).toContain("回放目标");
    expect(titles).toContain("回放目标2");
    expect(titles).not.toContain("回放基线");
    // 不重：同一条目在一次回放里只出现一次。
    expect(new Set(data!.items.map((i) => i.id)).size).toBe(data!.items.length);
    expect(data!.items.some((i) => i.id === second.id)).toBe(true);
    expect(data!.items.some((i) => i.id === third.id)).toBe(true);
    cancel();
    ac.abort();
  });

  it("SSE：每 IP 并发超限返回 429 JSON", async () => {
    process.env.UPDATES_STREAM_MAX_PER_IP = "1";
    const ac1 = new AbortController();
    const res1 = await streamGET(
      req("/api/evaluation/updates/stream?brand=stake", { signal: ac1.signal }),
    );
    expect(res1.status).toBe(200);
    const res2 = await streamGET(req("/api/evaluation/updates/stream?brand=stake"));
    expect(res2.status).toBe(429);
    const body = (await res2.json()) as { ok: boolean; error?: { code: string } };
    expect(body.ok).toBe(false);
    expect(body.error?.code).toBe("RATE_LIMITED");
    ac1.abort();
    // 连接释放后（abort 触发服务端 cleanup）可再建流；给清理留一点时间。
    await new Promise((r) => setTimeout(r, 50));
    resetUpdatesStreamLimitsForTests();
    const ac3 = new AbortController();
    const res3 = await streamGET(
      req("/api/evaluation/updates/stream?brand=stake", { signal: ac3.signal }),
    );
    expect(res3.status).toBe(200);
    const reader = res3.body!.getReader();
    await reader.cancel().catch(() => undefined);
    ac3.abort();
  });

  it("公开读：lastCollectedAt / lastRunStatus 取最近运行行", async () => {
    seedRun({ ran_at: "2026-12-01T09:41:00.000Z", status: "success" });
    seedRun({ ran_at: "2026-12-01T10:00:00.000Z", status: "failed", error: "导入校验失败" });
    const r = await getUpdates(req("/api/evaluation/updates?brand=stake&limit=5"));
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      ok: boolean;
      data: { lastCollectedAt: string | null; lastRunStatus: string | null };
    };
    // 最近一次是失败，但 lastCollectedAt 仍为上次成功时间。
    expect(body.data.lastCollectedAt).toBe("2026-12-01T09:41:00.000Z");
    expect(body.data.lastRunStatus).toBe("failed");
    // 无运行记录的品牌：回退 MAX(collected_at)。
    const other = await getUpdates(req("/api/evaluation/updates?brand=binance&limit=5"));
    const otherBody = (await other.json()) as {
      ok: boolean;
      data: { lastCollectedAt: string | null; lastRunStatus: string | null };
    };
    expect(otherBody.data.lastCollectedAt).toBeNull();
    expect(otherBody.data.lastRunStatus).toBeNull();
  });

  it("导入：提交成功写 success 行（每品牌 + 全站汇总 '' 行）", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const before = count("SELECT COUNT(*) AS c FROM evaluation_collection_runs");
    const doc = { batch: "20261201-15", items: [goodItem(), goodItem({ url: "https://x.com/Stake/status/3001", title: "第二条" })] };
    const r = await call(imp.POST(json({ doc, dryRun: false })));
    expect(r.status).toBe(200);
    const runs = db
      .prepare(
        `SELECT platform_slug AS slug, status, items_published AS pub, items_draft AS draft
         FROM evaluation_collection_runs WHERE batch = '20261201-15' ORDER BY platform_slug`,
      )
      .all() as Array<{ slug: string; status: string; pub: number; draft: number }>;
    expect(runs.length).toBe(2);
    const brandRow = runs.find((x) => x.slug === "stake")!;
    expect(brandRow.status).toBe("success");
    expect(brandRow.pub).toBe(2);
    expect(brandRow.draft).toBe(0);
    const siteRow = runs.find((x) => x.slug === "")!;
    expect(siteRow.status).toBe("success");
    expect(siteRow.pub).toBe(2);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_collection_runs")).toBe(before + 2);
  });

  it("导入：校验失败写 failed 行；dryRun 不写行", async () => {
    const imp = await import("@/app/api/admin/evaluation/updates/import/route");
    const before = count("SELECT COUNT(*) AS c FROM evaluation_collection_runs");
    const bad = { batch: "20261201-16", items: [goodItem({ title: "" })] };
    const r = await call(imp.POST(json({ doc: bad, dryRun: false })));
    expect(r.status).toBe(400);
    const failed = db
      .prepare(
        `SELECT status, error FROM evaluation_collection_runs WHERE batch = '20261201-16'`,
      )
      .all() as Array<{ status: string; error: string | null }>;
    expect(failed.length).toBe(1);
    expect(failed[0].status).toBe("failed");
    expect(failed[0].error).toBeTruthy();
    const dry = await call(imp.POST(json({ doc: { batch: "20261201-17", items: [goodItem({ url: "https://x.com/Stake/status/3002" })] }, dryRun: true })));
    expect(dry.status).toBe(200);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_collection_runs WHERE batch = '20261201-17'")).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_collection_runs")).toBe(before + 1);
  });
  it("公开读：运行表未建时回退 MAX(collected_at)，不 500", async () => {
    // 本用例放 describe 末尾：DROP TABLE 后本文件不再需要运行表。
    db.exec("DROP TABLE evaluation_collection_runs");
    // 期望值不写死：文件内先行用例（导入）会写入 collected_at 为当前时间的行，
    // 其 MAX 大于种子行的 10:05；回退契约是“等于库内真实 MAX”，现场查库为准。
    const expected = db.prepare(
      "SELECT MAX(collected_at) AS m FROM evaluation_updates WHERE status='published' AND platform_slug='stake'",
    ).get() as { m: string | null };
    const r = await getUpdates(req("/api/evaluation/updates?brand=stake&limit=5"));
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      ok: boolean;
      data: { lastCollectedAt: string | null; lastRunStatus: string | null };
    };
    expect(body.data.lastCollectedAt).toBe(expected.m);
    expect(body.data.lastRunStatus).toBeNull();
  });

});

describe("Lane C：前端降级与合并逻辑（纯函数级）", () => {
  const item = (over: Partial<UpdateItem> = {}): UpdateItem => ({
    id: 1,
    platformSlug: "stake",
    module: "betting",
    channel: "x",
    kind: "official",
    title: "t",
    summary: null,
    url: "https://x.com/s/1",
    mediaUrl: null,
    publishedAt: "2026-12-01T10:00:00.000Z",
    isPinned: false,
    accountHandle: "@Stake",
    ...over,
  });

  it("mergeLiveItems：按 id 去重、置顶在前、新条排时间流之首、恒 5 条", () => {
    const prev = [
      item({ id: 1, publishedAt: "2026-12-01T10:00:00.000Z", isPinned: true }),
      item({ id: 2, publishedAt: "2026-12-01T09:00:00.000Z" }),
      item({ id: 3, publishedAt: "2026-12-01T08:00:00.000Z" }),
      item({ id: 4, publishedAt: "2026-12-01T07:00:00.000Z" }),
      item({ id: 5, publishedAt: "2026-12-01T06:00:00.000Z" }),
    ];
    const incoming = [
      item({ id: 2, publishedAt: "2026-12-01T09:00:00.000Z" }), // 重复：不重复推
      item({ id: 6, publishedAt: "2026-12-01T11:00:00.000Z" }), // 新条
      item({ id: 7, publishedAt: "2026-12-01T05:00:00.000Z" }), // 新条但最旧：进列表后被截掉
    ];
    const { items: next, freshIds } = mergeLiveItems(prev, incoming);
    expect(next.map((i) => i.id)).toEqual([1, 6, 2, 3, 4]);
    expect(freshIds).toEqual([6, 7]);
    expect(next.length).toBe(5);
  });

  it("重连退避：1s → 2s → 5s → 30s 上限；满 3 次失败进轮询", () => {
    expect([
      nextReconnectDelayMs(0),
      nextReconnectDelayMs(1),
      nextReconnectDelayMs(2),
      nextReconnectDelayMs(3),
      nextReconnectDelayMs(99),
    ]).toEqual([1000, 2000, 5000, 30000, 30000]);
    expect(shouldStartPolling(0)).toBe(false);
    expect(shouldStartPolling(2)).toBe(false);
    expect(shouldStartPolling(3)).toBe(true);
    expect(shouldStartPolling(10)).toBe(true);
  });

  it("liveCursorFor：取最新条目的 published_at|id；空列表为空串", () => {
    expect(
      liveCursorFor([
        item({ id: 2, publishedAt: "2026-12-01T09:00:00.000Z" }),
        item({ id: 9, publishedAt: "2026-12-01T11:00:00.000Z" }),
      ]),
    ).toBe("2026-12-01T11:00:00.000Z|9");
    expect(liveCursorFor([])).toBe("");
  });

  it("formatLastCollected：MM-DD HH:mm；JUST_NOW_MS 为 5 分钟", () => {
    expect(formatLastCollected("2026-12-01T09:41:00.000Z")).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(JUST_NOW_MS).toBe(5 * 60_000);
  });
});

/**
 * 前端降级测试（浏览器级）未在本文件内以挂载方式覆盖，原因：
 * 本仓库 vitest 环境为 node（vitest.config.ts environment: "node"），
 * 无 jsdom / @testing-library/react，挂载 PlatformUpdatesLive 需要
 * EventSource + DOM，无法在现有测试基建内真实跑通；上面纯函数级测试
 * 覆盖了降级切换的全部判定逻辑（退避、满 3 次进轮询、合并去重）。
 * 浏览器级验证留待部署后真机复验（见 Lane C 回报）：EventSource 失败 →
 * “已暂停” + 30 秒轮询接管；SSE 恢复后停轮询；“刚刚”徽章 5 分钟过期。
 */
