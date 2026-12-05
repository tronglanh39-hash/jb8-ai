/**
 * 平台详情页“平台动向”Lane A 定向测试（迁移 071 + lib/platform-events.ts）。
 * 覆盖：迁移应用 / 重跑幂等 / 回滚删表（scratch sqlite，读仓库真实迁移文件）→
 * 公开读只读已发布 + 置顶（最多 3 条，不计 limit）+ 三段游标分页 +
 * 无来源行过滤（§2.4 第 4 层）+ 下架平台过滤 + 缺表回退空态 +
 * 词典 platform.updates.*（十语言，10 个事件类型齐 key）→
 * 详情页与区块接线（源码断言：事实区已删、新 section 已接、updatesFeed
 * 插槽留空、左列“查看更多”调约定接口）。
 * 模式与 tests/evaluation-updates.test.ts 相同：node:sqlite 内存库 +
 * tests/fake-d1 的 makeD1 替身；本文件用独立内存库，不碰共享库。
 */
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { makeD1 } = await import("./fake-d1");
import {
  listPublishedMajorEvents,
  isMajorEventsUnavailableError,
  MAJOR_EVENT_TYPES,
  type MajorEventItem,
} from "@/lib/platform-events";
import {
  buildPlatformUpdatesLabels,
  majorEventTypeLabel,
} from "@/components/evaluation/platform-updates-labels";
import { LOCALES } from "@/lib/i18n";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const MIGRATION = read("database/migration-071-platform-major-events-20261201.sql");
const ROLLBACK = read("database/migration-071-platform-major-events-20261201-ROLLBACK.sql");

const db = new DatabaseSync(":memory:");
db.exec(read("database/d1-schema.sql"));
db.exec(MIGRATION);
db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('casino', 'Casino'), ('cex', 'CEX')").run();
db.prepare(
  "INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('stake', 'stake', 'Stake', 'casino', 'https://stake.com')",
).run();
db.prepare(
  "INSERT INTO platforms (id, slug, name, category, official_url, deleted_at) VALUES ('delisted-x', 'delisted-x', 'Delisted X', 'cex', 'https://example.com', '2026-12-01T00:00:00.000Z')",
).run();

