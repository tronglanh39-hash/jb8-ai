/**
 * W-F：点击榜单白名单 + 内容安全审核（W-6）实测。
 * vitest + node:sqlite 内存 D1 替身（tests/fake-d1.ts 的 makeD1），每个
 * describe 用独立的全新内存库；不碰生产 / 线上 D1，不执行任何迁移。
 * 覆盖：迁移 053 文件的本地 sqlite 幂等执行、白名单门控、审核门控
 * （送审→待审核不展示→通过展示→驳回不展示→重新送审先下榜）、榜单卡
 * 4 条要点校验（正好 4 条、优缺点混列、至少 1 条缺点直写）、审计留痕、
 * 以及“表不存在（迁移未应用）时按旧行为放行”与“表存在但为空时全禁”
 * 的区分。白名单与审核表均无种子数据：测试只写机制，不编造已通过记录。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import type { D1Like } from "../lib/d1";
import type { LeaderboardHighlight } from "../lib/leaderboard";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { makeD1 } = await import("./fake-d1");
const {
  applyLeaderboardGates,
  decideLeaderboardReview,
  getLeaderboard,
  getLeaderboardReviewQueue,
  getLeaderboardReviews,
  getLeaderboardWhitelist,
  parseCardHighlights,
  removeWhitelistCategory,
  setWhitelistCategory,
  submitLeaderboardReview,
  validateCardHighlights,
} = await import("../lib/leaderboard");

const MIGRATION_053 = fs.readFileSync(
  path.join(process.cwd(), "database/migration-053-leaderboard-whitelist-20261130.sql"),
  "utf8",
);

const ACTOR = { id: "admin_1", email: "admin@example.com" };
const today = new Date().toISOString().slice(0, 10);

/** 4 条合规要点：3 优点 + 1 缺点直写（CasinoGuru 式混列）。 */
const GOOD_HIGHLIGHTS: LeaderboardHighlight[] = [
  { kind: "pro", text: "交易深度较好" },
  { kind: "pro", text: "支持多语种界面" },
  { kind: "pro", text: "提现到账较快" },
  { kind: "con", text: "暂不支持部分地区用户" },
];

