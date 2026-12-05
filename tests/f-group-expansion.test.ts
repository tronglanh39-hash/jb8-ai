/**
 * F 组：后台与语言（2026-11-27，大扩容）实测。
 * 详情三区后台接线（migration-012）/ Logo 替换与回滚（migration-013）/
 * 平台简介多语言后台化（migration-013）/ TikTok·YouTube 禁用修复 /
 * Fun Web 复用 /admin/platforms 编辑 / 奖励联调（C 组 migration-011）。
 * 内存 D1（node:sqlite）+ 各迁移文件实测；只用本地库，不动线上 D1。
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

const { db, cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; item?: Record<string, unknown> };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const MIGRATION_013 = "database/migration-013-platform-i18n-seed.sql";
const BINANCE_ID = "seed_binance";

describe("F 组：后台与语言（内存 D1 实测）", () => {
  beforeAll(async () => {
    // 基础表（fake-d1 只含 d1-schema.sql）：按依赖顺序补迁移。
    db.exec(read("database/migration-003-v38.sql")); // fun-web 分类
    db.exec(read("database/migration-006-platform-rewards.sql")); // 奖励/FAQ/翻译链接列
    db.exec(read("database/migration-011-rewards-traceability.sql")); // 奖励来源/核验列
    db.exec(read("database/migration-012-detail-sections.sql")); // 详情三区表
    // 建号（内部调 seedIfEmpty，种 43 家平台 + zh-CN 翻译行 + 8 社区入口）。
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "F Test", password: "Test1234" })));
    expect(r.body.ok).toBe(true);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("migration-013 转录：210 条 INSERT 的文案与 lib/platform-i18n.ts 代码表逐字一致", async () => {
    const { PLATFORM_DESCRIPTION_I18N } = await import("@/lib/platform-i18n");
    const sql = read(MIGRATION_013);
    expect(sql).toContain("ALTER TABLE platforms ADD COLUMN logo_path_prev");
    expect(sql).toContain("UPDATE communities SET enabled = 0 WHERE slug IN ('tiktok', 'youtube')");
    // 每条 INSERT 的 description 字面量（SQL 转义 '' 还原后）须等于代码表原文。
    const re = /INSERT OR IGNORE INTO platform_translations \(platform_id, locale, name, tagline, description, status, reviewed\) SELECT id, '([a-z-]+)', name, tagline, '((?:[^']|'')*)', 'published', 1 FROM platforms WHERE slug = '([a-z0-9-]+)';/g;
    const seen = new Set<string>();
    let n = 0;
    for (const m of sql.matchAll(re)) {
      const [, locale, raw, slug] = m;
      // BK8 已于 2026-11-28 下线（migration-037）：代码表不再收录，
      // migration-013 的 7 条 bk8 历史行在库里无平台行时为空操作，只计数、不核对文案。
      if (slug === "bk8") {
        n++;
        continue;
      }
      // 2026-12-03 SEO Betting 描述去重：9 家 Betting 平台的回退表已改成
      // 最终 D1 专属描述，与 migration-013 的模板句有意不一致，只计数、不核对文案。
      // （7 家 + stake/cloudbet：migration-084 回退表同步 lane 同款豁免。）
      if (["bc-game", "betfury", "betpanda", "rainbet", "roobet", "shuffle", "thrill", "stake", "cloudbet"].includes(slug)) {
        n++;
        continue;
      }
      const desc = raw.replace(/''/g, "'");
      expect(PLATFORM_DESCRIPTION_I18N[slug]?.[locale as keyof (typeof PLATFORM_DESCRIPTION_I18N)[string]]).toBe(desc);
      seen.add(`${slug}:${locale}`);
      n++;
    }
    expect(n).toBe(210); // 30 家 × 7 语言（migration-013 历史文件本身未改；含已下线 BK8 的 7 条）
    expect(seen.size).toBe(140); // 210 − BK8 7 条 − Betting 9 家 × 7 语言 63 条
  });

  it("migration-013 应用：logo_path_prev 列 + 7 语言种子行 + TikTok/YouTube 禁用", () => {
    // 先造出线上缺陷态：两行 url 为后台管理页地址且 enabled=1（行不删除）。
    db.prepare("UPDATE communities SET url = ?, enabled = 1 WHERE slug IN ('tiktok', 'youtube')")
      .run("https://jb8-ai.tronglanh39.workers.dev/admin/communities");
    // 库里已有的 ar 行（机器翻译）须不被覆盖：先写一行自定义 ar 描述。
    db.prepare(
      "INSERT INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES (?, 'ar', 'Binance', 'Global crypto exchange', 'CUSTOM-AR-KEEP', 'published', 1)",
    ).run(BINANCE_ID);
    db.exec(read(MIGRATION_013));
    const cols = db.prepare("PRAGMA table_info(platforms)").all() as Array<{ name: string }>;
    expect(cols.map((c) => c.name)).toContain("logo_path_prev");
    const counts = db.prepare("SELECT locale, COUNT(*) AS n FROM platform_translations GROUP BY locale ORDER BY locale").all() as Array<{ locale: string; n: number }>;
    const byLocale = Object.fromEntries(counts.map((r) => [r.locale, r.n]));
    // 种子覆盖 30 家原有平台：zh-CN 原有 43 行（种子 43 家，BK8 已下线）；en/ko/ja/th/es/fr 各新增 29 行（migration-013 的 bk8 7 行无平台行、为空操作）；ar 原 1 行自定义 + 其余 28 家新增。
    expect(byLocale["zh-CN"]).toBe(43);
    for (const l of ["en", "ko", "ja", "th", "es", "fr"]) expect(byLocale[l]).toBe(29);
    expect(byLocale["ar"]).toBe(29);
    const ar = db.prepare("SELECT description FROM platform_translations WHERE platform_id = ? AND locale = 'ar'").get(BINANCE_ID) as { description: string };
    expect(ar.description).toBe("CUSTOM-AR-KEEP"); // INSERT OR IGNORE 不覆盖已有行
    const en = db.prepare("SELECT description FROM platform_translations WHERE platform_id = ? AND locale = 'en'").get(BINANCE_ID) as { description: string };
    expect(en.description).toBe(
      "One of the largest crypto trading platforms in the world, offering spot and derivatives trading with a multilingual interface.",
    );
    // TikTok/YouTube：行仍在，enabled=0。
    const rows = db.prepare("SELECT slug, url, enabled FROM communities WHERE slug IN ('tiktok', 'youtube') ORDER BY slug").all() as Array<{ slug: string; url: string; enabled: number }>;
    expect(rows.map((r) => r.slug)).toEqual(["tiktok", "youtube"]);
    expect(rows.every((r) => r.enabled === 0)).toBe(true);
    // INSERT 语句可重复执行：再跑一次 INSERT 部分，行数不变。
    const inserts = read(MIGRATION_013).split("\n").filter((l) => l.startsWith("INSERT OR IGNORE INTO platform_translations"));
    for (const line of inserts) db.exec(line);
    const after = (db.prepare("SELECT COUNT(*) AS n FROM platform_translations").get() as { n: number }).n;
    expect(after).toBe(246); // zh-CN 43 行 + 29 家 × 7 语言（BK8 7 行无平台行；ar 含 1 行自定义）
  });

  it("简介读取 DB 优先、代码表回退：改 DB 行即生效，改回草稿即回退代码表", async () => {
    const { getPlatform } = await import("@/lib/content");
    const { PLATFORM_DESCRIPTION_I18N } = await import("@/lib/platform-i18n");
    const before = await getPlatform("en", "uniswap");
    expect(before?.description).toBe(PLATFORM_DESCRIPTION_I18N.uniswap.en);
    // 后台翻译面板改 en 描述为标记文本 → 前台即读 DB 行。
    const tr = await import("@/app/api/admin/platforms/[id]/translations/route");
    const uni = db.prepare("SELECT id FROM platforms WHERE slug = 'uniswap'").get() as { id: string };
    const saved = await call(
      tr.PUT(json({ locale: "en", name: "Uniswap", tagline: "Leading AMM DEX", description: "DB-WINS-MARKER", status: "published" }), ctx({ id: uni.id })),
    );
    expect(saved.status).toBe(200);
    expect((await getPlatform("en", "uniswap"))?.description).toBe("DB-WINS-MARKER");
    // 改回草稿 → 前台回退代码表（DB 行不再是已发布行）。
    db.prepare("UPDATE platform_translations SET status = 'draft' WHERE platform_id = ? AND locale = 'en'").run(uni.id);
    expect((await getPlatform("en", "uniswap"))?.description).toBe(PLATFORM_DESCRIPTION_I18N.uniswap.en);
    db.prepare("UPDATE platform_translations SET status = 'published' WHERE platform_id = ? AND locale = 'en'").run(uni.id);
  });

  it("TikTok/YouTube：getCommunities 返回 enabled=false，前台过滤谓词不再渲染这两条", async () => {
    const { getCommunities } = await import("@/lib/content");
    const all = await getCommunities();
    const bad = all.filter((c) => c.slug === "tiktok" || c.slug === "youtube");
    expect(bad).toHaveLength(2);
    expect(bad.every((c) => c.enabled === false)).toBe(true);
    // components/CommunityBar.tsx 的过滤谓词：isHttpUrl(url) && enabled !== false。
    const shown = all.filter((c) => c.url && /^https?:\/\//.test(c.url) && c.enabled !== false);
    expect(shown.find((c) => c.slug === "tiktok" || c.slug === "youtube")).toBeUndefined();
  });

  it("详情三区后台 API：建/改/查/删全流程 + 表未就绪时 503（不 500）", async () => {
    const list = await import("@/app/api/admin/platforms/[id]/detail-sections/route");
    const one = await import("@/app/api/admin/platforms/[id]/detail-sections/[sectionId]/route");
    const { getPlatformDetailSections } = await import("@/lib/detail-sections");
    // 表未就绪：先 drop，POST 应返回 503 NOT_READY 而非 500。
    db.exec("DROP TABLE platform_detail_sections");
    const notReady = await call(list.POST(json({ locale: "en", section: "guide", body: "x" }), ctx({ id: BINANCE_ID })));
    expect(notReady.status).toBe(503);
    expect(notReady.body.error?.code).toBe("NOT_READY");
    db.exec(read("database/migration-012-detail-sections.sql"));
    // 非法输入。
    expect((await call(list.POST(json({ locale: "en", section: "terms", body: "x" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    expect((await call(list.POST(json({ locale: "xx", section: "guide", body: "x" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    expect((await call(list.POST(json({ locale: "en", section: "guide", body: "" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    // 建 en/guide（标题留空 → NULL，前台沿用模板标题）。
    const created = await call(list.POST(json({ locale: "en", section: "guide", title: "", body: "Admin guide body.", sort_order: 1 }), ctx({ id: BINANCE_ID })));
    expect(created.status).toBe(201);
    expect(created.body.data?.item?.id).toBe("ds-binance-guide-en");
    expect(created.body.data?.item?.title).toBeNull();
    // 同格 upsert 不产生重复行。
    const again = await call(list.POST(json({ locale: "en", section: "guide", body: "Admin guide body v2.", status: "published" }), ctx({ id: BINANCE_ID })));
    expect(again.status).toBe(200);
    const listed = await call(list.GET(req("http://localhost/api/admin/platforms/seed_binance/detail-sections?locale=en"), ctx({ id: BINANCE_ID })));
    expect((listed.body.data?.items ?? []).filter((r) => r.section === "guide")).toHaveLength(1);
    // 后台写入 ↔ D 组公开读取：已发布行 source=db。
    const pub = await getPlatformDetailSections(
      (await import("./fake-d1")).makeD1((await import("./fake-d1")).db),
      "binance",
      "en",
    );
    expect(pub.find((s) => s.section === "guide")?.source).toBe("db");
    expect(pub.find((s) => s.section === "guide")?.body).toBe("Admin guide body v2.");
    // PATCH 改标题/状态为草稿 → 公开读取不再返回该区。
    const rowId = String(created.body.data?.item?.id);
    const patched = await call(one.PATCH(json({ title: "How to use", status: "draft" }), ctx({ id: BINANCE_ID, sectionId: rowId })));
    expect(patched.status).toBe(200);
    expect(patched.body.data?.item?.title).toBe("How to use");
    const pubDraft = await getPlatformDetailSections(
      (await import("./fake-d1")).makeD1((await import("./fake-d1")).db),
      "binance",
      "en",
    );
    expect(pubDraft.find((s) => s.section === "guide")).toBeUndefined();
    // DELETE 后行消失。
    const removed = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id: BINANCE_ID, sectionId: rowId })));
    expect(removed.status).toBe(200);
    const empty = await call(list.GET(req("http://localhost/x"), ctx({ id: BINANCE_ID })));
    expect(empty.body.data?.items).toHaveLength(0);
    // 审计有记录。
    const auditRow = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'platform.detail_section.%'").get() as { n: number };
    expect(auditRow.n).toBeGreaterThanOrEqual(3);
  });

  it("Logo：校验 + 官方须填来源 + 替换记上一地址 + 回滚互换", async () => {
    const patch = await import("@/app/api/admin/platforms/[id]/route");
    const rollback = await import("@/app/api/admin/platforms/[id]/logo-rollback/route");
    // 非法地址 / 非法 kind / 官方无来源 → 400。
    expect((await call(patch.PATCH(json({ logo_path: "ftp://example.com/x.svg" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    expect((await call(patch.PATCH(json({ logo_path: "not-a-url" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    expect((await call(patch.PATCH(json({ logo_kind: "bogus" }), ctx({ id: BINANCE_ID })))).status).toBe(400);
    // 新建一行 logo_source 为空的平台，官方无来源应 400。
    const create = await import("@/app/api/admin/platforms/route");
    expect((await call(create.POST(json({ slug: "logo-empty", name: "LogoEmpty", category: "cex", official_url: "https://example.com", logo_kind: "official" })))).status).toBe(400);
    const mk = await call(create.POST(json({ slug: "logo-empty", name: "LogoEmpty", category: "cex", official_url: "https://example.com" })));
    expect(mk.status).toBe(201);
    const emptyId = String((mk.body.data as { id: string }).id);
    expect((await call(patch.PATCH(json({ logo_kind: "official" }), ctx({ id: emptyId })))).status).toBe(400);
    // 官方替换：地址 + kind + 来源一次写对，上一地址被记录。
    const replaced = await call(
      patch.PATCH(json({ logo_path: "https://example.com/official-binance.svg", logo_kind: "official", logo_source: "Binance Brand Kit https://www.binance.com/en/brand" }), ctx({ id: BINANCE_ID })),
    );
    expect(replaced.status).toBe(200);
    expect(replaced.body.data?.logo_path).toBe("https://example.com/official-binance.svg");
    expect(replaced.body.data?.logo_kind).toBe("official");
    expect(replaced.body.data?.logo_path_prev).toBe("/platforms/binance.svg");
    // 回滚：互换；再回滚一次切回。
    const back = await call(rollback.POST(req("", { method: "POST" }), ctx({ id: BINANCE_ID })));
    expect(back.status).toBe(200);
    expect(back.body.data?.logo_path).toBe("/platforms/binance.svg");
    expect(back.body.data?.logo_path_prev).toBe("https://example.com/official-binance.svg");
    const forth = await call(rollback.POST(req("", { method: "POST" }), ctx({ id: BINANCE_ID })));
    expect(forth.body.data?.logo_path).toBe("https://example.com/official-binance.svg");
    // 无上一地址时 400（logo-empty 从未换过 Logo）。
    const noPrev = await call(rollback.POST(req("", { method: "POST" }), ctx({ id: emptyId })));
    expect(noPrev.status).toBe(400);
    // 审计有记录。
    const auditRow = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'platform.logo_rollback'").get() as { n: number };
    expect(auditRow.n).toBe(2);
  });

  it("Fun Web 复用 /admin/platforms：建 fun-web 行并编辑介绍/评分/描述/链接/图片", async () => {
    const create = await import("@/app/api/admin/platforms/route");
    const patch = await import("@/app/api/admin/platforms/[id]/route");
    const rating = await import("@/app/api/admin/platforms/[id]/rating/route");
    const mk = await call(
      create.POST(json({ slug: "fun-test", name: "FunTest", category: "fun-web", official_url: "https://example.com/fun", tagline: "Fun intro", description: "Fun description." })),
    );
    expect(mk.status).toBe(201);
    const id = String((mk.body.data as { id: string }).id);
    const edited = await call(
      patch.PATCH(
        json({ tagline: "Fun intro v2", description: "Fun description v2.", affiliate_url: "https://example.com/fun?aff=1", backup_url: "https://example.com/fun2", logo_path: "/platforms/fun-test.svg", logo_kind: "jb8", logo_source: "JB8.ai 二次设计" }),
        ctx({ id }),
      ),
    );
    expect(edited.status).toBe(200);
    expect(edited.body.data?.tagline).toBe("Fun intro v2");
    expect(edited.body.data?.affiliate_url).toBe("https://example.com/fun?aff=1");
    expect(edited.body.data?.logo_path).toBe("/platforms/fun-test.svg");
    // 多语言简介：th 描述可写。
    const tr = await import("@/app/api/admin/platforms/[id]/translations/route");
    const trSaved = await call(
      tr.PUT(json({ locale: "th", name: "FunTest", tagline: "Fun intro", description: "คำอธิบายภาษาไทย", status: "published" }), ctx({ id })),
    );
    expect(trSaved.status).toBe(200);
    // 评分：手动调分。
    const rated = await call(rating.POST(json({ rating: 4.5, reason: "Fun Web test rating" }), ctx({ id })));
    expect(rated.status).toBe(200);
    // 分类筛选能找到它。
    const listed = await call(create.GET(req("http://localhost/api/admin/platforms?category=fun-web")));
    expect((listed.body.data?.items as Array<Record<string, unknown>>).some((p) => p.slug === "fun-test")).toBe(true);
  });

  it("奖励联调：migration-011 来源/核验列 + C 组 API/表单校验全链路（非草稿须三项齐全）", async () => {
    const cols = db.prepare("PRAGMA table_info(platform_rewards)").all() as Array<{ name: string }>;
    for (const c of ["source_url", "verified_at", "verified_by"]) expect(cols.map((x) => x.name)).toContain(c);
    const statusCheck = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'platform_rewards'").get() as { sql: string };
    expect(statusCheck.sql).toContain("pending_verification");
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const base = { slug: "binance", locale: "zh-CN", title: "新手礼包", body: "首存礼包", terms: "流水 10x", cta_label: "领取", badge: "HOT" };
    // 非草稿无来源 → 400；http 来源 → 400；非法日期 → 400。
    expect((await call(rewards.POST(json({ ...base, status: "published" })))).status).toBe(400);
    expect((await call(rewards.POST(json({ ...base, status: "published", source_url: "http://example.com", verified_at: "2026-11-27", verified_by: "tester" })))).status).toBe(400);
    expect((await call(rewards.POST(json({ ...base, status: "published", source_url: "https://example.com/promo", verified_at: "2026-13-40", verified_by: "tester" })))).status).toBe(400);
    // 草稿无来源可存；补齐三项后可发布。
    const draft = await call(rewards.POST(json({ ...base, status: "draft" })));
    expect(draft.status).toBe(201);
    const published = await call(
      rewards.POST(json({ ...base, status: "published", source_url: "https://example.com/promo", verified_at: "2026-11-27", verified_by: "rewards-research-20261127" })),
    );
    expect(published.status).toBe(200); // 同格 upsert
    expect(published.body.data?.source_url).toBe("https://example.com/promo");
    expect(published.body.data?.verified_at).toBe("2026-11-27");
    expect(published.body.data?.verified_by).toBe("rewards-research-20261127");
    const listed = await call(rewards.GET(req("http://localhost/api/admin/platform-rewards?slug=binance&locale=zh-CN")));
    expect(listed.status).toBe(200);
    const row = (listed.body.data?.items as Array<Record<string, unknown>>)[0];
    expect(row?.title).toBe("新手礼包");
    expect(row?.source_url).toBe("https://example.com/promo");
  });
});