let seedCounter = 0;
function seedEvent(overrides: Record<string, unknown> = {}) {
  const n = seedCounter++;
  const row = {
    platform_slug: "stake",
    title: `重大事件 ${n}`,
    summary: `摘要 ${n}`,
    event_type: "partnership",
    source_name: "官方公告",
    source_url: `https://example.com/announcement/${1000 + n}`,
    published_at: "2026-12-01T10:00:00.000Z",
    status: "published",
    sort_order: 0,
    is_pinned: 0,
    ...overrides,
  };
  const info = db
    .prepare(
      `INSERT INTO platform_major_events
        (platform_slug, title, summary, event_type, source_name, source_url,
         published_at, status, sort_order, is_pinned)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.platform_slug,
      row.title,
      row.summary,
      row.event_type,
      row.source_name,
      row.source_url,
      row.published_at,
      row.status,
      row.sort_order,
      row.is_pinned,
    );
  return { ...row, id: Number(info.lastInsertRowid) };
}

describe("迁移 071（scratch sqlite，读仓库真实迁移文件）", () => {
  it("两张表均已建好，索引齐全", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('platform_major_events','evaluation_collection_runs') ORDER BY name")
      .all() as { name: string }[];
    expect(tables.map((t) => t.name)).toEqual([
      "evaluation_collection_runs",
      "platform_major_events",
    ]);
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_platform_major_events_feed','idx_eval_collection_runs_brand')")
      .all() as { name: string }[];
    expect(indexes).toHaveLength(2);
  });

  it("重跑幂等：第二次应用 0 变更", () => {
    const before = (db.prepare("SELECT COUNT(*) AS c FROM platform_major_events").get() as { c: number }).c;
    db.exec(MIGRATION);
    const after = (db.prepare("SELECT COUNT(*) AS c FROM platform_major_events").get() as { c: number }).c;
    expect(after).toBe(before);
  });

  it("事件类型 CHECK：10 项外拒绝写入；UNIQUE(platform_slug, source_url) 去重", () => {
    expect(() =>
      db.prepare("INSERT INTO platform_major_events (platform_slug, title, event_type, source_name, source_url, published_at, status) VALUES ('stake','x','not_a_type','s','https://example.com/bad-type','2026-12-01T00:00:00.000Z','draft')").run(),
    ).toThrow();
    expect(() =>
      db.prepare("INSERT INTO platform_major_events (platform_slug, title, event_type, source_name, source_url, published_at, status) VALUES ('stake','x','other','s','ftp://example.com/file','2026-12-01T00:00:00.000Z','draft')").run(),
    ).toThrow();
    const first = seedEvent({ source_url: "https://example.com/dup-check" });
    expect(() =>
      db.prepare("INSERT INTO platform_major_events (platform_slug, title, event_type, source_name, source_url, published_at, status) VALUES ('stake','dup','other','s','https://example.com/dup-check','2026-12-01T00:00:00.000Z','draft')").run(),
    ).toThrow();
    expect(first.id).toBeGreaterThan(0);
  });

  it("回滚删表：ROLLBACK 文件执行后两张表消失", () => {
    const scratch = new DatabaseSync(":memory:");
    scratch.exec(MIGRATION);
    scratch.exec(ROLLBACK);
    const tables = scratch
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('platform_major_events','evaluation_collection_runs')")
      .all();
    expect(tables).toHaveLength(0);
  });
});

describe("公开读契约 listPublishedMajorEvents", () => {
  it("只读已发布：草稿/归档不可见", async () => {
    seedEvent({ source_url: "https://example.com/draft-one", status: "draft" });
    seedEvent({ source_url: "https://example.com/archived-one", status: "archived" });
    seedEvent({ source_url: "https://example.com/visible-one", status: "published" });
    const page = await listPublishedMajorEvents(makeD1(db), { brand: "stake" });
    const urls = page.items.map((i) => i.sourceUrl);
    expect(urls).toContain("https://example.com/visible-one");
    expect(urls).not.toContain("https://example.com/draft-one");
    expect(urls).not.toContain("https://example.com/archived-one");
  });

  it("置顶在前（最多 3 条，不计入 limit），第 4 条置顶仍进时间流", async () => {
    seedEvent({ source_url: "https://example.com/pin-a", is_pinned: 1, published_at: "2026-12-01T08:00:00.000Z" });
    seedEvent({ source_url: "https://example.com/pin-b", is_pinned: 1, published_at: "2026-12-01T09:00:00.000Z" });
    seedEvent({ source_url: "https://example.com/pin-c", is_pinned: 1, published_at: "2026-12-01T09:30:00.000Z" });
    seedEvent({ source_url: "https://example.com/pin-d", is_pinned: 1, published_at: "2026-12-01T07:00:00.000Z" });
    seedEvent({ source_url: "https://example.com/time-new", published_at: "2026-12-01T11:00:00.000Z" });
    const page = await listPublishedMajorEvents(makeD1(db), { brand: "stake", limit: 10 });
    const pinned = page.items.filter((i) => i.isPinned);
    expect(page.items[0].isPinned).toBe(true);
    expect(page.items[0].sourceUrl).toBe("https://example.com/pin-c");
    // 首屏置顶恰好 3 条；第 4 条置顶（pin-d）在时间流内，不丢失。
    expect(pinned).toHaveLength(4);
    expect(page.items.slice(0, 3).every((i) => i.isPinned)).toBe(true);
    expect(page.items.map((i) => i.sourceUrl)).toContain("https://example.com/pin-d");
    expect(page.items.map((i) => i.sourceUrl)).toContain("https://example.com/time-new");
  });

  it("三段游标分页：首屏 limit 条 + nextCursor，次页无重复无遗漏", async () => {
    const brand = "stake";
    for (let i = 0; i < 6; i++) {
      seedEvent({
        source_url: `https://example.com/page-item-${i}`,
        published_at: `2026-12-01T12:0${i}:00.000Z`,
      });
    }
    const first = await listPublishedMajorEvents(makeD1(db), { brand, limit: 5 });
    // 置顶 3 条不计 limit：首屏 = 3 置顶 + 5 时间流 = 8 条。
    expect(first.items).toHaveLength(8);
    expect(first.items.slice(0, 3).every((i) => i.isPinned)).toBe(true);
    expect(first.nextCursor).not.toBeNull();
    expect(first.nextCursor).toMatch(/^[^|]+\|\d+\|\d+$/);
    const second = await listPublishedMajorEvents(makeD1(db), { brand, limit: 5, cursor: first.nextCursor });
    expect(second.items).toHaveLength(5);
    const firstUrls = new Set(first.items.map((i) => i.sourceUrl));
    for (const item of second.items) expect(firstUrls.has(item.sourceUrl)).toBe(false);
    // 两页合计 = 全部已发布（置顶首屏 3 条不计 limit，次页只走时间流）。
    const all = await listPublishedMajorEvents(makeD1(db), { brand, limit: 50 });
    const paged = new Set([...first.items, ...second.items].map((i) => i.id));
    expect(paged.size).toBe(first.items.length + second.items.length);
    expect(all.items.length).toBe(paged.size);
  });

  it("无来源行过滤（§2.4 第 4 层）：source_url 为空/NULL 的已发布行不渲染", async () => {
    // DB CHECK 本身挡非法 source_url；此处用无 CHECK 的同形表验证公开读兜底。
    const dirty = new DatabaseSync(":memory:");
    dirty.exec(read("database/d1-schema.sql"));
    dirty.exec(`
      CREATE TABLE platform_major_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, platform_slug TEXT NOT NULL,
        title TEXT NOT NULL, summary TEXT, event_type TEXT NOT NULL DEFAULT 'other',
        source_name TEXT NOT NULL, source_url TEXT,
        published_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
        sort_order INTEGER NOT NULL DEFAULT 0, is_pinned INTEGER NOT NULL DEFAULT 0,
        created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT NOT NULL DEFAULT '');
    `);
    dirty.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('casino', 'Casino')").run();
    dirty.prepare("INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('stake','stake','Stake','casino','https://stake.com')").run();
    const ins = dirty.prepare(
      "INSERT INTO platform_major_events (platform_slug, title, source_name, source_url, published_at, status) VALUES ('stake','t','s',?, '2026-12-01T10:00:00.000Z','published')",
    );
    ins.run("");
    ins.run(null);
    ins.run("https://example.com/good-source");
    const page = await listPublishedMajorEvents(makeD1(dirty), { brand: "stake" });
    expect(page.items.map((i) => i.sourceUrl)).toEqual(["https://example.com/good-source"]);
  });

  it("下架平台过滤：platforms.deleted_at 非空 → 整列为空；平台行不存在时照常展示", async () => {
    seedEvent({
      platform_slug: "delisted-x",
      source_url: "https://example.com/delisted-event",
      status: "published",
    });
    const gone = await listPublishedMajorEvents(makeD1(db), { brand: "delisted-x" });
    expect(gone.items).toEqual([]);
    expect(gone.nextCursor).toBeNull();
    seedEvent({
      platform_slug: "ghost-brand",
      source_url: "https://example.com/ghost-event",
      status: "published",
    });
    const ghost = await listPublishedMajorEvents(makeD1(db), { brand: "ghost-brand" });
    expect(ghost.items.map((i) => i.sourceUrl)).toContain("https://example.com/ghost-event");
  });

  it("缺表回退：无 platform_major_events 表时返回空页，不抛错", async () => {
    const empty = new DatabaseSync(":memory:");
    const page = await listPublishedMajorEvents(makeD1(empty), { brand: "stake" });
    expect(page).toEqual({ items: [], nextCursor: null });
    expect(isMajorEventsUnavailableError(new Error("no such table: platform_major_events"))).toBe(true);
  });

  it("MajorEventItem 形状定死：字段齐全，eventType 为 10 项枚举之一", async () => {
    const page = await listPublishedMajorEvents(makeD1(db), { brand: "stake", limit: 1 });
    const item: MajorEventItem = page.items[0];
    expect(Object.keys(item).sort()).toEqual(
      ["eventType", "id", "isPinned", "platformSlug", "publishedAt", "sourceName", "sourceUrl", "summary", "title"].sort(),
    );
    expect(MAJOR_EVENT_TYPES).toHaveLength(10);
    for (const t of MAJOR_EVENT_TYPES) expect(typeof t).toBe("string");
    expect((MAJOR_EVENT_TYPES as readonly string[])).toContain(item.eventType);
  });
});

