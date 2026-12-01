/**
 * SEO 快照 / 排名 / 竞品库实测（vitest + node:sqlite 内存 D1 替身，Lane C）。
 * 覆盖：spec §8.5（手动触发写快照头 + 明细 + usage 日汇总；成本 6 位小数
 * $0.0006 不记成 0；位移 enter/exit 四档；缺数据返回 null）+ §8.6（域名自动
 * 入库计数累加；excluded 标注后列表筛选排除；文章详情只含结构化字段、无正文
 * 字段）+ 权限（未登录写操作拒绝；guard("seo") 生效）+ 三个页面 import smoke。
 * 内存库先执行 database/d1-schema.sql，再执行 database/cms/migration-001-articles.sql，
 * 再执行 database/migration-061-seo-intel-free-20261130.sql；不碰线上 D1、不部署。
 *
 * 已知前置缺口（Step 3 / Step 8 lane 未落盘）：适配器层
 * lib/seo/adapters/index.ts 与 lib/seo/providers.ts 尚未落地，POST /snapshots
 * 的真实调用路径本轮只测“无凭证跳过”分支；seo 权限键未进 role-permissions，
 * 写操作由 super_admin（"*"）覆盖，operator/editor 待 Step 8 落地后补测。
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
import { makeD1 } from "./fake-d1";
import type { SeoKeywordTargetRow, SerpResult, SerpResultItem } from "@/lib/seo/types";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; total?: number };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

function seedTarget(over: Partial<SeoKeywordTargetRow> & { id: string }): SeoKeywordTargetRow {
  const row: SeoKeywordTargetRow = {
    keyword_id: "kw-1",
    keyword_text: "BC.GAME 赌场评测",
    engine: "google",
    country: "global",
    locale: "zh-CN",
    device: "desktop",
    depth: 10,
    frequency: "weekly",
    provider_id: "brightdata",
    fallback_provider_id: null,
    enabled: 1,
    engine_support_note: "",
    last_checked_at: null,
    last_position: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...over,
  };
  db.prepare(
    "INSERT INTO seo_keyword_targets (id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, fallback_provider_id, enabled, engine_support_note, last_checked_at, last_position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    row.id, row.keyword_id, row.keyword_text, row.engine, row.country, row.locale, row.device,
    row.depth, row.frequency, row.provider_id, row.fallback_provider_id, row.enabled,
    row.engine_support_note, row.last_checked_at, row.last_position, row.created_at, row.updated_at,
  );
  return row;
}

/** 构造 SERP 结果：JB8 在 jb8Pos；其他域名按序占位；附一条 PAA 结构化项。 */
function serp(jb8Pos: number | null, otherDomains: string[]): SerpResult {
  const items: SerpResultItem[] = [];
  const used = new Set<number>();
  otherDomains.forEach((domain, i) => {
    const position = i + 1;
    if (jb8Pos !== null && position === jb8Pos) return;
    used.add(position);
    items.push({ position, domain, url: `https://${domain}/p${position}`, title: `${domain} 标题`, description: "", result_type: "organic", serp_features: "[]", is_jb8: false });
  });
  if (jb8Pos !== null) {
    items.push({ position: jb8Pos, domain: "jb8.ai", url: "https://jb8.ai/zh-CN/platform/bc-game", title: "JB8 BC.GAME 评测", description: "", result_type: "organic", serp_features: "[]", is_jb8: true });
  }
  items.sort((a, b) => a.position - b.position);
  // PAA / 相关搜索结构化字段：position 0，入库但不计入 result_count。
  items.push({ position: 0, domain: "", url: "", title: "BC.GAME 提款多久到账？", description: "", result_type: "people_also_ask", serp_features: "[]", is_jb8: false });
  return { status: "ok", items, result_count: items.length, provider_ref: "task-123", error: "" };
}

/** 探针用例前置：brightdata 复位为 not_connected（用例间独立）。 */
function resetBrightdata() {
  db.prepare("UPDATE seo_providers SET status='not_connected', fail_count=0, last_error='', last_success_at=NULL WHERE id='brightdata'").run();
}

/** 探针用例前置：以 super_admin 重新登录（cookieJar 会话可能被前序用例清掉）。 */
async function loginAdmin() {
  const login = await import("@/app/api/admin/auth/login/route");
  const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
}

