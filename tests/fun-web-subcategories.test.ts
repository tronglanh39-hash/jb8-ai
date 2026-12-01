/**
 * H 组 Fun Web 子类目（2026-11-27，用户 2026-11-27 23:30 决定）实测：
 * 内存 D1（node:sqlite）+ d1-schema + migration-002/006/008/011/017
 * + database/seed-fun-web.sql（5 家成人视频 + ESLive）+ migration-018（两家 VPN）
 * + database/migration-019-funweb-subcategories.sql。
 * 断言：表结构与四子类目、九语言名称、归属清单（成人视频 5 家、体育直播 ESLive、
 * VPN 两家；影视暂无归属）、幂等重跑、lib 回退规则、后台 API
 *（增删改名、排序、显隐、删除守卫、平台指派、审计）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";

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

const { db, makeD1, cookieJar } = await import("./fake-d1");
const d1 = makeD1(db);

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
const ADULT_SLUGS = ["missav", "pornhub", "xvideos", "xnxx", "xhamster"];
const CJK = /[\u4e00-\u9fff]/;
const NO_CJK_LOCALES = ["en", "ko", "th", "es", "fr", "ar"] as const;

const migration019 = fs.readFileSync(
  path.join(process.cwd(), "database/migration-019-funweb-subcategories.sql"),
  "utf8",
);

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

beforeAll(async () => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-002-reviews.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-008-default-rating.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-017-default-ratings.sql"), "utf8"));
  // platform_rating_adjustments 不在 migration-002 里（与 i18n-a 同款内联建表），
  // getEffectiveRating 读它，缺表会抛错。
  db.exec(`CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
      id TEXT PRIMARY KEY,
      platform_slug TEXT NOT NULL,
      manual_rating REAL NOT NULL CHECK (manual_rating >= 0 AND manual_rating <= 5),
      reason TEXT NOT NULL,
      admin_id TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reverted_at TEXT,
      reverted_by TEXT NOT NULL DEFAULT ''
    )`);
  // Fun Web 平台行最小夹具（不直接跑 seed-fun-web.sql：种子要求先应用
  // migration-013（logo_path_prev 列）与 migration-015-funweb-adjust.sql
  //（is_adult 列与 logo_kind 'user' 取值），整条链涉及 B/C 组在制品；
  // 与 G 组 fun-web-vpn.test.ts 同款做法：本测试只建归属断言需要的行，
  // 保持独立）。夹具只建归属断言需要的列，slug / 分类与
  // seed-fun-web.sql（5 家成人视频 + ESLive）及 migration-018（两家 VPN）
  // 核对一致；logo_kind / 官网 / 简介等字段以种子文件为准，本测试不断言。
  db.exec(`INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active)
    VALUES ('fun-web', 'Fun Web', '', 4, 1);
  INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, official_url, sort_order, active, default_rating, created_by) VALUES
    ('seed_missav', 'missav', 'MissAV', 'MissAV', 'fun-web', 'https://missav.ws', 10, 1, 5.0, 'seed-b-group'),
    ('seed_pornhub', 'pornhub', 'Pornhub', 'Pornhub', 'fun-web', 'https://www.pornhub.com', 20, 1, 5.0, 'seed-b-group'),
    ('seed_xvideos', 'xvideos', 'XVideos', 'XVideos', 'fun-web', 'https://www.xvideos.com', 30, 1, 5.0, 'seed-b-group'),
    ('seed_xnxx', 'xnxx', 'XNXX', 'XNXX', 'fun-web', 'https://www.xnxx.com', 40, 1, 5.0, 'seed-b-group'),
    ('seed_xhamster', 'xhamster', 'xHamster', 'xHamster', 'fun-web', 'https://www.xhamster.com', 50, 1, 5.0, 'seed-b-group'),
    ('seed_eslive', 'eslive', 'ESLive', 'ESLive', 'fun-web', '', 60, 1, 5.0, 'seed-b-group');`);
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-018-funweb-vpn.sql"), "utf8"));
  db.exec(migration019);
  // 后台 API 用管理员：建号 + 登录（与 admin-api.test.ts 同款）。
  const setup = await import("@/app/api/admin/setup/route");
  const s = await call(setup.GET());
  expect(s.body.ok).toBe(true);
  const created = await call(
    setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })),
  );
  expect(created.status).toBe(201);
  const login = await import("@/app/api/admin/auth/login/route");
  const logged = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  expect(logged.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
});

describe("H 组：migration-019 子类目结构与归属", () => {
  it("四个子类目：slug / 排序 10–40 / 启用", () => {
    const rows = db
      .prepare("SELECT slug, name, sort_order, active FROM fun_web_subcategories ORDER BY sort_order")
      .all() as Array<{ slug: string; name: string; sort_order: number; active: number }>;
    expect(rows.map((r) => r.slug)).toEqual(["adult-video", "movies-tv", "vpn", "sports-live"]);
    expect(rows.map((r) => r.name)).toEqual(["Adult Videos", "Movies & TV", "VPN", "Live Sports"]);
    expect(rows.map((r) => r.sort_order)).toEqual([10, 20, 30, 40]);
    expect(rows.every((r) => r.active === 1)).toBe(true);
  });

  it("名称九语言：4×9=36 行、每子类目 9 语言齐全、非 CJK 语言不含 CJK 字符", () => {
    const rows = db
      .prepare("SELECT subcategory_id, locale, name, status FROM fun_web_subcategory_translations")
      .all() as Array<{ subcategory_id: string; locale: string; name: string; status: string }>;
    expect(rows).toHaveLength(36);
    for (const r of rows) {
      expect(r.status).toBe("published");
      expect(r.name.length, `${r.subcategory_id} ${r.locale}: 名称为空`).toBeGreaterThan(0);
      if ((NO_CJK_LOCALES as readonly string[]).includes(r.locale)) {
        expect(r.name, `${r.locale} 名称含 CJK`).not.toMatch(CJK);
      }
    }
    for (const sub of ["sub_adult_video", "sub_movies_tv", "sub_vpn", "sub_sports_live"]) {
      const locs = rows
        .filter((r) => r.subcategory_id === sub)
        .map((r) => r.locale)
        .sort();
      expect(locs).toEqual([...LOCALES].sort());
    }
    const zh = rows.find((r) => r.subcategory_id === "sub_adult_video" && r.locale === "zh-CN");
    expect(zh?.name).toBe("成人视频");
    const ar = rows.find((r) => r.subcategory_id === "sub_sports_live" && r.locale === "ar");
    expect(ar?.name).toBe("بث رياضي مباشر");
  });

  it("归属：成人视频恰好 5 家、体育直播 ESLive、VPN 两家；影视暂无归属", () => {
    const links = db
      .prepare(
        `SELECT s.slug AS sub, p.slug AS platform FROM platform_subcategory ps
          JOIN fun_web_subcategories s ON s.id = ps.subcategory_id
          JOIN platforms p ON p.id = ps.platform_id ORDER BY s.sort_order, p.slug`,
      )
      .all() as Array<{ sub: string; platform: string }>;
    expect(links).toHaveLength(8);
    expect(links.filter((l) => l.sub === "adult-video").map((l) => l.platform).sort()).toEqual(
      [...ADULT_SLUGS].sort(),
    );
    expect(links.filter((l) => l.sub === "sports-live").map((l) => l.platform)).toEqual(["eslive"]);
    expect(links.filter((l) => l.sub === "vpn").map((l) => l.platform).sort()).toEqual([
      "nordvpn",
      "surfshark",
    ]);
    expect(links.filter((l) => l.sub === "movies-tv")).toHaveLength(0);
    // 其它三类平台不得挂子类目：归属行只含 fun-web 平台。
    const cats = db
      .prepare("SELECT DISTINCT p.category FROM platform_subcategory ps JOIN platforms p ON p.id = ps.platform_id")
      .all() as Array<{ category: string }>;
    expect(cats.map((c) => c.category)).toEqual(["fun-web"]);
  });

  it("幂等：重跑 migration-019，子类目 / 翻译 / 归属行数不变", () => {
    db.exec(migration019);
    const n = (sql: string) =>
      (db.prepare(sql).get() as { n: number }).n;
    expect(n("SELECT COUNT(*) AS n FROM fun_web_subcategories")).toBe(4);
    expect(n("SELECT COUNT(*) AS n FROM fun_web_subcategory_translations")).toBe(36);
    expect(n("SELECT COUNT(*) AS n FROM platform_subcategory")).toBe(8);
  });
});

describe("H 组：lib/fun-web-subcategories 读取与回退", () => {
  it("getFunWebSubcategories：zh-CN 取中文名；en 取英文名", async () => {
    const { getFunWebSubcategories } = await import("@/lib/fun-web-subcategories");
    const zh = await getFunWebSubcategories(d1, "zh-CN");
    expect(zh.map((s) => s.slug)).toEqual(["adult-video", "movies-tv", "vpn", "sports-live"]);
    expect(zh.map((s) => s.name)).toEqual(["成人视频", "影视", "VPN", "体育直播"]);
    expect(zh.every((s) => s.nameFallback === false)).toBe(true);
    expect(zh.find((s) => s.slug === "adult-video")?.platformCount).toBe(5);
    expect(zh.find((s) => s.slug === "sports-live")?.platformCount).toBe(1);
    expect(zh.find((s) => s.slug === "vpn")?.platformCount).toBe(2);
    expect(zh.find((s) => s.slug === "movies-tv")?.platformCount).toBe(0);
    const en = await getFunWebSubcategories(d1, "en");
    expect(en.map((s) => s.name)).toEqual(["Adult Videos", "Movies & TV", "VPN", "Live Sports"]);
  });

  it("缺译回退英文并标注：删掉影视 ko 翻译后 name=英文、nameFallback=true、missingLocales 含 ko", async () => {
    const { getFunWebSubcategories } = await import("@/lib/fun-web-subcategories");
    db.prepare("DELETE FROM fun_web_subcategory_translations WHERE subcategory_id = 'sub_movies_tv' AND locale = 'ko'").run();
    const ko = await getFunWebSubcategories(d1, "ko");
    const movies = ko.find((s) => s.slug === "movies-tv");
    expect(movies?.name).toBe("Movies & TV");
    expect(movies?.nameFallback).toBe(true);
    expect(movies?.missingLocales).toContain("ko");
    // 恢复（后续用例仍需 36 行）。
    db.prepare(
      "INSERT OR REPLACE INTO fun_web_subcategory_translations (subcategory_id, locale, name, status, reviewed) VALUES ('sub_movies_tv', 'ko', '영화 & TV', 'published', 1)",
    ).run();
    const ko2 = await getFunWebSubcategories(d1, "ko");
    expect(ko2.find((s) => s.slug === "movies-tv")?.name).toBe("영화 & TV");
    expect(ko2.find((s) => s.slug === "movies-tv")?.nameFallback).toBe(false);
  });

  it("getPlatformSubcategories：missav/pornhub 属成人视频；未知 slug 得空 Map；无库返回空", async () => {
    const { getPlatformSubcategories, getFunWebSubcategories } = await import("@/lib/fun-web-subcategories");
    const m = await getPlatformSubcategories(d1, ["missav", "pornhub", "no-such-slug"], "zh-CN");
    expect(m.get("missav")?.map((s) => s.slug)).toEqual(["adult-video"]);
    expect(m.get("missav")?.[0]?.name).toBe("成人视频");
    expect(m.get("pornhub")?.map((s) => s.slug)).toEqual(["adult-video"]);
    expect(m.has("no-such-slug")).toBe(false);
    expect((await getFunWebSubcategories(null, "zh-CN"))).toEqual([]);
    expect((await getPlatformSubcategories(null, ["missav"], "zh-CN")).size).toBe(0);
  });

  it("getFunWebSubcategoryBySlug：movies-tv 存在、0 站点；未知 slug 返回 null", async () => {
    const { getFunWebSubcategoryBySlug } = await import("@/lib/fun-web-subcategories");
    const movies = await getFunWebSubcategoryBySlug(d1, "movies-tv", "en");
    expect(movies?.name).toBe("Movies & TV");
    expect(movies?.platformCount).toBe(0);
    expect(await getFunWebSubcategoryBySlug(d1, "no-such", "en")).toBeNull();
  });
});

describe("H 组：后台子类目 API（内存 D1 实测）", () => {
  it("未登录 GET 401；登录后列表 4 项、成人视频 5 站、缺译仅 ru（种子无 ru 行，一期内容未补）", async () => {
    const route = await import("@/app/api/admin/fun-web-subcategories/route");
    cookieJar.clear();
    const unauth = await call(route.GET(req("/api/admin/fun-web-subcategories")));
    expect(unauth.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    const list = await call(route.GET(req("/api/admin/fun-web-subcategories")));
    expect(list.status).toBe(200);
    const items = list.body.data?.items ?? [];
    expect(items).toHaveLength(4);
    const adult = items.find((x) => x.slug === "adult-video");
    expect(adult?.platform_count).toBe(5);
    expect(adult?.missing_locales).toEqual(["ru"]);
    expect((adult?.names as Record<string, string>)?.["zh-CN"]).toBe("成人视频");
  });

  it("新增：slug 校验、201、九语言名写入；重名 slug 409", async () => {
    const route = await import("@/app/api/admin/fun-web-subcategories/route");
    const bad = await call(route.POST(json({ slug: "Bad Slug!", name: "Bad" })));
    expect(bad.status).toBe(400);
    const created = await call(
      route.POST(json({ slug: "test-sub", name: "Test Sub", names: { "zh-CN": "测试子类目", en: "Test Sub" } })),
    );
    expect(created.status).toBe(201);
    expect((created.body.data as { id: string }).id).toBe("sub_test_sub");
    const dup = await call(route.POST(json({ slug: "test-sub", name: "Again" })));
    expect(dup.status).toBe(409);
    const one = await import("@/app/api/admin/fun-web-subcategories/[id]/route");
    const got = await call(one.GET(req(""), ctx({ id: "sub_test_sub" })));
    expect(got.status).toBe(200);
    expect((got.body.data as { missing_locales: string[] }).missing_locales).not.toContain("zh-CN");
    expect((got.body.data as { missing_locales: string[] }).missing_locales).toContain("ko");
  });

  it("改名/排序/显隐：PATCH 改英文名与 ko 译名；空字符串删译名（回退英文）", async () => {
    const one = await import("@/app/api/admin/fun-web-subcategories/[id]/route");
    const patched = await call(
      one.PATCH(json({ name: "Test Sub 2", sort_order: 99, names: { ko: "테스트", "zh-CN": "" } }), ctx({ id: "sub_test_sub" })),
    );
    expect(patched.status).toBe(200);
    const got = await call(one.GET(req(""), ctx({ id: "sub_test_sub" })));
    expect((got.body.data as { name: string }).name).toBe("Test Sub 2");
    expect((got.body.data as { sort_order: number }).sort_order).toBe(99);
    expect((got.body.data as { names: Record<string, string> }).names.ko).toBe("테스트");
    expect((got.body.data as { missing_locales: string[] }).missing_locales).toContain("zh-CN");
    const { getFunWebSubcategories } = await import("@/lib/fun-web-subcategories");
    const zh = await getFunWebSubcategories(d1, "zh-CN");
    expect(zh.find((s) => s.slug === "test-sub")?.name).toBe("Test Sub 2");
    expect(zh.find((s) => s.slug === "test-sub")?.nameFallback).toBe(true);
  });

  it("删除守卫：有站点的成人视频 409；空的测试子类目可删，删后列表回到 4 项", async () => {
    const one = await import("@/app/api/admin/fun-web-subcategories/[id]/route");
    const blocked = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: "sub_adult_video" })));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error?.message).toMatch(/5/);
    const gone = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: "sub_test_sub" })));
    expect(gone.status).toBe(200);
    const route = await import("@/app/api/admin/fun-web-subcategories/route");
    const list = await call(route.GET(req("/api/admin/fun-web-subcategories")));
    expect(list.body.data?.items).toHaveLength(4);
  });

  it("指派：missav 改挂影视后成人视频剩 4 家；非 fun-web 平台 400；未知子类目 404；改回后恢复 5 家", async () => {
    const assign = await import("@/app/api/admin/fun-web-subcategories/assign/route");
    // 非 fun-web 平台行（直接插一行 cex 平台作反例；先补 cex 分类行，否则外键失败）。
    db.prepare(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'Crypto CEX', '', 1, 1)",
    ).run();
    db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active) VALUES ('seed_testcex', 'testcex', 'TestCEX', 'TestCEX', 'cex', '', '', 'https://example.com', '', '#7C5CFF', '', 'jb8', '', 0, 10, 1)",
    ).run();
    const notFun = await call(
      assign.POST(json({ platform_id: "seed_testcex", subcategory_ids: ["sub_vpn"] })),
    );
    expect(notFun.status).toBe(400);
    const unknown = await call(
      assign.POST(json({ platform_id: "seed_missav", subcategory_ids: ["sub_nope"] })),
    );
    expect(unknown.status).toBe(404);
    const moved = await call(
      assign.POST(json({ platform_id: "seed_missav", subcategory_ids: ["sub_movies_tv"] })),
    );
    expect(moved.status).toBe(200);
    const { getPlatformSubcategories } = await import("@/lib/fun-web-subcategories");
    expect((await getPlatformSubcategories(d1, ["missav"], "en")).get("missav")?.map((s) => s.slug)).toEqual([
      "movies-tv",
    ]);
    const route = await import("@/app/api/admin/fun-web-subcategories/route");
    const list = await call(route.GET(req("/api/admin/fun-web-subcategories")));
    expect(list.body.data?.items?.find((x) => x.slug === "adult-video")?.platform_count).toBe(4);
    expect(list.body.data?.items?.find((x) => x.slug === "movies-tv")?.platform_count).toBe(1);
    const back = await call(
      assign.POST(json({ platform_id: "seed_missav", subcategory_ids: ["sub_adult_video"] })),
    );
    expect(back.status).toBe(200);
    const list2 = await call(route.GET(req("/api/admin/fun-web-subcategories")));
    expect(list2.body.data?.items?.find((x) => x.slug === "adult-video")?.platform_count).toBe(5);
    expect(list2.body.data?.items?.find((x) => x.slug === "movies-tv")?.platform_count).toBe(0);
  });

  it("审计：子类目创建/修改/删除/指派均有 audit_logs 行", () => {
    const rows = db
      .prepare("SELECT action, entity FROM audit_logs WHERE action LIKE 'fun_web_subcategory%' ORDER BY created_at")
      .all() as Array<{ action: string; entity: string }>;
    const actions = rows.map((r) => r.action);
    expect(actions).toContain("fun_web_subcategory.create");
    expect(actions).toContain("fun_web_subcategory.update");
    expect(actions).toContain("fun_web_subcategory.delete");
    expect(actions).toContain("fun_web_subcategory.assign");
  });
});