describe("词典 platform.updates.*（十语言）", () => {
  it("十语言均有标题 / 两列名 / 查看更多 / 实时 / 已暂停 / 更新于 / 采集失败 + 10 个事件类型", () => {
    // 根因修复 2026-12-02：本测试原先只断言 en + zh-CN，其余 8 语种缺 key
    // 无测试能发现（三次报告都写“非本 lane”）；现改为十语言全断言，
    // 与 tests/i18n-keys.test.ts 的齐 key 口径一致，缺 key 即失败。
    for (const locale of LOCALES) {
      const dict = JSON.parse(read(`locales/${locale}.json`)) as {
        platform: { updates: Record<string, unknown> & { eventType: Record<string, string> } };
      };
      const u = dict.platform.updates;
      for (const key of ["title", "majorEvents", "latestUpdates", "viewMore", "live", "paused", "lastCollected", "collectFailed", "empty", "emptyHint"]) {
        expect(typeof u[key] === "string" && (u[key] as string).length > 0, `${locale}.platform.updates.${key}`).toBe(true);
      }
      for (const type of MAJOR_EVENT_TYPES) {
        expect(typeof u.eventType[type] === "string" && u.eventType[type].length > 0, `${locale}.eventType.${type}`).toBe(true);
      }
      expect(u.eventType.other).not.toBe("other");
    }
    const zh = JSON.parse(read("locales/zh-CN.json")) as { platform: { updates: { title: string } } };
    const en = JSON.parse(read("locales/en.json")) as { platform: { updates: { title: string } } };
    expect(zh.platform.updates.title).toBe("平台动向");
    expect(en.platform.updates.title).toBe("Platform updates");
  });
});

