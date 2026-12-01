/**
 * 标签系统测试（C 组，2026-11-27，migration-016）。
 * 覆盖：迁移幂等（执行两次）与表结构；16 标签 × 9 语言与静态定义一致；
 * 迁移种子打标与 lib/data/tags.ts 交叉校验（在 fixture 平台行上实测）；
 * getTagsForPlatforms 缺译回退英文 + fallback 标记；未知平台/未知标签；
 * 静态表一致性；后台 API（新建 / 改名 / 打标持久化 / 有使用删 409 / 审计）。
 * 与 tests/admin-api.test.ts 同款内存 D1（node:sqlite）+ 路由直调。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it, vi } from "vitest";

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

const MIGRATION_016 = fs.readFileSync(path.join(process.cwd(), "database/migration-016-tags.sql"), "utf8");

/** fixture 平台（迁移执行前插入，供种子打标实测用）。 */
function seedFixtures() {
  db.exec(`
    INSERT OR IGNORE INTO platform_categories (slug, name, description) VALUES
      ('cex', 'CEX', ''), ('dex', 'DEX', ''), ('casino', 'Casino', ''), ('fun-web', 'Fun Web', '');
    INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, official_url) VALUES
      ('p-binance', 'binance', 'Binance', 'Binance', 'cex', 'https://www.binance.com'),
      ('p-dydx', 'dydx', 'dYdX', 'dYdX', 'dex', 'https://dydx.trade'),
      ('p-bc-game', 'bc-game', 'BC.GAME', 'BC.GAME', 'casino', 'https://bc.game'),
      ('p-missav', 'missav', 'MissAV', 'MissAV', 'fun-web', 'https://missav.com');
  `);
}