/** Bright Data 成功响应桩（organic 若干条；每次调用返回全新 Response，避免 body 复用）。 */
function brightdataOkFetch(items: Array<{ title: string; link: string; rank: number }>) {
  return vi.fn<typeof fetch>().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ organic: items }), { status: 200, headers: { "Content-Type": "application/json" } }),
    ),
  );
}

/** 固定快照时间，保证 detectMovements 的新旧顺序确定。 */
function pinCapturedAt(snapshotId: string, iso: string) {
  db.prepare("UPDATE seo_snapshots SET captured_at = ? WHERE id = ?").run(iso, snapshotId);
}

describe("SEO 快照 / 排名 / 竞品库（Lane C）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const created = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  afterEach(() => {
    // 探针用例的 fetch 桩与凭证环境变量清理（不影响不设桩的用例）。
    vi.unstubAllGlobals();
    delete process.env.BRIGHTDATA_API_KEY;
    delete process.env.BRIGHTDATA_SERP_ZONE;
  });

  it("§8.5 快照写入：头 + 明细 + usage 日汇总；$0.0006 记 6 位小数；PAA 不计 result_count", async () => {
    const m = await import("@/lib/seo/snapshots");
    const target = seedTarget({ id: "tgt-cost", keyword_text: "成本精度词" });
    const snap = await m.runSnapshot(makeD1(db), target, serp(3, ["example.com", "foo.com"]), {
      providerId: "dataforseo",
      costUsd: 0.0006,
    });
    expect(snap.status).toBe("ok");
    expect(snap.resultCount).toBe(3); // 2 个竞品 + JB8；position 0 的 PAA 不计
    expect(snap.jb8Position).toBe(3);

    const head = db.prepare("SELECT * FROM seo_snapshots WHERE id = ?").get(snap.snapshotId) as { cost_usd: number; result_count: number; provider_ref: string };
    expect(head.cost_usd).toBe(0.0006); // 6 位小数精度，不记成 0
    expect(head.result_count).toBe(3);
    expect(head.provider_ref).toBe("task-123");

    const items = db.prepare("SELECT * FROM seo_snapshot_items WHERE snapshot_id = ?").all(snap.snapshotId) as Array<{ position: number; result_type: string; is_jb8: number; domain: string }>;
    expect(items).toHaveLength(4); // 3 条排名 + 1 条 PAA
    const paa = items.find((i) => i.result_type === "people_also_ask");
    expect(paa?.position).toBe(0);
    const jb8 = items.find((i) => i.domain === "jb8.ai");
    expect(jb8?.is_jb8).toBe(1);

    const t = db.prepare("SELECT last_position, last_checked_at FROM seo_keyword_targets WHERE id = ?").get("tgt-cost") as { last_position: number; last_checked_at: string };
    expect(t.last_position).toBe(3);
    expect(t.last_checked_at).toBeTruthy();

    const today = snap.capturedAt.slice(0, 10);
    const usage = db.prepare("SELECT * FROM seo_provider_usage WHERE provider_id = ? AND date = ?").get("dataforseo", today) as { calls: number; cost_usd: number };
    expect(usage.calls).toBe(1);
    expect(usage.cost_usd).toBe(0); // 日汇总 2 位小数：0.0006 汇总为 0.00
  });

  it("§8.6 域名自动入库：appearances 跨快照累加，first_seen 保留", async () => {
    const m = await import("@/lib/seo/snapshots");
    const target = seedTarget({ id: "tgt-move", keyword_text: "位移测试词" });
    const s1 = await m.runSnapshot(makeD1(db), target, serp(25, Array.from({ length: 24 }, (_, i) => `move${i}.com`)), {
      providerId: "brightdata",
      costUsd: 0,
    });
    pinCapturedAt(s1.snapshotId, "2026-12-01T00:00:00.000Z");
    const first = db.prepare("SELECT first_seen_at, appearances FROM seo_competitor_domains WHERE domain = ?").get("move0.com") as { first_seen_at: string; appearances: number };
    expect(first.appearances).toBe(1);

    const s2 = await m.runSnapshot(makeD1(db), target, serp(8, Array.from({ length: 24 }, (_, i) => `move${i}.com`)), {
      providerId: "brightdata",
      costUsd: 0,
    });
    pinCapturedAt(s2.snapshotId, "2026-12-01T01:00:00.000Z");
    const second = db.prepare("SELECT first_seen_at, appearances FROM seo_competitor_domains WHERE domain = ?").get("move0.com") as { first_seen_at: string; appearances: number };
    expect(second.appearances).toBe(2);
    expect(second.first_seen_at).toBe(first.first_seen_at); // first_seen 保留
    // JB8 自有域名不进竞品库。
    expect(db.prepare("SELECT COUNT(*) AS c FROM seo_competitor_domains WHERE domain = ?").get("jb8.ai") as { c: number }).toEqual({ c: 0 });
  });

  it("§8.5 位移检测：进入 / 跌出 TOP 50/20/10/3 四档；只有一次快照返回 []", async () => {
    const m = await import("@/lib/seo/snapshots");
    // tgt-move 已有两次快照：25 → 8：进入 TOP 20 与 TOP 10（50 早已在内，3 未进）。
    const moves1 = await m.detectMovements(makeD1(db), "tgt-move");
    expect(moves1.map((x) => `${x.threshold}:${x.direction}`).sort()).toEqual(["10:enter", "20:enter"]);
    expect(moves1[0].from_position).toBe(25);
    expect(moves1[0].to_position).toBe(8);

    // 8 → 2：进入 TOP 3。
    const target = db.prepare("SELECT * FROM seo_keyword_targets WHERE id = ?").get("tgt-move") as unknown as SeoKeywordTargetRow;
    const s3 = await m.runSnapshot(makeD1(db), target, serp(2, ["move0.com"]), { providerId: "brightdata", costUsd: 0 });
    pinCapturedAt(s3.snapshotId, "2026-12-01T02:00:00.000Z");
    const moves2 = await m.detectMovements(makeD1(db), "tgt-move");
    expect(moves2.map((x) => `${x.threshold}:${x.direction}`)).toEqual(["3:enter"]);

    // 2 → 30：跌出 TOP 20 / 10 / 3（仍在 TOP 50 内）。
    const s4 = await m.runSnapshot(makeD1(db), target, serp(30, ["move0.com"]), { providerId: "brightdata", costUsd: 0 });
    pinCapturedAt(s4.snapshotId, "2026-12-01T03:00:00.000Z");
    const moves3 = await m.detectMovements(makeD1(db), "tgt-move");
    expect(moves3.map((x) => `${x.threshold}:${x.direction}`).sort()).toEqual(["10:exit", "20:exit", "3:exit"]);
    expect(moves3[0].from_position).toBe(2);
    expect(moves3[0].to_position).toBe(30);

    // 只有一次快照的目标：无位移。
    seedTarget({ id: "tgt-once", keyword_text: "仅一次词" });
    const t1 = db.prepare("SELECT * FROM seo_keyword_targets WHERE id = ?").get("tgt-once") as unknown as SeoKeywordTargetRow;
    await m.runSnapshot(makeD1(db), t1, serp(5, ["once.com"]), { providerId: "brightdata", costUsd: 0 });
    expect(await m.detectMovements(makeD1(db), "tgt-once")).toEqual([]);
  });

  it("§8.5 排名总表：缺数据返回 null，不编造 0；有快照后返回真实位置", async () => {
    const rankings = await import("@/app/api/admin/seo/rankings/route");
    seedTarget({ id: "tgt-fresh", keyword_text: "新鲜词无快照" });
    const empty = await call(rankings.GET(req("/api/admin/seo/rankings?keyword=%E6%96%B0%E9%B2%9C%E8%AF%8D")));
    expect(empty.status).toBe(200);
    const fresh = (empty.body.data as { items: Array<{ last_position: number | null; last_checked_at: string | null }> }).items[0];
    expect(fresh.last_position).toBeNull();
    expect(fresh.last_checked_at).toBeNull();

    const m = await import("@/lib/seo/snapshots");
    const t = db.prepare("SELECT * FROM seo_keyword_targets WHERE id = ?").get("tgt-fresh") as unknown as SeoKeywordTargetRow;
    await m.runSnapshot(makeD1(db), t, serp(7, ["fresh.com"]), { providerId: "brightdata", costUsd: 0 });
    const after = await call(rankings.GET(req("/api/admin/seo/rankings?keyword=%E6%96%B0%E9%B2%9C%E8%AF%8D")));
    expect((after.body.data as { items: Array<{ last_position: number | null }> }).items[0].last_position).toBe(7);
  });

  it("§8.5 成本报表：按 provider/date 汇总 + 总计；日汇总 2 位小数", async () => {
    const m = await import("@/lib/seo/snapshots");
    const target = seedTarget({ id: "tgt-cost2", keyword_text: "成本汇总词" });
    await m.runSnapshot(makeD1(db), target, serp(4, ["cost.com"]), { providerId: "dataforseo", costUsd: 0.0006 });
    await m.runSnapshot(makeD1(db), target, serp(6, ["cost.com"]), { providerId: "dataforseo", costUsd: 0.0006 });
    const costs = await import("@/app/api/admin/seo/rankings/costs/route");
    const r = await call(costs.GET(req("/api/admin/seo/rankings/costs?provider_id=dataforseo")));
    expect(r.status).toBe(200);
    const d = r.body.data as { items: Array<{ calls: number; cost_usd: number }>; total_calls: number; total_cost_usd: number };
    // dataforseo 今日：§8.5 用例 1 次 + 本用例 2 次 = 3 次调用，日成本 2 位小数仍为 0。
    expect(d.items[0].calls).toBe(3);
    expect(d.items[0].cost_usd).toBe(0);
    expect(d.total_calls).toBe(3);
    expect(d.total_cost_usd).toBe(0);
  });

  it("§8.5 位移事件 API：筛选目标合并事件，按 captured_at 倒序", async () => {
    const movements = await import("@/app/api/admin/seo/rankings/movements/route");
    const r = await call(movements.GET(req("/api/admin/seo/rankings/movements?target_id=tgt-move")));
    expect(r.status).toBe(200);
    const items = (r.body.data as { items: Array<{ direction: string; threshold: number; captured_at: string }> }).items;
    expect(items.map((x) => `${x.threshold}:${x.direction}`).sort()).toEqual(["10:exit", "20:exit", "3:exit"]);
    expect(items[0].captured_at).toBe("2026-12-01T03:00:00.000Z");
  });

  it("§8.5 快照列表 API：按 target_id / status 筛选", async () => {
    const snaps = await import("@/app/api/admin/seo/snapshots/route");
    const r = await call(snaps.GET(req("/api/admin/seo/snapshots?target_id=tgt-move&status=ok")));
    expect(r.status).toBe(200);
    expect((r.body.data as { total: number }).total).toBe(4);
  });

  it("§8.5 手动触发：无凭证 provider 跳过并记入结果，不写快照", async () => {
    const snaps = await import("@/app/api/admin/seo/snapshots/route");
    seedTarget({ id: "tgt-skip", keyword_text: "跳过词", provider_id: "brightdata" });
    const before = (db.prepare("SELECT COUNT(*) AS c FROM seo_snapshots WHERE target_id = ?").get("tgt-skip") as { c: number }).c;
    const r = await call(snaps.POST(json({ target_ids: ["tgt-skip"] })));
    expect(r.status).toBe(200);
    const results = (r.body.data as { results: Array<{ target_id: string; status: string; error?: string }> }).results;
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe("not_connected");
    expect(results[0].error).toContain("未接入");
    const after = (db.prepare("SELECT COUNT(*) AS c FROM seo_snapshots WHERE target_id = ?").get("tgt-skip") as { c: number }).c;
    expect(after).toBe(before); // 跳过：不写快照行
  });

  it("§8.6 竞品域名：手动添加校验 / 重复 409 / excluded 标注须填理由 / 筛选排除", async () => {
    const comps = await import("@/app/api/admin/seo/competitors/route");
    const bad = await call(comps.POST(json({ domain: "https://example.com/x" })));
    expect(bad.status).toBe(400);
    const created = await call(comps.POST(json({ domain: "Manual-Example.COM", label: "competitor", notes: "手动添加" })));
    expect(created.status).toBe(201);
    const id = (created.body.data as { id: string; domain: string }).id;
    expect((created.body.data as { domain: string }).domain).toBe("manual-example.com");
    const dup = await call(comps.POST(json({ domain: "manual-example.com" })));
    expect(dup.status).toBe(409);

    const one = await import("@/app/api/admin/seo/competitors/[id]/route");
    const noReason = await call(one.PATCH(json({ label: "excluded" }), ctx({ id })));
    expect(noReason.status).toBe(400);
    const excluded = await call(one.PATCH(json({ label: "excluded", notes: "内容农场，排除" }), ctx({ id })));
    expect(excluded.status).toBe(200);
    expect((excluded.body.data as { label: string }).label).toBe("excluded");

    const list = await call(comps.GET(req("/api/admin/seo/competitors?label=competitor&limit=100")));
    const domains = (list.body.data as { items: Array<{ domain: string }> }).items.map((x) => x.domain);
    expect(domains).not.toContain("manual-example.com"); // 已排除的不再出现在竞品筛选中
    const listEx = await call(comps.GET(req("/api/admin/seo/competitors?label=excluded")));
    expect((listEx.body.data as { items: Array<{ domain: string }> }).items.map((x) => x.domain)).toContain("manual-example.com");

    const detail = await call(one.GET(req("/x"), ctx({ id })));
    expect(detail.status).toBe(200);
    expect((detail.body.data as { article_count: number }).article_count).toBe(0);
    expect((detail.body.data as { recent_articles: unknown[] }).recent_articles).toEqual([]);
  });

  it("§8.6 竞品文章：详情只含结构化字段、无正文字段；refresh 返回 NOT_CONNECTED", async () => {
    const domainId = (db.prepare("SELECT id FROM seo_competitor_domains WHERE domain = ?").get("move0.com") as { id: string }).id;
    db.prepare(
      "INSERT INTO seo_competitor_articles (id, domain_id, url, title, description, headings_json, word_count, topics_json, images_json, internal_links_json, external_links_json, first_seen_keyword, fetched_at, content_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      "art-1", domainId, "https://move0.com/bc-game-review", "BC.GAME 评测",
      "一篇竞品评测",
      JSON.stringify([{ level: 1, text: "BC.GAME 评测" }, { level: 2, text: "奖励" }, { level: 3, text: "首存奖励" }]),
      1200, JSON.stringify(["奖励", "提现"]), JSON.stringify([{ url: "https://move0.com/img.png", alt: "截图" }]),
      JSON.stringify(["https://move0.com/a"]), JSON.stringify(["https://example.org"]),
      "位移测试词", "2026-12-01T00:00:00.000Z", "hash-1",
    );
    const list = await import("@/app/api/admin/seo/competitor-articles/route");
    const lr = await call(list.GET(req("/api/admin/seo/competitor-articles?keyword=%E4%BD%8D%E7%A7%BB%E6%B5%8B%E8%AF%95%E8%AF%8D")));
    expect((lr.body.data as { total: number }).total).toBe(1);

    const one = await import("@/app/api/admin/seo/competitor-articles/[id]/route");
    const dr = await call(one.GET(req("/x"), ctx({ id: "art-1" })));
    expect(dr.status).toBe(200);
    const data = dr.body.data as Record<string, unknown>;
    expect(data.headings).toEqual([
      { level: 1, text: "BC.GAME 评测" },
      { level: 2, text: "奖励" },
      { level: 3, text: "首存奖励" },
    ]);
    expect(data.topics).toEqual(["奖励", "提现"]);
    expect(data.images).toEqual([{ url: "https://move0.com/img.png", alt: "截图" }]);
    // 无正文字段。
    expect("content" in data).toBe(false);
    expect("body_markdown" in data).toBe(false);
    expect("body" in data).toBe(false);
    expect("headings_json" in data).toBe(false);

    const rr = await call(one.POST(json({}), ctx({ id: "art-1" })));
    expect(rr.body.ok).toBe(false);
    expect(rr.body.error?.code).toBe("NOT_CONNECTED");
    expect(rr.body.error?.message).toContain("未接入");
  });

  it("权限：未登录写操作拒绝；guard(\"seo\") 对 analyst 生效", async () => {
    const snaps = await import("@/app/api/admin/seo/snapshots/route");
    cookieJar.clear();
    const noAuth = await call(snaps.POST(json({ target_ids: ["tgt-skip"] })));
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error?.code).toBe("UNAUTHENTICATED");

    // analyst（无 seo 权限）：建号 + 发会话。
    db.prepare(
      "INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run("u-analyst", "analyst@test.local", "Analyst", "x", "y", "analyst", "active");
    const { createSession } = await import("@/lib/auth");
    const token = await createSession(makeD1(db), "u-analyst", null, null);
    cookieJar.set("jb8_admin_session", token);
    const forbidden = await call(snaps.POST(json({ target_ids: ["tgt-skip"] })));
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error?.code).toBe("FORBIDDEN");

    // 恢复 super_admin 会话（后续 smoke 不依赖登录，但保持干净状态）。
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
  });

  it("页面 import smoke：三个后台页默认导出为函数", async () => {
    const rankings = await import("@/app/admin/seo/rankings/page");
    const competitors = await import("@/app/admin/seo/competitors/page");
    const articles = await import("@/app/admin/seo/competitor-articles/page");
    expect(typeof rankings.default).toBe("function");
    expect(typeof competitors.default).toBe("function");
    expect(typeof articles.default).toBe("function");
  });

  it("探针翻转：成功翻 brightdata not_connected → connected，记审计；再次探针不重复翻转", async () => {
    await loginAdmin();
    resetBrightdata();
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = brightdataOkFetch([
      { title: "JB8", link: "https://jb8.ai/casino", rank: 1 },
      { title: "Other", link: "https://example.com/x", rank: 2 },
    ]);
    vi.stubGlobal("fetch", fetchSpy);
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    const res = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect(res.status).toBe(200);
    const data = res.body.data as { status: string; provider_id?: string; provider_status?: string; flipped?: boolean };
    expect(data.status).toBe("ok");
    expect(data.provider_id).toBe("brightdata");
    expect(data.provider_status).toBe("connected");
    expect(data.flipped).toBe(true);
    const row = db.prepare("SELECT status, fail_count, last_success_at FROM seo_providers WHERE id='brightdata'").get() as { status: string; fail_count: number; last_success_at: string | null };
    expect(row.status).toBe("connected");
    expect(row.fail_count).toBe(0);
    expect(row.last_success_at).toBeTruthy();
    const auditRow = db.prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'seo_provider.connected' AND entity_id = 'brightdata'").get() as { c: number };
    expect(auditRow.c).toBe(1);
    // 再次探针：已 connected，不重复翻转。
    const again = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect((again.body.data as { flipped?: boolean }).flipped).toBe(false);
    expect((again.body.data as { provider_status?: string }).provider_status).toBe("connected");
    resetBrightdata();
  });

  it("探针失败保持 not_connected：fetch 500 → failed，fail_count+1，不翻转", async () => {
    await loginAdmin();
    resetBrightdata();
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(new Response("boom", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    const res = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect(res.status).toBe(200);
    const data = res.body.data as { status: string; flipped?: boolean; provider_status?: string };
    expect(data.status).toBe("failed");
    expect(data.flipped).toBe(false);
    expect(data.provider_status).toBe("not_connected");
    const row = db.prepare("SELECT status, fail_count FROM seo_providers WHERE id='brightdata'").get() as { status: string; fail_count: number };
    expect(row.status).toBe("not_connected");
    expect(row.fail_count).toBe(1);
  });

  it("探针无凭证 → not_connected，0 请求，不翻转", async () => {
    await loginAdmin();
    resetBrightdata();
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    const res = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect((res.body.data as { status: string }).status).toBe("not_connected");
    expect((res.body.data as { flipped?: boolean }).flipped).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((db.prepare("SELECT status FROM seo_providers WHERE id='brightdata'").get() as { status: string }).status).toBe("not_connected");
  });

  it("探针连续 3 次失败 → failed，第 4 次不再发请求", async () => {
    await loginAdmin();
    resetBrightdata();
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(new Response("boom", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    for (let i = 0; i < 3; i++) {
      const r = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
      expect((r.body.data as { status: string }).status).toBe("failed");
    }
    const row = db.prepare("SELECT status, fail_count FROM seo_providers WHERE id='brightdata'").get() as { status: string; fail_count: number };
    expect(row.fail_count).toBe(3);
    expect(row.status).toBe("failed");
    const fourth = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect((fourth.body.data as { status: string }).status).toBe("not_connected");
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    resetBrightdata();
  });

  it("翻转后快照不再跳过：探针成功后 POST snapshots 写快照行", async () => {
    await loginAdmin();
    resetBrightdata();
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = brightdataOkFetch([{ title: "JB8", link: "https://jb8.ai/casino", rank: 1 }]);
    vi.stubGlobal("fetch", fetchSpy);
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    const probe = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "google" })));
    expect((probe.body.data as { flipped?: boolean }).flipped).toBe(true);
    const target = seedTarget({ id: "tgt-flip", keyword_text: "翻转后快照词", provider_id: "brightdata", engine: "google" });
    const snaps = await import("@/app/api/admin/seo/snapshots/route");
    const r = await call(snaps.POST(json({ target_ids: [target.id] })));
    expect(r.status).toBe(200);
    const results = (r.body.data as { results: Array<{ target_id: string; status: string }> }).results;
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe("ok");
    const n = (db.prepare("SELECT COUNT(*) AS c FROM seo_snapshots WHERE target_id = ?").get(target.id) as { c: number }).c;
    expect(n).toBe(1);
    resetBrightdata();
  });
});