describe("详情页与区块接线（源码断言）", () => {
  it("平台事实 section 已删，新 section 已接；updatesFeed 插槽留空", () => {
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(detail).not.toContain("platform-facts");
    expect(detail).not.toContain("buildPlatformFacts");
    expect(detail).not.toContain("visiblePlatformFacts");
    expect(detail).not.toContain("getPlatformFactsMeta");
    expect(detail).not.toContain("BrandUpdatesFeed");
    expect(detail).toContain("listPublishedMajorEvents");
    expect(detail).toContain("<PlatformUpdatesSection");
    // data-testid="platform-updates" 在 Section 组件内（见下一测试）。
    expect(read("components/evaluation/PlatformUpdatesSection.tsx")).toContain('data-testid="platform-updates"');
    expect(detail).not.toContain("updatesFeed={");
    // 左列与右列并行取数，失败按空处理。
    expect(detail).toContain("listPublishedUpdates(db, {");
    expect(detail).toContain("listPublishedMajorEvents(db, { brand: platform.slug, limit: 5, locale })");
  });

  it("PlatformUpdatesSection：双空隐藏、单列全宽、桌面并排、手机 Tabs、左列查看更多调约定接口", () => {
    const section = read("components/evaluation/PlatformUpdatesSection.tsx");
    expect(section).toContain('data-testid="platform-updates"');
    expect(section).toContain("if (!hasMajor && !hasUpdates) return null");
    expect(section).toContain("lg:grid-cols-2");
    expect(section).toContain('role="tablist"');
    expect(section).toContain("/api/platform-events?");
    expect(section).toContain("MAJOR_FEED_LIMIT = 5");
    expect(section).toContain("PlatformUpdatesLive");
    expect(section).toContain('data-testid="platform-updates-right"');
    expect(section).toContain('data-testid="platform-updates-major"');
  });

  it("MajorEventCard：抄 UpdateCard 结构，事件类型徽章分色（安全红 / 监管橙 / 其余紫）", () => {
    const card = read("components/evaluation/MajorEventCard.tsx");
    expect(card).toContain('className="card min-w-0 p-4 sm:p-5"');
    expect(card).toContain("security_incident");
    expect(card).toContain("border-red-400/40");
    expect(card).toContain("border-orange-400/40");
    expect(card).toContain("border-violet-400/40");
    expect(card).toContain('target="_blank"');
    expect(card).toContain("viewOriginal");
    expect(card).not.toContain('from "./UpdateCard"');
    expect(card).not.toContain("import UpdateCard");
  });

  it("lib/detail-sections.ts 函数体未动：builder 与 getPlatformFactsMeta 仍在", () => {
    const lib = read("lib/detail-sections.ts");
    expect(lib).toContain("buildPlatformFacts");
    expect(lib).toContain("getPlatformFactsMeta");
    expect(lib).toContain("visiblePlatformFacts");
  });
});

