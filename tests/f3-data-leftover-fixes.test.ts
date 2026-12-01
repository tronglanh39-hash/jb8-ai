/**
 * F3 组数据与遗留项修复（2026-11-28）实测：内存 D1（node:sqlite）+
 * d1-schema + migration-006/011/012/016/019 + migration-029-f3-data-fixes。
 * 断言：G1 迁移自检期望集、C5 Gate.io 指引迁入与到期过滤、C7 FortuneJack
 * 期限区分与官方来源、C3 下线站 affiliate 清理与 404 路由组、C9 标签补齐、
 * C6 品牌色未核实标记、N12 搜索权重后台可配、C1 子类目新增九语言名、
 * N14 备份导出（SQL/JSON + 记录）。
 * 注意：FAQ Q2 披露句不在 F3 范围（用户定夺，另组负责），本文件不断言。
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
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
const OLD_FJ_BODY =
  "娱乐场 500% 分 4 项任务免费旋转共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元，14 天）；体育 100% 免费投注最高 200 美元（3 倍流水）。";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const text = await r.text();
  let body: { ok: boolean; data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> }; error?: { code: string; message: string } };
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    body = { ok: false, error: { code: "NON_JSON", message: text.slice(0, 200) } };
  }
  return { status: r.status, body, text };
};

function readMigration(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");
}
function tableInfo(table: string): Array<{ name: string }> {
  return db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
}

beforeAll(async () => {
  // 平台夹具先建：migration-016 按 slug 给平台打基础标签（SELECT id FROM
  // platforms），平台行须在 016 之前存在，否则基础标签打不上。
  db.exec(`INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active)
    VALUES ('cex', 'CEX', '', 1, 1), ('dex', 'DEX', '', 2, 1), ('casino', 'Casino', '', 3, 1), ('fun-web', 'Fun Web', '', 4, 1);
  INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, official_url, affiliate_url, brand_color, sort_order, active, deleted_at, created_by) VALUES
    ('seed_gate-io', 'gate-io', 'Gate.io', 'Gate.io', 'cex', 'https://www.gate.io', '', '#2354E6', 10, 1, NULL, 'f3-test'),
    ('cand_fortunejack', 'fortunejack', 'FortuneJack', 'FortuneJack', 'casino', 'https://fortunejack.com', '', '#D9A441', 20, 1, NULL, 'f3-test'),
    ('cand_jupiter', 'jupiter', 'Jupiter', 'Jupiter', 'dex', 'https://jup.ag', '', '#00D0AA', 30, 1, NULL, 'f3-test'),
    ('cand_phemex', 'phemex', 'Phemex', 'Phemex', 'cex', 'https://phemex.com', '', '#00C1A7', 40, 1, NULL, 'f3-test'),
    ('cand_coinex', 'coinex', 'CoinEx', 'CoinEx', 'cex', 'https://www.coinex.com', '', '#FFC107', 50, 1, NULL, 'f3-test'),
    ('cand_rollbit', 'rollbit', 'Rollbit', 'Rollbit', 'casino', 'https://rollbit.com', '', '#FFD100', 60, 1, NULL, 'f3-test'),
    ('seed_gmgn', 'gmgn', 'GMGN', 'GMGN', 'dex', 'https://gmgn.ai', 'https://gmgn.ai?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmgn', '#000000', 70, 1, '2026-11-27T00:00:00.000Z', 'f3-test'),
    ('seed_brazzers', 'brazzers', 'Brazzers', 'Brazzers', 'fun-web', 'https://www.brazzers.com', '', '#000000', 80, 1, '2026-11-27T00:00:00.000Z', 'f3-test'),
    ('seed_exp', 'exp-test', 'ExpTest', 'ExpTest', 'casino', 'https://example.com/exp', '', '#000000', 90, 1, NULL, 'f3-test'),
    ('seed_fut', 'fut-test', 'FutTest', 'FutTest', 'casino', 'https://example.com/fut', '', '#000000', 91, 1, NULL, 'f3-test'),
    ('seed_rwexp', 'rwexp-test', 'RwExpTest', 'RwExpTest', 'casino', 'https://example.com/rwexp', '', '#000000', 92, 1, NULL, 'f3-test'),
    ('seed_rwfut', 'rwfut-test', 'RwFutTest', 'RwFutTest', 'casino', 'https://example.com/rwfut', '', '#000000', 93, 1, NULL, 'f3-test');`);
  for (const f of [
    "migration-006-platform-rewards.sql",
    "migration-011-rewards-traceability.sql",
    "migration-012-detail-sections.sql",
    "migration-016-tags.sql",
    "migration-019-funweb-subcategories.sql",
  ]) {
    db.exec(readMigration(f));
  }
  // Gate.io 指引：先只建 en/zh-CN 两行（与线上一致），正文取代码覆盖原文；
  // 其余 7 语言由 migration-029 补齐。
  const { PLATFORM_DETAIL_OVERRIDES } = await import("@/lib/detail-sections");
  const gate = PLATFORM_DETAIL_OVERRIDES["gate-io"];
  if (!gate) throw new Error("PLATFORM_DETAIL_OVERRIDES 缺 gate-io（F3 夹具前置失败）");
  for (const loc of ["en", "zh-CN"] as const) {
    const entry = gate[loc];
    if (!entry) throw new Error(`PLATFORM_DETAIL_OVERRIDES 缺 gate-io/${loc}（F3 夹具前置失败）`);
    db.prepare(
      `INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, created_at, updated_at)
       VALUES (?, ?, ?, 'guide', ?, ?, 1, 'published', '2026-11-27T00:00:00.000Z', '2026-11-27T00:00:00.000Z')`,
    ).run(`ds-gate-io-guide-${loc}`, "seed_gate-io", loc, loc === "en" ? "How to use" : "操作指引", entry.guide);
  }
  // Gate.io 奖励 9 语言 + FortuneJack 奖励 9 语言（旧文案 + 联盟站来源）。
  for (const loc of LOCALES) {
    db.prepare(
      `INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, created_by, updated_by, created_at, updated_at)
       VALUES (?, 'seed_gate-io', ?, 'Gate.io 奖励', 'Gate.io 活动奖励', '', '', '', '', 'published', 'https://www.gate.io', '2026-11-27', 'rewards-research-20261127', 'f3-test', 'f3-test', '2026-11-27T00:00:00.000Z', '2026-11-27T00:00:00.000Z')`,
    ).run(`rw-gate-io-${loc}`, loc);
    db.prepare(
      `INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, created_by, updated_by, created_at, updated_at)
       VALUES (?, 'cand_fortunejack', ?, 'FortuneJack 奖励', ?, '旧条款', '', '', '', 'published', 'https://fortunejackpartners.com', '2026-11-27', 'rewards-research-20261127', 'f3-test', 'f3-test', '2026-11-27T00:00:00.000Z', '2026-11-27T00:00:00.000Z')`,
    ).run(`rw-fortunejack-${loc}`, loc, OLD_FJ_BODY);
  }
  // 应用 migration-029（F3）。
  db.exec(readMigration("migration-029-f3-data-fixes.sql"));
  // 到期过滤夹具（029 应用后才有 expires_at 列）：过期行 vs 未到期行。
  db.exec(`INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES
    ('ds-exp-test-guide-en', 'seed_exp', 'en', 'guide', 'Expired guide', 'EXPIRED-GUIDE-BODY', 1, 'published', '2000-01-01', '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z'),
    ('ds-fut-test-guide-en', 'seed_fut', 'en', 'guide', 'Future guide', 'FUTURE-GUIDE-BODY', 1, 'published', '2999-01-01', '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
  INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, expires_at, created_by, updated_by, created_at, updated_at) VALUES
    ('rw-rwexp-en', 'seed_rwexp', 'en', 'Expired reward', 'EXPIRED-REWARD-BODY', '', '', '', '', 'published', 'https://example.com/rwexp', '2026-11-28', 'f3-test', '2000-01-01', 'f3-test', 'f3-test', '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z'),
    ('rw-rwfut-en', 'seed_rwfut', 'en', 'Future reward', 'FUTURE-REWARD-BODY', '', '', '', '', 'published', 'https://example.com/rwfut', '2026-11-28', 'f3-test', '2999-01-01', 'f3-test', 'f3-test', '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');`);
  // 超级管理员（后续 API 测试用）。
  const setup = await import("@/app/api/admin/setup/route");
  const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
  expect(r.status).toBe(201);
  const login = await import("@/app/api/admin/auth/login/route");
  const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  expect(good.status).toBe(200);
  expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
});

describe("F3 migration-029：结构", () => {
  it("新增列与 backup_records 表存在", () => {
    expect(tableInfo("platform_detail_sections").map((c) => c.name)).toContain("expires_at");
    expect(tableInfo("platform_rewards").map((c) => c.name)).toContain("expires_at");
    expect(tableInfo("platforms").map((c) => c.name)).toContain("brand_color_verified");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
    expect(tables.map((t) => t.name)).toContain("backup_records");
  });

  it("迁移文件含关键段（ALTER 仅应用一次，不重跑——D1 上 029 只应用一次）", () => {
    // 029 的 ALTER TABLE … ADD COLUMN 无 IF NOT EXISTS 保护：D1 上只应用一次；
    // 此处只断言文件本身存在且含关键段，不重跑。
    const sql = readMigration("migration-029-f3-data-fixes.sql");
    expect(sql).toContain("backup_records");
    expect(sql).toContain("expires_at");
    expect(sql).toContain("brand_color_verified");
  });
});

describe("F3 C5：Gate.io 指引迁入与到期过滤", () => {
  it("Gate.io 指引九语言齐全，到期日 2026-12-04，正文与代码覆盖逐字一致", async () => {
    const rows = db.prepare(
      "SELECT locale, title, body, expires_at FROM platform_detail_sections WHERE platform_id = 'seed_gate-io' AND section = 'guide' ORDER BY locale",
    ).all() as Array<{ locale: string; title: string | null; body: string; expires_at: string | null }>;
    expect(rows.map((r) => r.locale).sort()).toEqual([...LOCALES].sort());
    for (const r of rows) expect(r.expires_at).toBe("2026-12-04");
    const { PLATFORM_DETAIL_OVERRIDES } = await import("@/lib/detail-sections");
    const gate = PLATFORM_DETAIL_OVERRIDES["gate-io"];
    if (!gate) throw new Error("PLATFORM_DETAIL_OVERRIDES 缺 gate-io（F3 断言前置失败）");
    for (const r of rows) {
      const entry = gate[r.locale as keyof typeof gate];
      if (!entry) throw new Error(`PLATFORM_DETAIL_OVERRIDES 缺 gate-io/${r.locale}（F3 断言前置失败）`);
      expect(r.body).toBe(entry.guide);
    }
    // en/zh-CN 旧行标题保留（UPDATE 只补 expires_at，不动正文/标题）。
    expect(rows.find((r) => r.locale === "en")?.title).toBe("How to use");
    expect(rows.find((r) => r.locale === "zh-CN")?.title).toBe("操作指引");
    // 其余 7 语言为 INSERT 行，标题 NULL（前台沿用模板标题）。
    expect(rows.find((r) => r.locale === "ja")?.title).toBeNull();
  });

  it("Gate.io 奖励九语言到期日同为 2026-12-04", () => {
    const rows = db.prepare(
      "SELECT locale, expires_at FROM platform_rewards WHERE platform_id = 'seed_gate-io'",
    ).all() as Array<{ locale: string; expires_at: string | null }>;
    expect(rows).toHaveLength(9);
    for (const r of rows) expect(r.expires_at).toBe("2026-12-04");
  });

  it("过期指引前台不可见（回退模板），未到期指引以前台 DB 行展示", async () => {
    const { getDetailSectionsForPlatform } = await import("@/lib/detail-sections");
    const expired = await getDetailSectionsForPlatform(d1, "exp-test", "en", "casino");
    const guideExp = expired.find((s) => s.section === "guide");
    expect(guideExp?.source).toBe("template");
    expect(guideExp?.body).not.toContain("EXPIRED-GUIDE-BODY");
    const future = await getDetailSectionsForPlatform(d1, "fut-test", "en", "casino");
    const guideFut = future.find((s) => s.section === "guide");
    expect(guideFut?.source).toBe("db");
    expect(guideFut?.body).toBe("FUTURE-GUIDE-BODY");
  });

  it("过期奖励前台不可见（单条/摘要/精选均过滤），未到期奖励正常返回", async () => {
    const { getPlatformReward, getPublishedRewardSummaries, getFeaturedRewards } = await import("@/lib/rewards");
    expect(await getPlatformReward(d1, "rwexp-test", "en")).toBeNull();
    const fut = await getPlatformReward(d1, "rwfut-test", "en");
    expect(fut?.body).toBe("FUTURE-REWARD-BODY");
    const sums = await getPublishedRewardSummaries(d1, ["rwexp-test", "rwfut-test"], "en");
    expect(sums.has("rwexp-test")).toBe(false);
    expect(sums.get("rwfut-test")?.title).toBe("Future reward");
    const featured = await getFeaturedRewards(d1, "en", 50);
    expect(featured.some((f) => f.slug === "rwexp-test")).toBe(false);
    expect(featured.some((f) => f.slug === "rwfut-test")).toBe(true);
  });

  it("后台仍能读到过期行（getPlatformDetailSections/getPlatformReward 的 admin 侧 SELECT 不过滤）", async () => {
    const rows = db.prepare(
      "SELECT COUNT(*) AS n FROM platform_detail_sections WHERE expires_at = '2000-01-01'",
    ).get() as { n: number };
    expect(rows.n).toBe(1);
    const { listPlatformRewardsAdmin } = await import("@/lib/rewards");
    const adminRows = await listPlatformRewardsAdmin(d1, "seed_rwexp");
    expect(adminRows.some((r) => r.expires_at === "2000-01-01")).toBe(true);
  });
});

describe("F3 C7：FortuneJack 期限与来源", () => {
  it("九语言奖励均用官方来源，区分 14 天 / 3 天 / 7 天", () => {
    const rows = db.prepare(
      "SELECT locale, body, terms, source_url, verified_at FROM platform_rewards WHERE platform_id = 'cand_fortunejack'",
    ).all() as Array<{ locale: string; body: string; terms: string; source_url: string; verified_at: string | null }>;
    expect(rows).toHaveLength(9);
    for (const r of rows) {
      expect(r.source_url).toBe("https://fortunejack.com");
      // 正文区分迎新 14 天 / 到账免费旋转 3 天；条款区分每周 Reload 7 天。
      expect(r.body).toContain("14");
      expect(r.body).toContain("3");
      expect(`${r.body} ${r.terms}`).toContain("7");
      expect(r.verified_at).toBe("2026-11-28");
    }
    const anyAffiliate = db.prepare(
      "SELECT COUNT(*) AS n FROM platform_rewards WHERE source_url LIKE '%fortunejackpartners.com%'",
    ).get() as { n: number };
    expect(anyAffiliate.n).toBe(0);
  });
});

describe("F3 C3：下线站 affiliate 清理与 404 路由组", () => {
  it("软删除行不再残留 UTM 占位 affiliate_url", () => {
    const rows = db.prepare(
      "SELECT slug, affiliate_url FROM platforms WHERE deleted_at IS NOT NULL AND affiliate_url LIKE '%utm_source=jb8%'",
    ).all() as Array<{ slug: string }>;
    expect(rows).toEqual([]);
    const gmgn = db.prepare("SELECT affiliate_url FROM platforms WHERE slug = 'gmgn'").get() as { affiliate_url: string };
    expect(gmgn.affiliate_url).toBe("");
  });

  it("首页已移入路由组、详情路由无顶层 loading 边界、四类缺失 slug 页调 notFound()", () => {
    expect(fs.existsSync(path.join(process.cwd(), "app/[locale]/loading.tsx"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "app/[locale]/(home)/page.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), "app/[locale]/(home)/loading.tsx"))).toBe(true);
    for (const p of [
      "app/[locale]/platform/[slug]/page.tsx",
      "app/[locale]/apps/[category]/page.tsx",
      "app/[locale]/legal/[page]/page.tsx",
      "app/[locale]/community/[id]/page.tsx",
    ]) {
      expect(fs.readFileSync(path.join(process.cwd(), p), "utf8")).toContain("notFound()");
    }
  });
});

describe("F3 C9/C6：标签与品牌色", () => {
  it("标签补齐：Jupiter 4、Phemex 4、CoinEx 5", () => {
    const count = (pid: string) =>
      (db.prepare("SELECT COUNT(*) AS n FROM platform_tags WHERE platform_id = ?").get(pid) as { n: number }).n;
    expect(count("cand_jupiter")).toBe(4);
    expect(count("cand_phemex")).toBe(4);
    expect(count("cand_coinex")).toBe(5);
    const jup = db.prepare(
      "SELECT tag_id FROM platform_tags WHERE platform_id = 'cand_jupiter' ORDER BY tag_id",
    ).all() as Array<{ tag_id: string }>;
    expect(jup.map((r) => r.tag_id).sort()).toEqual(["tag_aggregator", "tag_futures", "tag_staking", "tag_swap"]);
  });

  it("Rollbit/FortuneJack 品牌色未核实（值不变、标记为 0）", () => {
    const rows = db.prepare(
      "SELECT slug, brand_color, brand_color_verified FROM platforms WHERE slug IN ('rollbit', 'fortunejack') ORDER BY slug",
    ).all() as Array<{ slug: string; brand_color: string; brand_color_verified: number }>;
    expect(rows).toEqual([
      { slug: "fortunejack", brand_color: "#D9A441", brand_color_verified: 0 },
      { slug: "rollbit", brand_color: "#FFD100", brand_color_verified: 0 },
    ]);
  });

  it("静态回退标签与品牌文案同步", async () => {
    const { TAG_ASSIGNMENTS } = await import("@/lib/data/tags");
    expect(TAG_ASSIGNMENTS.jupiter).toEqual(["swap", "aggregator", "futures", "staking"]);
    expect(TAG_ASSIGNMENTS.phemex).toEqual(["spot", "futures", "copy-trading", "staking"]);
    expect(TAG_ASSIGNMENTS.coinex).toEqual(["spot", "futures", "staking", "swap", "copy-trading"]);
    const { PLATFORM_BRANDS } = await import("@/lib/data/brands");
    expect(PLATFORM_BRANDS.rollbit.color).toBe("#FFD100");
    expect(PLATFORM_BRANDS.fortunejack.color).toBe("#D9A441");
    expect(PLATFORM_BRANDS.rollbit.verified).toContain("brand_color_verified=0");
    expect(PLATFORM_BRANDS.fortunejack.verified).toContain("brand_color_verified=0");
  });
});

describe("F3 N12：搜索权重后台可配", () => {
  it("默认权重与自定义权重改变排序，非法值回默认", async () => {
    const { searchPlatforms, getSearchWeights, DEFAULT_SEARCH_WEIGHTS, validateSearchWeightSetting } = await import("@/lib/search");
    const platforms = [
      { slug: "stakex", name: "StakeX", category: "casino", tagline: "", description: "" },
      { slug: "zebra", name: "Zebra", category: "casino", tagline: "", description: "stake everything here" },
    ];
    // 默认：名称前缀（85）+ 整串前缀加分（800）> 简介（30），StakeX 在前。
    expect(searchPlatforms(platforms, "stake").map((r) => r.platform.slug)).toEqual(["stakex", "zebra"]);
    // 后台权重：简介 100、名称前缀/子串 10、整串加分清零 → 简介命中反超。
    const custom = {
      ...DEFAULT_SEARCH_WEIGHTS,
      text: 100,
      prefix: 10,
      substring: 10,
      bonusExactQuery: 0,
      bonusPrefixQuery: 0,
      bonusSubstringQuery: 0,
    };
    expect(searchPlatforms(platforms, "stake", { weights: custom }).map((r) => r.platform.slug)).toEqual(["zebra", "stakex"]);
    // 未配时回默认；非法值回默认。
    expect((await getSearchWeights(d1)).text).toBe(30);
    db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES ('search_weight_text', 'abc', '2026-11-28T00:00:00.000Z')").run();
    expect((await getSearchWeights(d1)).text).toBe(30);
    db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES ('search_weight_text', '1001', '2026-11-28T00:00:00.000Z')").run();
    expect((await getSearchWeights(d1)).text).toBe(30);
    db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES ('search_weight_text', '77', '2026-11-28T00:00:00.000Z')").run();
    expect((await getSearchWeights(d1)).text).toBe(77);
    // 服务端校验：超范围拒绝，合法通过。
    expect(validateSearchWeightSetting("search_weight_text", "1001")).toMatch(/1–50|0–1000/);
    expect(validateSearchWeightSetting("search_weight_text", "500")).toBeNull();
    expect(validateSearchWeightSetting("search_bonus_exact_query", "10001")).toMatch(/0–10000/);
  });

  it("设置接口拒绝非法权重（PUT 400），合法权重可保存", async () => {
    const settings = await import("@/app/api/admin/settings/route");
    const bad = await call(settings.PUT(json({ settings: { search_weight_text: "1001" } })));
    expect(bad.status).toBe(400);
    const good = await call(settings.PUT(json({ settings: { search_weight_text: "77" } })));
    expect(good.status).toBe(200);
  });
});

describe("F3 C1：子类目新增九语言名", () => {
  it("POST 带 names 持久化翻译，缺译列表不再含已填语言", async () => {
    const subs = await import("@/app/api/admin/fun-web-subcategories/route");
    const created = await call(subs.POST(json({
      slug: "test-sub", name: "Test Sub", sort_order: 5,
      names: { "zh-CN": "测试子类", en: "Test Sub", ja: "テスト" },
    })));
    expect(created.status).toBe(201);
    const list = await call(subs.GET(req("/api/admin/fun-web-subcategories")));
    expect(list.status).toBe(200);
    const item = (list.body.data as { items: Array<Record<string, unknown>> }).items.find((x) => x.slug === "test-sub");
    expect(item).toBeTruthy();
    expect((item?.names as Record<string, string>)["zh-CN"]).toBe("测试子类");
    expect((item?.names as Record<string, string>).ja).toBe("テスト");
    expect((item?.missing_locales as string[])).not.toContain("zh-CN");
    expect((item?.missing_locales as string[])).not.toContain("ja");
  });
});

describe("F3 N14：备份导出", () => {
  it("超管可导出 JSON 全库并写备份记录；未登录 401", async () => {
    const exp = await import("@/app/api/admin/backup/export/route");
    const res = await exp.GET(req("/api/admin/backup/export?format=json"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition") ?? "").toContain("attachment");
    const body = JSON.parse(await res.text()) as { database: string; tables: Record<string, unknown[]> };
    expect(body.database).toBe("jb8-ai");
    expect(body.tables.platforms.length).toBeGreaterThan(0);
    expect(body.tables.backup_records).toBeDefined();
    const recs = db.prepare("SELECT format, table_count, row_count FROM backup_records").all() as Array<{ format: string; table_count: number; row_count: number }>;
    expect(recs).toHaveLength(1);
    expect(recs[0].format).toBe("json");
    expect(recs[0].table_count).toBeGreaterThan(0);
    expect(recs[0].row_count).toBeGreaterThan(0);
    const listRoute = await import("@/app/api/admin/backup/route");
    const list = await call(listRoute.GET(req("/api/admin/backup")));
    expect(list.status).toBe(200);
    expect((list.body.data as { items: unknown[] }).items).toHaveLength(1);
    cookieJar.clear();
    const noAuth = await exp.GET(req("/api/admin/backup/export?format=sql"));
    expect(noAuth.status).toBe(401);
  });

  it("SQL 导出含建表语句与 INSERT，可回放", async () => {
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    const exp = await import("@/app/api/admin/backup/export/route");
    const res = await exp.GET(req("/api/admin/backup/export?format=sql"));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("CREATE TABLE");
    expect(text).toContain("INSERT INTO");
    expect(text).toContain("platforms");
    expect(text).toContain("BEGIN TRANSACTION;");
  });
});

describe("F3 G1：迁移自检期望集", () => {
  it("check-migrations --list-expectations 含 005/024/029 的关键对象", () => {
    const out = execSync("python3 scripts/check-migrations.py --list-expectations", { encoding: "utf8" });
    const d = JSON.parse(out) as { tables: string[]; columns: string[] };
    expect(d.tables).toContain("display_overrides");
    expect(d.tables).toContain("backup_records");
    expect(d.columns).toContain("communities.note");
    expect(d.columns).toContain("platform_detail_sections.expires_at");
    expect(d.columns).toContain("platform_rewards.expires_at");
    expect(d.columns).toContain("platforms.brand_color_verified");
    expect(d.tables).not.toContain("IF");
    expect(d.tables.filter((t) => t.endsWith("_new"))).toEqual([]);
  });
});