/** 建最小依赖表（platforms / 点击 / 配置 / 干预 / 审计），不依赖 d1-schema。 */
function setupDb() {
  const raw = new DatabaseSync(":memory:");
  raw.exec(`CREATE TABLE platform_categories (slug TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1)`);
  raw.exec(`CREATE TABLE platforms (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL, official_url TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, deleted_at TEXT)`);
  raw.exec(`CREATE TABLE platform_clicks (id TEXT PRIMARY KEY, platform_slug TEXT NOT NULL, click_type TEXT NOT NULL DEFAULT 'card', viewer_hash TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE leaderboard_config (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, limit_count INTEGER NOT NULL DEFAULT 10, default_range TEXT NOT NULL DEFAULT 'week', sort_rule TEXT NOT NULL DEFAULT 'clicks', position TEXT NOT NULL DEFAULT 'right', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE leaderboard_overrides (platform_slug TEXT PRIMARY KEY, action TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE audit_logs (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL DEFAULT '', actor_email TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL DEFAULT '', before_json TEXT, after_json TEXT, ip TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`INSERT INTO platform_categories (slug, name) VALUES ('cex', 'CEX'), ('dex', 'DEX'), ('casino', 'Casino')`);
  raw.exec(
    `INSERT INTO platforms (id, slug, name, category, official_url, sort_order) VALUES
      ('p_binance', 'binance', 'Binance', 'cex', 'https://www.binance.com', 10),
      ('p_uniswap', 'uniswap', 'Uniswap', 'dex', 'https://app.uniswap.org', 20),
      ('p_stake', 'stake', 'Stake', 'casino', 'https://stake.com', 30)`,
  );
  const click = raw.prepare(
    "INSERT INTO platform_clicks (id, platform_slug, viewer_hash, day) VALUES (?, ?, ?, ?)",
  );
  // binance 12 次去重点击、uniswap 11 次、stake 10 次（均 ≥ 最小展示样本 10，仅影响数字显示，不影响门控）。
  for (let i = 0; i < 12; i++) click.run(`c_b${i}`, "binance", `v_b${i}`, today);
  for (let i = 0; i < 11; i++) click.run(`c_u${i}`, "uniswap", `v_u${i}`, today);
  for (let i = 0; i < 10; i++) click.run(`c_s${i}`, "stake", `v_s${i}`, today);
  return { raw, db: makeD1(raw) as unknown as D1Like };
}

describe("迁移 053：本地 sqlite 幂等执行", () => {
  it("同一空库上执行两次均成功，建出两张表 + 索引，无种子行", () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec(MIGRATION_053);
    raw.exec(MIGRATION_053);
    const tables = raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'leaderboard_%' ORDER BY name")
      .all() as Array<{ name: string }>;
    expect(tables.map((t) => t.name)).toEqual(["leaderboard_reviews", "leaderboard_whitelist"]);
    const index = raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_leaderboard_reviews_status'")
      .all();
    expect(index.length).toBe(1);
    const wl = raw.prepare("SELECT COUNT(*) AS n FROM leaderboard_whitelist").get() as { n: number };
    const rv = raw.prepare("SELECT COUNT(*) AS n FROM leaderboard_reviews").get() as { n: number };
    expect(wl.n).toBe(0);
    expect(rv.n).toBe(0);
  });
});

describe("榜单卡要点校验（4 条混列优缺点）", () => {
  it("合规：正好 4 条、3 优点 + 1 缺点通过", () => {
    const r = validateCardHighlights(GOOD_HIGHLIGHTS);
    expect("highlights" in r && r.highlights.length).toBe(4);
  });
  it("3 条、5 条、0 条均拒绝", () => {
    const cases: unknown[] = [
      [],
      GOOD_HIGHLIGHTS.slice(0, 3),
      [...GOOD_HIGHLIGHTS, { kind: "pro", text: "多一条" }],
    ];
    for (const c of cases) {
      const r = validateCardHighlights(c);
      expect("error" in r).toBe(true);
    }
  });
  it("4 条全优点（0 缺点）拒绝：缺点须直写，不只写优点", () => {
    const allPro = GOOD_HIGHLIGHTS.map((h) => ({ ...h, kind: "pro" as const }));
    const r = validateCardHighlights(allPro);
    expect("error" in r && r.error).toMatch(/缺点/);
  });
  it("4 条全缺点（0 优点）拒绝", () => {
    const allCon = GOOD_HIGHLIGHTS.map((h) => ({ ...h, kind: "con" as const }));
    expect("error" in validateCardHighlights(allCon)).toBe(true);
  });
  it("空文字与超长文字（>120 字）拒绝", () => {
    const empty = [...GOOD_HIGHLIGHTS];
    empty[0] = { kind: "pro", text: "   " };
    expect("error" in validateCardHighlights(empty)).toBe(true);
    const long = [...GOOD_HIGHLIGHTS];
    long[0] = { kind: "pro", text: "好".repeat(121) };
    expect("error" in validateCardHighlights(long)).toBe(true);
  });
  it("parseCardHighlights：非法 JSON / 不合规内容返回 []，不抛错", () => {
    expect(parseCardHighlights("not json")).toEqual([]);
    expect(parseCardHighlights(JSON.stringify(GOOD_HIGHLIGHTS.map((h) => ({ ...h, kind: "pro" }))))).toEqual([]);
    expect(parseCardHighlights(JSON.stringify(GOOD_HIGHLIGHTS))).toEqual(GOOD_HIGHLIGHTS);
  });
});

describe("白名单 + 审核门控（getLeaderboard）", () => {
  let raw: DatabaseSync;
  let db: D1Like;
  beforeEach(() => {
    ({ raw, db } = setupDb());
  });

  it("迁移未应用（表不存在）：按旧行为放行全部，不清空榜单", async () => {
    const { items } = await getLeaderboard(db, { range: "week" });
    expect(items.map((i) => i.slug)).toEqual(["binance", "uniswap", "stake"]);
    expect(await getLeaderboardWhitelist(db)).toBeNull();
    expect(await getLeaderboardReviews(db)).toBeNull();
    expect(await getLeaderboardReviewQueue(db)).toBeNull();
  });

  it("迁移已应用但白名单为空、无审核记录：榜单如实为空，不编榜单", async () => {
    raw.exec(MIGRATION_053);
    expect(await getLeaderboardWhitelist(db)).toEqual([]);
    const { items } = await getLeaderboard(db, { range: "week" });
    expect(items).toEqual([]);
  });

  it("白名单只放行 cex：仅 cex 平台可进榜单，且须审核通过", async () => {
    raw.exec(MIGRATION_053);
    expect(await setWhitelistCategory(db, "cex", ACTOR)).toEqual({ ok: true });
    // 未送审 → 不展示。
    expect((await getLeaderboard(db, { range: "week" })).items).toEqual([]);
    // 送审后仍为 pending → 不展示。
    expect(await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS, ACTOR)).toEqual({ ok: true });
    expect((await getLeaderboard(db, { range: "week" })).items).toEqual([]);
    // 通过后展示，并附带 4 条要点（含 1 条缺点）。
    expect(await decideLeaderboardReview(db, "binance", "approved", "", ACTOR)).toEqual({ ok: true });
    const { items } = await getLeaderboard(db, { range: "week" });
    expect(items.map((i) => i.slug)).toEqual(["binance"]);
    expect(items[0]?.highlights).toEqual(GOOD_HIGHLIGHTS);
    expect(items[0]?.highlights?.filter((h) => h.kind === "con").length).toBe(1);
  });

  it("未放行分类的平台即使审核通过也不展示", async () => {
    raw.exec(MIGRATION_053);
    await setWhitelistCategory(db, "cex", ACTOR);
    await submitLeaderboardReview(db, "uniswap", GOOD_HIGHLIGHTS, ACTOR);
    await decideLeaderboardReview(db, "uniswap", "approved", "", ACTOR);
    const { items } = await getLeaderboard(db, { range: "week" });
    expect(items).toEqual([]);
  });

  it("驳回不展示；驳回须填原因；无送审记录时决定报错", async () => {
    raw.exec(MIGRATION_053);
    await setWhitelistCategory(db, "casino", ACTOR);
    expect(await decideLeaderboardReview(db, "stake", "approved", "", ACTOR)).toMatchObject({
      error: expect.stringContaining("没有送审记录"),
    });
    await submitLeaderboardReview(db, "stake", GOOD_HIGHLIGHTS, ACTOR);
    expect(await decideLeaderboardReview(db, "stake", "rejected", "", ACTOR)).toMatchObject({
      error: expect.stringContaining("驳回须填写原因"),
    });
    expect(await decideLeaderboardReview(db, "stake", "rejected", "投诉未解决", ACTOR)).toEqual({ ok: true });
    expect((await getLeaderboard(db, { range: "week" })).items).toEqual([]);
  });

  it("已通过平台重新送审（改动）后先下榜，直到再次通过", async () => {
    raw.exec(MIGRATION_053);
    await setWhitelistCategory(db, "cex", ACTOR);
    await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS, ACTOR);
    await decideLeaderboardReview(db, "binance", "approved", "", ACTOR);
    expect((await getLeaderboard(db, { range: "week" })).items.map((i) => i.slug)).toEqual(["binance"]);
    const changed = [...GOOD_HIGHLIGHTS];
    changed[3] = { kind: "con", text: "客服仅英文" };
    expect(await submitLeaderboardReview(db, "binance", changed, ACTOR)).toEqual({ ok: true });
    expect((await getLeaderboard(db, { range: "week" })).items).toEqual([]);
    await decideLeaderboardReview(db, "binance", "approved", "", ACTOR);
    const { items } = await getLeaderboard(db, { range: "week" });
    expect(items.map((i) => i.slug)).toEqual(["binance"]);
    expect(items[0]?.highlights?.[3]?.text).toBe("客服仅英文");
  });

  it("白名单移除后该分类平台即刻下榜；非法分类拒绝加入", async () => {
    raw.exec(MIGRATION_053);
    expect(await setWhitelistCategory(db, "not-a-category", ACTOR)).toMatchObject({ error: expect.any(String) });
    await setWhitelistCategory(db, "cex", ACTOR);
    await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS, ACTOR);
    await decideLeaderboardReview(db, "binance", "approved", "", ACTOR);
    expect((await getLeaderboard(db, { range: "week" })).items.length).toBe(1);
    expect(await removeWhitelistCategory(db, "cex", ACTOR)).toEqual({ ok: true });
    expect((await getLeaderboard(db, { range: "week" })).items).toEqual([]);
    expect(await removeWhitelistCategory(db, "cex", ACTOR)).toMatchObject({
      error: expect.stringContaining("不在白名单中"),
    });
  });

  it("送审校验失败不写库：3 条要点 / 全优点 / 不存在的平台均报错", async () => {
    raw.exec(MIGRATION_053);
    expect(await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS.slice(0, 3), ACTOR)).toMatchObject({
      error: expect.any(String),
    });
    expect(await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS.map((h) => ({ ...h, kind: "pro" as const })), ACTOR)).toMatchObject({
      error: expect.stringContaining("缺点"),
    });
    expect(await submitLeaderboardReview(db, "no-such-platform", GOOD_HIGHLIGHTS, ACTOR)).toMatchObject({
      error: expect.stringContaining("平台不存在"),
    });
    expect(await getLeaderboardReviews(db)).toEqual(new Map());
  });

  it("applyLeaderboardGates：旧库（两表皆无）原样放行", async () => {
    const items = [
      { slug: "binance", name: "Binance", category: "cex", clicks: 12 },
      { slug: "stake", name: "Stake", category: "casino", clicks: 10 },
    ];
    expect(await applyLeaderboardGates(db, items)).toEqual(items);
  });

  it("审核队列：按点击量倒序，含待审核与未送审平台；通过后状态更新", async () => {
    raw.exec(MIGRATION_053);
    const queue = await getLeaderboardReviewQueue(db);
    expect(queue?.map((q) => q.slug)).toEqual(["binance", "uniswap", "stake"]);
    expect(queue?.every((q) => q.status === null)).toBe(true);
    await submitLeaderboardReview(db, "stake", GOOD_HIGHLIGHTS, ACTOR);
    const after = await getLeaderboardReviewQueue(db);
    expect(after?.find((q) => q.slug === "stake")?.status).toBe("pending");
  });

  it("全部白名单 / 审核写操作留审计记录（audit_logs，action 前缀 leaderboard.*）", async () => {
    raw.exec(MIGRATION_053);
    await setWhitelistCategory(db, "cex", ACTOR);
    await submitLeaderboardReview(db, "binance", GOOD_HIGHLIGHTS, ACTOR);
    await decideLeaderboardReview(db, "binance", "approved", "", ACTOR);
    await removeWhitelistCategory(db, "cex", ACTOR);
    const rows = raw
      .prepare("SELECT action, entity_id FROM audit_logs ORDER BY created_at ASC, rowid ASC")
      .all() as Array<{ action: string; entity_id: string }>;
    expect(rows.map((r) => r.action)).toEqual([
      "leaderboard.whitelist.add",
      "leaderboard.review.submit",
      "leaderboard.review.approve",
      "leaderboard.whitelist.remove",
    ]);
    expect(rows.map((r) => r.entity_id)).toEqual(["cex", "binance", "binance", "cex"]);
    expect(rows.every((r) => r.action.startsWith("leaderboard."))).toBe(true);
  });
});