describe("buildPlatformUpdatesLabels 服务端可用（部署阻塞 2 号）", () => {
  it("新模块无 'use client' 指令，导出 builder / 类型 / majorEventTypeLabel", () => {
    const mod = read("components/evaluation/platform-updates-labels.ts");
    // 指令行判定（注释里提及 use client 不算）：整行即 "use client" / 'use client'。
    expect(mod).not.toMatch(/^\s*["']use client["'];?\s*$/m);
    expect(mod).toContain("export function buildPlatformUpdatesLabels");
    expect(mod).toContain("export function majorEventTypeLabel");
    expect(mod).toContain("export interface PlatformUpdatesLabels");
  });

  it("builder 是纯函数：pick 回调拼出完整 label 组，缺 key 回退英文", () => {
    const labels = buildPlatformUpdatesLabels((_path, fallback) => fallback);
    expect(labels.title).toBe("Platform updates");
    expect(labels.majorEvents).toBe("Major events");
    expect(labels.latestUpdates).toBe("Latest updates");
    expect(labels.viewMore).toBe("Load more");
    expect(labels.live).toBe("Live updates");
    expect(labels.paused).toBe("Paused");
    expect(labels.lastCollected).toBe("Updated {time}");
    expect(labels.collectFailed).toContain("collection failed");
    expect(labels.empty).toBe("No recent updates yet");
    expect(labels.emptyHint).toContain("as soon as they're published");
    expect(Object.keys(labels.eventType).sort()).toEqual(
      ["listing", "delisting", "partnership", "product_launch", "security_incident", "regulatory", "funding", "rebrand", "maintenance", "other"].sort(),
    );
    expect(labels.eventType.listing).toBe("Listing");
    expect(majorEventTypeLabel("security_incident", labels)).toBe("Security incident");
    expect(majorEventTypeLabel("unknown_type", labels)).toBe("Other");
  });

  it("builder 按 platform.updates.* 路径取词典值", () => {
    const seen: string[] = [];
    const labels = buildPlatformUpdatesLabels((path, fallback) => {
      seen.push(path);
      return path === "platform.updates.title" ? "平台动向" : fallback;
    });
    expect(labels.title).toBe("平台动向");
    expect(seen).toContain("platform.updates.title");
    expect(seen).toContain("platform.updates.eventType.listing");
  });

  it("PlatformUpdatesSection 不再定义 builder，改从新模块 import（组件仍是 client）", () => {
    const section = read("components/evaluation/PlatformUpdatesSection.tsx");
    expect(section).toContain('"use client"');
    expect(section).not.toContain("export function buildPlatformUpdatesLabels");
    expect(section).not.toContain("export function majorEventTypeLabel");
    expect(section).not.toContain("export interface PlatformUpdatesLabels");
    expect(section).toContain('from "./platform-updates-labels"');
    expect(section).not.toContain('from "./PlatformUpdatesSection"');
  });

  it("PlatformUpdatesLive 的类型 import 源改为新模块", () => {
    const live = read("components/evaluation/PlatformUpdatesLive.tsx");
    expect(live).toContain('from "./platform-updates-labels"');
    expect(live).not.toContain('type { PlatformUpdatesLabels } from "./PlatformUpdatesSection"');
  });
});

describe("迁移 076 重大事件译文列 + locale 回退", () => {
  const MIGRATION_076 = read("database/migration-076-major-events-translations-20261202.sql");
  const ROLLBACK_076 = read("database/migration-076-major-events-translations-20261202-ROLLBACK.sql");

  function makeDb076() {
    const d = new DatabaseSync(":memory:");
    d.exec(read("database/d1-schema.sql"));
    d.exec(MIGRATION);
    d.exec(MIGRATION_076);
    d.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('cex', 'CEX')").run();
    d.prepare(
      "INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('binance', 'binance', 'Binance', 'cex', 'https://binance.com')",
    ).run();
    return d;
  }

  function seedTranslated(
    d: DatabaseSync,
    translationsJson: string | null,
    overrides: Record<string, unknown> = {},
  ) {
    const row = {
      platform_slug: "binance",
      title: "币安热钱包被盗 7,000 枚 BTC",
      summary: "中文摘要",
      event_type: "security_incident",
      source_name: "官方公告",
      source_url: "https://example.com/en-event",
      published_at: "2026-11-06T00:00:00.000Z",
      status: "published",
      sort_order: 0,
      is_pinned: 0,
      ...overrides,
    };
    const info = d
      .prepare(
        `INSERT INTO platform_major_events
          (platform_slug, title, summary, event_type, source_name, source_url,
           published_at, status, sort_order, is_pinned, translations_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.platform_slug,
        row.title,
        row.summary,
        row.event_type,
        row.source_name,
        row.source_url,
        row.published_at,
        row.status,
        row.sort_order,
        row.is_pinned,
        translationsJson,
      );
    return { ...row, id: Number(info.lastInsertRowid) };
  }

  const EN_JSON = JSON.stringify({
    en: { title: "Binance hot wallet hacked for 7,000 BTC", summary: "English summary" },
  });

  it("迁移 076：加列成功（TEXT 可空）；回滚删列", () => {
    const scratch = new DatabaseSync(":memory:");
    scratch.exec(read("database/d1-schema.sql"));
    scratch.exec(MIGRATION);
    const before = scratch
      .prepare("SELECT name FROM pragma_table_info('platform_major_events') WHERE name='translations_json'")
      .all();
    expect(before).toHaveLength(0);
    scratch.exec(MIGRATION_076);
    const cols = scratch
      .prepare("SELECT name, type, \"notnull\" FROM pragma_table_info('platform_major_events') WHERE name='translations_json'")
      .all() as { name: string; type: string; notnull: number }[];
    expect(cols).toHaveLength(1);
    expect(cols[0].type).toBe("TEXT");
    expect(cols[0].notnull).toBe(0);
    scratch.exec(ROLLBACK_076);
    const after = scratch
      .prepare("SELECT name FROM pragma_table_info('platform_major_events') WHERE name='translations_json'")
      .all();
    expect(after).toHaveLength(0);
  });

  it("en 取译文，zh-CN 取原文，无译文语种（ko）回退中文", async () => {
    const d = makeDb076();
    seedTranslated(d, EN_JSON);
    const en = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "en" });
    expect(en.items).toHaveLength(1);
    expect(en.items[0].title).toBe("Binance hot wallet hacked for 7,000 BTC");
    expect(en.items[0].summary).toBe("English summary");
    const zh = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "zh-CN" });
    expect(zh.items[0].title).toBe("币安热钱包被盗 7,000 枚 BTC");
    expect(zh.items[0].summary).toBe("中文摘要");
    const ko = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "ko" });
    expect(ko.items[0].title).toBe("币安热钱包被盗 7,000 枚 BTC");
  });

  it("逐字段回退：en 只有 summary 时 title 用原文；空 title 用原文", async () => {
    const d = makeDb076();
    seedTranslated(
      d,
      JSON.stringify({ en: { summary: "Only summary translated" } }),
      { source_url: "https://example.com/en-partial" },
    );
    seedTranslated(d, JSON.stringify({ en: { title: "  ", summary: "EN s2" } }), {
      source_url: "https://example.com/en-blank-title",
      published_at: "2026-11-07T00:00:00.000Z",
    });
    const page = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "en", limit: 10 });
    const byUrl = new Map(page.items.map((i) => [i.sourceUrl, i]));
    expect(byUrl.get("https://example.com/en-partial")?.title).toBe("币安热钱包被盗 7,000 枚 BTC");
    expect(byUrl.get("https://example.com/en-partial")?.summary).toBe("Only summary translated");
    expect(byUrl.get("https://example.com/en-blank-title")?.title).toBe("币安热钱包被盗 7,000 枚 BTC");
    expect(byUrl.get("https://example.com/en-blank-title")?.summary).toBe("EN s2");
  });

  it("非法 JSON / NULL 译文不 500，回退中文原文", async () => {
    const d = makeDb076();
    seedTranslated(d, "{bad json", { source_url: "https://example.com/en-bad-json" });
    seedTranslated(d, null, {
      source_url: "https://example.com/en-null",
      published_at: "2026-11-07T00:00:00.000Z",
    });
    const page = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "en", limit: 10 });
    expect(page.items).toHaveLength(2);
    for (const item of page.items) expect(item.title).toBe("币安热钱包被盗 7,000 枚 BTC");
  });

  it("缺列旧库（只应用 071）：en 请求仍返回中文原文，不空列、不 500", async () => {
    const d = new DatabaseSync(":memory:");
    d.exec(read("database/d1-schema.sql"));
    d.exec(MIGRATION);
    d.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('cex', 'CEX')").run();
    d.prepare(
      "INSERT INTO platforms (id, slug, name, category, official_url) VALUES ('binance', 'binance', 'Binance', 'cex', 'https://binance.com')",
    ).run();
    d.prepare(
      `INSERT INTO platform_major_events
        (platform_slug, title, summary, event_type, source_name, source_url, published_at, status)
       VALUES ('binance','币安热钱包被盗 7,000 枚 BTC','中文摘要','security_incident','官方公告','https://example.com/en-legacy','2026-11-06T00:00:00.000Z','published')`,
    ).run();
    const page = await listPublishedMajorEvents(makeD1(d), { brand: "binance", locale: "en" });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].title).toBe("币安热钱包被盗 7,000 枚 BTC");
  });

  it("localizeMajorEvent 纯函数：zh-CN 直通、无 locale 直通、缺语种回退、非法 JSON 回退", async () => {
    const { localizeMajorEvent } = await import("@/lib/platform-events");
    expect(localizeMajorEvent("中", "摘", EN_JSON, "zh-CN")).toEqual({ title: "中", summary: "摘" });
    expect(localizeMajorEvent("中", "摘", EN_JSON, null)).toEqual({ title: "中", summary: "摘" });
    expect(localizeMajorEvent("中", "摘", EN_JSON, "ko")).toEqual({ title: "中", summary: "摘" });
    expect(localizeMajorEvent("中", "摘", "{nope", "en")).toEqual({ title: "中", summary: "摘" });
    expect(localizeMajorEvent("中", null, EN_JSON, "en")).toEqual({
      title: "Binance hot wallet hacked for 7,000 BTC",
      summary: "English summary", // 原文 summary 为 null 时译文 summary 照常采用
    });
  });

  it("接线：详情页传 locale、API 路由透传 locale、左列查看更多带 locale", () => {
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(detail).toContain("listPublishedMajorEvents(db, { brand: platform.slug, limit: 5, locale })");
    const route = read("app/api/platform-events/route.ts");
    expect(route).toContain('sp.get("locale")');
    expect(route).toContain("listPublishedMajorEvents(db, { brand, limit, cursor, locale })");
    const section = read("components/evaluation/PlatformUpdatesSection.tsx");
    expect(section).toContain("locale, limit: String(MAJOR_FEED_LIMIT)");
  });
});