describe("标签系统 migration-016（内存 D1 实测）", () => {
  beforeAll(async () => {
    // 1) 建号 + 登录（后台接口须过 guard("platforms")）。
    const setup = await import("@/app/api/admin/setup/route");
    const s = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(s.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const l = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(l.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    // 2) fixture 平台先落库，再执行迁移两次（幂等）。
    seedFixtures();
    db.exec(MIGRATION_016);
    db.exec(MIGRATION_016);
    // F3（C9）：补 Jupiter/Phemex/CoinEx 的 6 行打标，使库内总数与
    // TAG_ASSIGNMENTS 一致（016 种子打标 131 行；静态表为 137 行）。
    // 生产来源是 database/migration-029-f3-data-fixes.sql §5（由
    // tests/f3-data-leftover-fixes.test.ts 覆盖）；本夹具库无
    // platform_detail_sections / platform_rewards 表，无法整份应用 029，
    // 故按 §5 原样补行——夹具平台 id 为 seed_<slug>（生产库为 cand_*），
    // 所以按 slug 查 id（与 016 种子打标同款写法）。
    db.exec(`
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_futures', 'migration-029-f3' FROM platforms WHERE slug = 'jupiter';
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'migration-029-f3' FROM platforms WHERE slug = 'jupiter';
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'migration-029-f3' FROM platforms WHERE slug = 'phemex';
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_staking', 'migration-029-f3' FROM platforms WHERE slug = 'coinex';
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_swap', 'migration-029-f3' FROM platforms WHERE slug = 'coinex';
      INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) SELECT id, 'tag_copy_trading', 'migration-029-f3' FROM platforms WHERE slug = 'coinex';
    `);
  });

  it("三张表存在；16 个标签；每个标签 9 语言齐全", () => {
    for (const t of ["tags", "tag_translations", "platform_tags"]) {
      const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t) as { name?: string } | undefined;
      expect(row?.name).toBe(t);
    }
    expect((db.prepare("SELECT COUNT(*) AS n FROM tags").get() as { n: number }).n).toBe(16);
    const perTag = db.prepare("SELECT tag_id, COUNT(*) AS n FROM tag_translations GROUP BY tag_id").all() as Array<{ tag_id: string; n: number }>;
    expect(perTag).toHaveLength(16);
    for (const r of perTag) expect(r.n).toBe(9);
  });

  it("标签定义与 lib/data/tags.ts 一致（slug、9 语言名）", async () => {
    const { TAG_DEFINITIONS } = await import("@/lib/data/tags");
    expect(TAG_DEFINITIONS).toHaveLength(16);
    for (const def of TAG_DEFINITIONS) {
      const row = db.prepare("SELECT slug, sort_order, active FROM tags WHERE id = ?").get(`tag_${def.slug.replaceAll("-", "_")}`) as
        | { slug: string; sort_order: number; active: number }
        | undefined;
      expect(row?.slug).toBe(def.slug);
      for (const [locale, name] of Object.entries(def.names)) {
        const tr = db.prepare("SELECT name FROM tag_translations WHERE tag_id = ? AND locale = ?").get(row ? `tag_${def.slug.replaceAll("-", "_")}` : "", locale) as { name?: string } | undefined;
        expect(tr?.name).toBe(name);
      }
    }
  });

  it("种子打标与 TAG_ASSIGNMENTS 一致（fixture 平台实测）", async () => {
    const { TAG_ASSIGNMENTS } = await import("@/lib/data/tags");
    const d1 = makeD1(db);
    const { getTagsForPlatforms } = await import("@/lib/tags");
    const bySlug = await getTagsForPlatforms(d1, ["binance", "dydx", "bc-game", "missav"], "zh-CN");
    const slugs = (s: string) => (bySlug.get(s) ?? []).map((t) => t.slug).sort();
    expect(slugs("binance")).toEqual([...TAG_ASSIGNMENTS.binance].sort());
    expect(slugs("dydx")).toEqual([...TAG_ASSIGNMENTS.dydx].sort());
    expect(slugs("bc-game")).toEqual([...TAG_ASSIGNMENTS["bc-game"]].sort());
    // Fun Web 提议打标不在 016 内：missav 在 016 执行后应无标签。
    expect(slugs("missav")).toEqual([]);
    // 全库打标总数 = 库内已有平台在 TAG_ASSIGNMENTS 内的条数之和
    //（setup/login 已触发 seedIfEmpty，全库 43 家都在，总数应为 134：
    // 016 种子打标 128 + 029 补标 6）。
    const present = (db.prepare("SELECT slug FROM platforms WHERE deleted_at IS NULL").all() as Array<{ slug: string }>).map((r) => r.slug);
    const total = (db.prepare("SELECT COUNT(*) AS n FROM platform_tags").get() as { n: number }).n;
    expect(total).toBe(present.reduce((sum, s) => sum + (TAG_ASSIGNMENTS[s]?.length ?? 0), 0));
  });

  it("缺译回退英文并标 fallback=true；未知平台返回空", async () => {
    const d1 = makeD1(db);
    const { getTagsForPlatforms } = await import("@/lib/tags");
    // 删掉 futures 的韩语名：ko 请求应回退英文名 Futures。
    db.prepare("DELETE FROM tag_translations WHERE tag_id = 'tag_futures' AND locale = 'ko'").run();
    const bySlug = await getTagsForPlatforms(d1, ["binance", "no-such-platform"], "ko");
    const futures = (bySlug.get("binance") ?? []).find((t) => t.slug === "futures");
    expect(futures?.name).toBe("Futures");
    expect(futures?.fallback).toBe(true);
    const spot = (bySlug.get("binance") ?? []).find((t) => t.slug === "spot");
    expect(spot?.fallback).toBe(false);
    expect(bySlug.get("no-such-platform") ?? []).toEqual([]);
  });

  it("resolveTagFilter：未知标签返回 null；旧库（无表）返回 null 不抛错", async () => {
    const d1 = makeD1(db);
    const { resolveTagFilter } = await import("@/lib/tags");
    expect(await resolveTagFilter(d1, "futures", "zh-CN")).toBe("futures");
    expect(await resolveTagFilter(d1, "not-a-tag", "zh-CN")).toBeNull();
    expect(await resolveTagFilter(d1, "", "zh-CN")).toBeNull();
    const emptyDb = new DatabaseSync(":memory:");
    const emptyD1 = makeD1(emptyDb);
    expect(await resolveTagFilter(emptyD1, "futures", "zh-CN")).toBeNull();
    // db 为 null 时走静态定义兜底：已知标签返回 slug，未知返回 null。
    expect(await resolveTagFilter(null, "futures", "zh-CN")).toBe("futures");
    expect(await resolveTagFilter(null, "not-a-tag", "zh-CN")).toBeNull();
  });

  it("静态表一致性：打标的平台 slug 都在 43 家内或为已知 Fun Web 6 站；打标的 tag 都有定义", async () => {
    const { TAG_DEFINITIONS, TAG_ASSIGNMENTS, TAG_ASSIGNMENTS_FUN_WEB_PROPOSED } = await import("@/lib/data/tags");
    const { PLATFORMS } = await import("@/lib/data/platforms");
    const knownSlugs = new Set([...PLATFORMS.map((p) => p.slug), ...Object.keys(TAG_ASSIGNMENTS_FUN_WEB_PROPOSED)]);
    const knownTags = new Set(TAG_DEFINITIONS.map((t) => t.slug));
    expect(PLATFORMS).toHaveLength(43);
    for (const [slug, tags] of Object.entries({ ...TAG_ASSIGNMENTS, ...TAG_ASSIGNMENTS_FUN_WEB_PROPOSED })) {
      expect(knownSlugs.has(slug)).toBe(true);
      for (const tag of tags) expect(knownTags.has(tag)).toBe(true);
    }
  });
});

describe("标签后台 API（内存 D1 实测）", () => {
  it("POST 新建：缺 en 400；非法 slug 400；成功 201；重复 409", async () => {
    const route = await import("@/app/api/admin/tags/route");
    const noEn = await call(route.POST(json({ slug: "test-tag", names: { "zh-CN": "测试" } })));
    expect(noEn.status).toBe(400);
    const badSlug = await call(route.POST(json({ slug: "Bad_Slug", names: { en: "Test" } })));
    expect(badSlug.status).toBe(400);
    const created = await call(
      route.POST(json({ slug: "test-tag", names: { en: "Test Tag", "zh-CN": "测试标签" }, sort_order: 95 })),
    );
    expect(created.status).toBe(201);
    expect((created.body.data as { slug: string }).slug).toBe("test-tag");
    const dup = await call(route.POST(json({ slug: "test-tag", names: { en: "Test Tag 2" } })));
    expect(dup.status).toBe(409);
  });

  it("PATCH 改名：en 删空 400；改名 + 停用成功；GET 单条可见", async () => {
    const route = await import("@/app/api/admin/tags/[id]/route");
    const delEn = await call(route.PATCH(json({ names: { en: "" } }), ctx({ id: "tag_test_tag" })));
    expect(delEn.status).toBe(400);
    const patched = await call(
      route.PATCH(json({ names: { en: "Test Tag Renamed", ko: "테스트" }, active: false }), ctx({ id: "tag_test_tag" })),
    );
    expect(patched.status).toBe(200);
    const got = await call(route.GET(req(""), ctx({ id: "tag_test_tag" })));
    expect(got.status).toBe(200);
    expect((got.body.data as { names: Record<string, string> }).names.en).toBe("Test Tag Renamed");
    expect((got.body.data as { active: boolean }).active).toBe(false);
  });

  it("PUT 平台打标：停用标签 400；打标持久化；审计有记录；DELETE 有使用 409、无使用 200", async () => {
    const tagsRoute = await import("@/app/api/admin/platforms/[id]/tags/route");
    // 平台行 id 由 seedIfEmpty 生成，不假设为 p-binance：按 slug 查。
    const binanceId = (db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string }).id;
    // test-tag 已停用：不可打标。
    const inactive = await call(
      tagsRoute.PUT(json({ tagIds: ["tag_test_tag"] }), ctx({ id: binanceId })),
    );
    expect(inactive.status).toBe(400);
    // 打标：binance 原有 5 个 → 换成 spot + futures 两个。
    const put = await call(
      tagsRoute.PUT(json({ tagIds: ["tag_spot", "tag_futures"] }), ctx({ id: binanceId })),
    );
    expect(put.status).toBe(200);
    const got = await call(tagsRoute.GET(req(""), ctx({ id: binanceId })));
    expect(got.status).toBe(200);
    expect((got.body.data as { assigned: string[] }).assigned.sort()).toEqual(["tag_futures", "tag_spot"]);
    const auditRow = db.prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'platform.tags.update'").get(binanceId) as { action?: string } | undefined;
    expect(auditRow?.action).toBe("platform.tags.update");
    // spot 仍被 binance 使用：删 409；test-tag 无人使用：删 200。
    const delRoute = await import("@/app/api/admin/tags/[id]/route");
    const inUse = await call(delRoute.DELETE(req("", { method: "DELETE" }), ctx({ id: "tag_spot" })));
    expect(inUse.status).toBe(409);
    expect(inUse.body.error?.code).toBe("TAG_IN_USE");
    const unused = await call(delRoute.DELETE(req("", { method: "DELETE" }), ctx({ id: "tag_test_tag" })));
    expect(unused.status).toBe(200);
  });
});
