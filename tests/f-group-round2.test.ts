/**
 * F 组：第二轮调整 A–J 集成实测（2026-11-27 23:28–23:47 用户决定）。
 * 内存 D1（node:sqlite）+ 各迁移文件实测；只用本地库，不动线上 D1。
 *
 * 覆盖：
 *  A 组 020：轮播 41 张（在营；coinex/sportsbet 已下线）且无 Fun Web、行情在奖励区之上、奖励区无 Fun Web。
 *  B 组 Fun Web：5 家成人视频 + ESLive，Brazzers/JavDB/OnlyFans 下线。
 *  C 组 016：标签系统（迁移 + 表 + 打标 + 筛选 + 卡片/详情展示）。
 *  D 组 017：默认 10 人 5★，真实评价接管。
 *  E 组：后台对应（轮播/奖励分类设置校验、默认评分/评价数后台改动持久化）。
 *  G 组 018：两家 VPN（NordVPN、Surfshark）。
 *  H 组 019：Fun Web 四个子类目（成人视频 / 影视 / VPN / 体育直播），影视 Coming Soon。
 *  I 组 021：奖励补齐（6 家待核实重核、交易所奖励去返佣数字、新平台补 7 语言、推广链接不动）。
 *  J 组 022：内容补齐（新 14 家介绍/FAQ 九语言、ESLive 详情三区、Fun Web 打标落库）。
 *
 * 注意：B 组已落盘（migration-015-funweb-adjust.sql）；如后续 B 组文件
 * 变动导致 B1–B4 失败，先核对 B 组交付物再改断言。
 * 线上应用顺序（依赖）：017 → 015 → 016 → 018 → 019 → 020 → 021 → 022
 * （015 重建复制 017 的 default_review_count 列，故 017 必须先于 015）。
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

const { db, cookieJar, makeD1 } = await import("./fake-d1");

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
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const exists = (p: string) => fs.existsSync(path.join(process.cwd(), p));

/** 从 SQL 文本中提取 INSERT ... INTO platform_rewards 的完整语句（按引号切分，防正文内分号误切；与 I 组自测同款做法）。 */
function extractRewardInserts(sql: string): string[] {
  const out: string[] = [];
  const re = /INSERT\s+(?:OR\s+REPLACE\s+)?INTO\s+platform_rewards\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    const start = m.index;
    let j = re.lastIndex;
    let inStr = false;
    while (j < sql.length) {
      const c = sql[j];
      if (inStr) {
        if (c === "'") {
          if (sql[j + 1] === "'") {
            j += 2;
            continue;
          }
          inStr = false;
        }
      } else if (c === "'") {
        inStr = true;
      } else if (c === ";") {
        j += 1;
        break;
      }
      j += 1;
    }
    out.push(sql.slice(start, j));
    re.lastIndex = j;
  }
  return out;
}

const rewardCount = (slug: string) =>
  (
    db
      .prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?)")
      .get(slug) as { n: number }
  ).n;

const rewardStatus = (slug: string, locale: string) =>
  (
    db
      .prepare(
        "SELECT status FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
      )
      .get(slug, locale) as { status: string } | undefined
  )?.status;

let affiliateBefore: Array<{ slug: string; affiliate_url: string | null }> = [];

const activeFunWebSlugs = (): string[] =>
  (
    db
      .prepare(
        "SELECT slug FROM platforms WHERE category = 'fun-web' AND active = 1 AND deleted_at IS NULL ORDER BY slug",
      )
      .all() as Array<{ slug: string }>
  ).map((r) => r.slug);

describe("F 组：第二轮调整 A–J 集成（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-006-platform-rewards.sql"));
    db.exec(read("database/migration-008-default-rating.sql"));
    db.exec(read("database/migration-011-rewards-traceability.sql")); // 018 前置（奖励来源列）
    db.exec(read("database/migration-012-detail-sections.sql")); // B-015 前置（platform_detail_sections 表）
    db.exec(read("database/migration-014-home-modules.sql"));
    db.exec(read("database/migration-017-default-ratings.sql"));
    // 种子：43 家交易所/Casino（BK8 已下线）。
    const { seedIfEmpty } = await import("@/lib/d1");
    await seedIfEmpty(makeD1(db));
    // 模拟线上旧库：Brazzers / JavDB / OnlyFans 三行 + 各 1 条 FAQ/奖励
    // （B-015 须软删除平台行、硬删除 FAQ/奖励关联行）。
    // 先补 fun-web 分类行（种子与 B-015 尚未跑，platforms.category 外键需要它）。
    db.prepare(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('fun-web', 'Fun Web', '', 4, 1)",
    ).run();
    // sort_order 各不相同：platforms 有 UNIQUE(category, sort_order)，
    // 三行同用 0 会触发 INSERT OR REPLACE 删旧行，而旧行已有 FAQ/奖励子行，
    // 外键会拦住删除（这正是 REPLACE 语义的坑，测试夹具须避开）。
    const legacySort: Record<string, number> = { brazzers: 210, javdb: 220, onlyfans: 230 };
    for (const slug of ["brazzers", "javdb", "onlyfans"]) {
      db.prepare(
        "INSERT OR REPLACE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, brand_color, logo_path, logo_kind, featured, sort_order, active, default_rating, created_by) VALUES (?, ?, ?, ?, 'fun-web', '', '', 'https://example.com', '', '', '', 'official', 0, ?, 1, 5.0, 'legacy-test')",
      ).run(`seed_${slug}`, slug, slug, slug, legacySort[slug]);
      db.prepare(
        "INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES (?, ?, 'zh-CN', 'Q?', 'A.', 1, 'published', 'legacy-test')",
      ).run(`faq-${slug}-legacy`, `seed_${slug}`);
      db.prepare(
        "INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, status, created_by) VALUES (?, ?, 'zh-CN', 'Legacy', '', 'published', 'legacy-test')",
      ).run(`rw-${slug}-legacy`, `seed_${slug}`);
    }
    // B-015 前置：migration-013（logo_path_prev 列，重建复制该列）。
    db.exec(read("database/migration-013-platform-i18n-seed.sql"));
    // B-015（须在 017 之后：重建复制 default_review_count 列）。
    db.exec(read("database/migration-015-funweb-adjust.sql"));
    // Fun Web 种子：6 家（5 成人视频 + ESLive；须在 B-015 之后：is_adult 列）。
    db.exec(read("database/seed-fun-web.sql"));
    // 数据迁移须在种子行落定后应用：016/018/019 的 INSERT 均用 SELECT 守卫
    // （平台行不存在时自动跳过）；先应用再种子会导致打标/归属 0 行。
    // G 组 VPN 行 + H 组子类目归属（019 的 VPN 归属已由 F 组集成填入实际 slug）。
    db.exec(read("database/migration-016-tags.sql"));
    db.exec(read("database/migration-018-funweb-vpn.sql"));
    db.exec(read("database/migration-019-funweb-subcategories.sql"));
    // A 组首页顺序（原编号 015，F 组集成重编号为 020 以避让 B 组 015；应用顺序最末）。
    db.exec(read("database/migration-020-home-order-carousel-rewards.sql"));
    // Fun Web 打标（C 组提议种子，F 组集成时填入 VPN slug 后落定）。
    db.exec(read("database/seed-tags-fun-web-proposed.sql"));
    // I/J 前置：恢复旧态奖励行（252 旧 28 家 + 9 BC.GAME + 28 新 14 家 zh-CN/en
    // + 9 ESLive + 18 VPN = 316 行；ESLive/VPN 行与 015/018 已落库的行同 id，
    // INSERT OR REPLACE 去重，行数不变）。奖励种子文件含平台行等其他语句，
    // 只提取 platform_rewards 的 INSERT（与 I 组自测同款做法）。
    let restored = 0;
    for (const name of [
      "seed-platform-rewards-20261127.sql",
      "seed-platform-rewards-bcgame.sql",
      "seed-expansion-candidates-20261127.sql",
      "migration-015-funweb-adjust.sql",
      "migration-018-funweb-vpn.sql",
    ]) {
      for (const stmt of extractRewardInserts(read(`database/${name}`))) {
        db.exec(stmt);
        restored += 1;
      }
    }
    expect(restored).toBe(316);
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number }).n).toBe(316);
    // I 组 021 应用前快照推广链接（021 只改奖励展示，affiliate_url 必须一字不动）。
    affiliateBefore = db.prepare("SELECT slug, affiliate_url FROM platforms ORDER BY slug").all() as typeof affiliateBefore;
    // I 组奖励补齐 + J 组内容补齐（各应用两遍，验证幂等）。
    db.exec(read("database/migration-021-rewards-completion.sql"));
    db.exec(read("database/migration-021-rewards-completion.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
    // 后台会话（E 组用）。
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "F Test", password: "Test1234" })));
    expect(r.body.ok).toBe(true);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("A1 轮播：默认只含 CEX/DEX/Casino 三类，过滤后 41 家且无 Fun Web", async () => {
    const { getHomeCarouselCategories } = await import("@/lib/site-config");
    const { getHomeData } = await import("@/lib/content");
    const cats = await getHomeCarouselCategories(makeD1(db));
    expect(cats).toEqual(["cex", "dex", "casino"]);
    const { platforms } = await getHomeData("zh-CN");
    const shown = platforms.filter((p) => (cats as string[]).includes(p.category));
    // 下线口径（2026-12-06 lane platform-active-fallback-fix）：种子不再把
    // coinex/sportsbet 写成 active=1，在营 41 家（43 注册 − 2 下线）；总数 49 = 41 + 8 Fun Web。
    expect(shown.length).toBe(41);
    expect(shown.some((p) => p.category === "fun-web")).toBe(false);
    expect(platforms.length).toBe(49); // 41 + 8 Fun Web（6 种子 + 2 VPN）
  });

  it("A2 首页顺序：实时价格（prices）在奖励精选（rewards）之上", async () => {
    const { getHomeLayout, DEFAULT_HOME_LAYOUT } = await import("@/lib/site-config");
    expect(DEFAULT_HOME_LAYOUT.indexOf("prices")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("rewards"));
    const layout = await getHomeLayout(makeD1(db));
    expect(layout.indexOf("prices")).toBeLessThan(layout.indexOf("rewards"));
    // 趣社区下架阶段 2（2026-12-05）：014 种子排布末位 community 在读出时被丢弃
    //（未知模块）；本用例只断言 prices 在 rewards 之前。
    expect(layout).toEqual(["search", "partners", "prices", "rewards", "official"]);
  });

  it("A3 奖励精选：默认分类下不含 Fun Web 奖励", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    // 先保存将被覆盖的原行：platform_rewards 在 (platform_id, locale) 上有
    // 唯一约束（migration-006），INSERT OR REPLACE 会删掉同平台同语言的原行；
    // 测完须删测试行并原样恢复，否则下游 I1 行数断言会多 1 行。
    const origBinance = db.prepare("SELECT * FROM platform_rewards WHERE platform_id = 'seed_binance' AND locale = 'zh-CN'").get() as
      | Record<string, unknown>
      | undefined;
    // updated_at 写死远未来值：getFeaturedRewards 按 updated_at DESC 取前 10，
    // 测试行若用默认 now() 会与 021 行同秒并列、顺序不定导致抖动。
    db.prepare(
      "INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, status, updated_at) VALUES ('rw-t-binance', 'seed_binance', 'zh-CN', 'Binance 测试奖励', '', 'published', '2999-01-01 00:00:00')",
    ).run();
    db.prepare(
      "INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, status, updated_at) VALUES ('rw-t-missav', 'seed_missav', 'zh-CN', 'MissAV 测试奖励', '', 'published', '2999-01-01 00:00:00')",
    ).run();
    const featured = await getFeaturedRewards(makeD1(db), "zh-CN", 10);
    expect(featured.some((r) => r.slug === "missav")).toBe(false);
    expect(featured.some((r) => r.slug === "binance")).toBe(true);
    // Fun Web 自身详情页口径不受影响：显式取 fun-web 分类时能取到。
    const funOnly = await getFeaturedRewards(makeD1(db), "zh-CN", 10, { categories: ["fun-web"] });
    expect(funOnly.some((r) => r.slug === "missav")).toBe(true);
    // 清理：删测试行，恢复原行。
    db.prepare("DELETE FROM platform_rewards WHERE id IN ('rw-t-binance', 'rw-t-missav')").run();
    if (origBinance) {
      const cols = Object.keys(origBinance);
      db.prepare(`INSERT OR REPLACE INTO platform_rewards (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...cols.map((c) => origBinance[c]));
    }
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number }).n).toBe(414);
  });

  it("D1 默认评分：无真实评价时前台评价不足（rating null / 0 条 / 全零分布）", async () => {
    const { getEffectiveRating, getRatingDistribution } = await import("@/lib/ratings");
    const d1 = makeD1(db);
    const eff = await getEffectiveRating(d1, "binance");
    expect(eff.rating).toBeNull();
    expect(eff.reviewCount).toBe(0);
    const dist = await getRatingDistribution(d1, "binance");
    expect(dist).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("D2 真实评价接管：<5 条 approved 时平均分仍为 null；满 5 条后用真实平均分与真实条数/分布", async () => {
    const { getEffectiveRating, getRatingDistribution } = await import("@/lib/ratings");
    const d1 = makeD1(db);
    for (const [id, rating] of [
      ["rv-t-1", 5],
      ["rv-t-2", 5],
      ["rv-t-3", 4],
    ] as const) {
      db.prepare(
        "INSERT INTO platform_reviews (id, platform_slug, rating, body, status) VALUES (?, 'binance', ?, '', 'approved')",
      ).run(id, rating);
    }
    const eff = await getEffectiveRating(d1, "binance");
    expect(eff.rating).toBeNull();
    expect(eff.reviewCount).toBe(3);
    const dist = await getRatingDistribution(d1, "binance");
    expect(dist).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 });
    // 再补 2 条（5、4）满 5 条：真实平均分 (5+5+4+5+4)/5 = 4.6。
    for (const [id, rating] of [
      ["rv-t-4", 5],
      ["rv-t-5", 4],
    ] as const) {
      db.prepare(
        "INSERT INTO platform_reviews (id, platform_slug, rating, body, status) VALUES (?, 'binance', ?, '', 'approved')",
      ).run(id, rating);
    }
    const eff5 = await getEffectiveRating(d1, "binance");
    expect(eff5.rating).toBe(4.6);
    expect(eff5.reviewCount).toBe(5);
    expect(await getRatingDistribution(d1, "binance")).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 3 });
    db.prepare("DELETE FROM platform_reviews WHERE id LIKE 'rv-t-%'").run();
  });

  it("D3 迁移 017 已应用：platforms.default_review_count 列存在且默认 10", () => {
    const cols = db.prepare("PRAGMA table_info(platforms)").all() as Array<{ name: string; dflt_value: unknown }>;
    const col = cols.find((c) => c.name === "default_review_count");
    expect(col).toBeTruthy();
    expect(String(col?.dflt_value)).toBe("10");
    const row = db.prepare("SELECT default_review_count FROM platforms WHERE slug = 'binance'").get() as {
      default_review_count: number;
    };
    expect(row.default_review_count).toBe(10);
  });

  it("B1 Fun Web：只保留 5 家成人视频 + ESLive + 2 家 VPN（共 8 家）", () => {
    expect(activeFunWebSlugs()).toEqual([
      "eslive",
      "missav",
      "nordvpn",
      "pornhub",
      "surfshark",
      "xhamster",
      "xnxx",
      "xvideos",
    ]);
  });

  it("B2 ESLive：种子含 eslive 行，且站内 Logo 已落盘", () => {
    expect(read("database/seed-fun-web.sql")).toContain("eslive");
    expect(exists("public/platforms/eslive.png")).toBe(true);
  });

  it("B3 下线三站：Brazzers / JavDB / OnlyFans 平台行软删除、FAQ/奖励关联行清除、不在前台列表", async () => {
    for (const slug of ["brazzers", "javdb", "onlyfans"]) {
      const row = db.prepare("SELECT active, deleted_at FROM platforms WHERE slug = ?").get(slug) as {
        active: number;
        deleted_at: string | null;
      };
      expect(row.active).toBe(0);
      expect(row.deleted_at).toBeTruthy();
      const faq = (db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = ?").get(`seed_${slug}`) as {
        n: number;
      }).n;
      expect(faq).toBe(0);
      const rw = (db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = ?").get(`seed_${slug}`) as {
        n: number;
      }).n;
      expect(rw).toBe(0);
    }
    const { getContent } = await import("@/lib/content");
    const res = (await getContent("platforms", { locale: "zh-CN", category: "fun-web" })) as {
      ok: boolean;
      data: { items: Array<{ slug: string }> };
    };
    const slugs = res.data.items.map((i) => i.slug);
    expect(slugs).not.toContain("brazzers");
    expect(slugs).not.toContain("javdb");
    expect(slugs).not.toContain("onlyfans");
  });

  it("B4 ESLive 非成人：is_adult=0、无 18+ 徽章，5 家成人站 is_adult=1", async () => {
    const { getPlatform } = await import("@/lib/content");
    const eslive = await getPlatform("zh-CN", "eslive");
    expect(eslive).toBeTruthy();
    expect(eslive?.isAdult).toBe(false);
    expect(eslive?.logoKind).toBe("user");
    expect(eslive?.officialUrl).toBe("");
    const missav = await getPlatform("zh-CN", "missav");
    expect(missav?.isAdult).toBe(true);
    const adult = (
      db.prepare("SELECT COUNT(*) AS n FROM platforms WHERE category = 'fun-web' AND is_adult = 1 AND deleted_at IS NULL").get() as {
        n: number;
      }
    ).n;
    expect(adult).toBe(5);
  });

  it("C1 标签系统：016 迁移已落盘，16 标签 × 9 语言，Web3 打标 128 条 + Fun Web 打标 8 条", () => {
    expect(exists("database/migration-016-tags.sql")).toBe(true);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'platform_tags'").all();
    expect(tables.length).toBe(1);
    const tags = (db.prepare("SELECT COUNT(*) AS n FROM tags").get() as { n: number }).n;
    expect(tags).toBe(16);
    const names = (db.prepare("SELECT COUNT(*) AS n FROM tag_translations").get() as { n: number }).n;
    expect(names).toBe(144);
    const links = (db.prepare("SELECT COUNT(*) AS n FROM platform_tags").get() as { n: number }).n;
    expect(links).toBe(138); // 128（Web3，BK8 3 条已随下架移除）+ 10（Fun Web 提议种子：5 成人视频 6 条 + 2 VPN + ESLive 2 条）
  });

  it("C2 标签筛选：平台行挂标签，?tag= 口径可按标签过滤", async () => {
    const { getTagsForPlatform, getAllTags, filterPlatformsByTag } = await import("@/lib/tags");
    const d1 = makeD1(db);
    const binanceTags = await getTagsForPlatform(d1, "binance", "zh-CN");
    expect(binanceTags.map((t) => t.slug)).toContain("spot");
    const all = await getAllTags(d1, "zh-CN");
    expect(all.length).toBe(16);
    expect(all.find((t) => t.slug === "vpn")?.name).toBeTruthy();
    const { getHomeData } = await import("@/lib/content");
    const { platforms } = await getHomeData("zh-CN");
    const vpnOnly = filterPlatformsByTag(platforms, "vpn");
    expect(vpnOnly.map((p) => p.slug).sort()).toEqual(["nordvpn", "surfshark"]);
    const adultOnly = filterPlatformsByTag(platforms, "adult-video");
    expect(adultOnly.map((p) => p.slug).sort()).toEqual(["missav", "pornhub", "xhamster", "xnxx", "xvideos"]);
  });

  it("C3 标签展示：标签在平台卡片与详情页渲染", () => {
    const card = read("app/[locale]/apps/PlatformCard.tsx");
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(card).toContain("tags");
    expect(detail).toContain("tags");
  });

  it("G1 两家 VPN：018 迁移已落盘，NordVPN + Surfshark 为 Fun Web 在营平台（官方 Logo）", () => {
    expect(exists("database/migration-018-funweb-vpn.sql")).toBe(true);
    const rows = db
      .prepare(
        "SELECT slug, logo_kind, active FROM platforms WHERE slug IN ('nordvpn', 'surfshark') ORDER BY slug",
      )
      .all() as Array<{ slug: string; logo_kind: string; active: number }>;
    expect(rows.map((r) => r.slug)).toEqual(["nordvpn", "surfshark"]);
    expect(rows.every((r) => r.logo_kind === "official" && r.active === 1)).toBe(true);
    expect(exists("public/platforms/nordvpn.svg")).toBe(true);
    expect(exists("public/platforms/surfshark.svg")).toBe(true);
  });

  it("G2 两家 VPN：翻译 18 行 + FAQ 54 行 + 奖励 18 行（带来源与核验）", () => {
    const tr = (
      db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id IN ('seed_nordvpn', 'seed_surfshark')").get() as {
        n: number;
      }
    ).n;
    expect(tr).toBe(18);
    const faq = (
      db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id IN ('seed_nordvpn', 'seed_surfshark')").get() as {
        n: number;
      }
    ).n;
    expect(faq).toBe(54);
    const rw = (
      db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id IN ('seed_nordvpn', 'seed_surfshark') AND status = 'published'").get() as {
        n: number;
      }
    ).n;
    expect(rw).toBe(18);
    const src = (
      db.prepare(
        "SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id IN ('seed_nordvpn', 'seed_surfshark') AND source_url LIKE 'https://%' AND verified_at = '2026-11-27'",
      ).get() as { n: number }
    ).n;
    expect(src).toBe(18);
  });

  it("H1 Fun Web 子类目：019 迁移已落盘，四类齐全，归属正确", () => {
    expect(exists("database/migration-019-funweb-subcategories.sql")).toBe(true);
    const cats = db.prepare("SELECT slug FROM fun_web_subcategories WHERE active = 1 ORDER BY sort_order").all() as Array<{
      slug: string;
    }>;
    expect(cats.map((c) => c.slug)).toEqual(["adult-video", "movies-tv", "vpn", "sports-live"]);
    const names = (db.prepare("SELECT COUNT(*) AS n FROM fun_web_subcategory_translations").get() as { n: number }).n;
    expect(names).toBe(36); // 4 × 9
    const count = (slug: string) =>
      (
        db.prepare(
          "SELECT COUNT(*) AS n FROM platform_subcategory ps JOIN fun_web_subcategories s ON s.id = ps.subcategory_id JOIN platforms p ON p.id = ps.platform_id WHERE s.slug = ? AND p.active = 1 AND p.deleted_at IS NULL",
        ).get(slug) as { n: number }
      ).n;
    expect(count("adult-video")).toBe(5);
    expect(count("vpn")).toBe(2);
    expect(count("sports-live")).toBe(1); // ESLive（B-015 在 019 之前应用，首次即关联）
    expect(count("movies-tv")).toBe(0); // 影视刻意为空，前台 Coming Soon
  });

  it("H2 Fun Web 子类目：前台读取层返回四类与平台数，影视 0 家", async () => {
    const { getFunWebSubcategories } = await import("@/lib/fun-web-subcategories");
    const subs = await getFunWebSubcategories(makeD1(db), "zh-CN");
    expect(subs.map((s) => s.slug)).toEqual(["adult-video", "movies-tv", "vpn", "sports-live"]);
    const bySlug = new Map(subs.map((s) => [s.slug, s]));
    expect(bySlug.get("adult-video")?.platformCount).toBe(5);
    expect(bySlug.get("adult-video")?.name).toBe("成人视频");
    expect(bySlug.get("vpn")?.platformCount).toBe(2);
    expect(bySlug.get("movies-tv")?.platformCount).toBe(0);
    expect(bySlug.get("sports-live")?.platformCount).toBe(1);
    expect(bySlug.get("sports-live")?.name).toBe("体育直播");
  });

  it("E1 后台对应：轮播/奖励分类设置校验（合法通过、非法拒绝）", async () => {
    const settings = await import("@/app/api/admin/settings/route");
    const bad = await call(
      settings.PUT(
        req("", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings: { home_carousel_categories: '["cex","nope"]' } }),
        }),
      ),
    );
    expect(bad.status).toBe(400);
    const good = await call(
      settings.PUT(
        req("", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings: { home_carousel_categories: '["cex","dex","casino"]' } }),
        }),
      ),
    );
    expect(good.status).toBe(200);
    const row = db
      .prepare("SELECT value FROM system_settings WHERE key = 'home_carousel_categories'")
      .get() as { value: string };
    expect(JSON.parse(row.value)).toEqual(["cex", "dex", "casino"]);
  });

  it("E2 后台对应：默认评分/评价数后台改动持久化（action default）", async () => {
    const rating = await import("@/app/api/admin/platforms/[id]/rating/route");
    const r = await call(
      rating.POST(
        json({ action: "default", rating: 4.5, reviewCount: 20, reason: "F 组 round2 集成实测" }),
        { params: Promise.resolve({ id: "seed_binance" }) },
      ),
    );
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    const row = db.prepare("SELECT default_rating, default_review_count FROM platforms WHERE id = 'seed_binance'").get() as {
      default_rating: number;
      default_review_count: number;
    };
    expect(row.default_rating).toBe(4.5);
    expect(row.default_review_count).toBe(20);
  });

  it("I1 奖励补齐：021 应用后 316 旧行 + 98 新增行 = 414 行；5 家待核实 3 家转 published、2 家仍 pending", () => {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number }).n;
    expect(n).toBe(414);
    for (const slug of ["binance", "okx", "bitget"]) expect(rewardStatus(slug, "zh-CN")).toBe("published");
    expect(rewardStatus("kucoin", "zh-CN")).toBe("pending_verification");
    expect(rewardStatus("tokenpocket", "zh-CN")).toBe("pending_verification");
  });

  it("I2 交易所奖励展示无返佣/分成数字：全部 CEX/DEX 奖励行标题+正文+徽章+条款不含返佣类表述", () => {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, r.title AS title, r.body AS body, r.badge AS badge, r.terms AS terms FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id WHERE p.category IN ('cex', 'dex')",
      )
      .all() as Array<{ slug: string; title: string; body: string; badge: string; terms: string }>;
    expect(rows.length).toBeGreaterThan(200);
    const bad = rows.filter((r) => /返佣|佣金|分润|分成|联盟计划/.test([r.title, r.body, r.badge, r.terms].join(" ")));
    expect(bad.map((r) => r.slug)).toEqual([]);
  });

  it("I3 推广链接未受影响：021 应用前后全部平台 affiliate_url 一字不动", () => {
    const after = db.prepare("SELECT slug, affiliate_url FROM platforms ORDER BY slug").all() as typeof affiliateBefore;
    expect(after).toEqual(affiliateBefore);
  });

  it("I4 新平台奖励九语言：14 家每家 9 行；FortuneJack 有效期保持 14 天（未裁决项）", () => {
    for (const slug of ["mexc", "htx", "bingx", "coinex", "phemex", "dydx", "jupiter", "lighter", "paradex", "duelbits", "rollbit", "gamdom", "sportsbet", "fortunejack"]) {
      expect(rewardCount(slug)).toBe(9);
    }
    const fj = db
      .prepare("SELECT body FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'fortunejack') AND locale = 'zh-CN'")
      .get() as { body: string };
    expect(fj.body).toContain("14 天");
  });

  it("I5 ESLive 缺口定夺：9 行待核实、来源为空，但校验通过（pending 只须核验人）", async () => {
    const { validateRewardTraceability } = await import("@/lib/rewards");
    const rows = db
      .prepare("SELECT status, source_url, verified_at, verified_by FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'eslive')")
      .all() as Array<{ status: string; source_url: string; verified_at: string; verified_by: string }>;
    expect(rows).toHaveLength(9);
    expect(rows.every((r) => r.status === "pending_verification")).toBe(true);
    expect(rows.every((r) => r.source_url === "" || r.source_url === null)).toBe(true);
    expect(rows.every((r) => r.verified_by === "用户提供")).toBe(true);
    for (const r of rows) {
      expect(validateRewardTraceability({ status: r.status, source_url: r.source_url ?? "", verified_at: r.verified_at ?? "", verified_by: r.verified_by ?? "" })).toBeNull();
    }
    // 放宽后：published 行来源为空也通过（2026-12-01 放宽：非草稿只要求核验日期 + 核验人，来源不再必填）。
    expect(validateRewardTraceability({ status: "published", source_url: "", verified_at: "2026-11-27", verified_by: "test" })).toBeNull();
    // 已填来源仍须为 HTTPS。
    expect(validateRewardTraceability({ status: "published", source_url: "http://example.com/x", verified_at: "2026-11-27", verified_by: "test" })).toContain("HTTPS");
  });

  it("I6 种子重跑回退防护：重跑旧种子奖励行会回退到旧返佣口径，重放 021 后恢复", () => {
    // 重跑两份旧种子文件的奖励行（INSERT OR REPLACE，全量覆盖）。
    for (const name of ["seed-platform-rewards-20261127.sql", "seed-expansion-candidates-20261127.sql"]) {
      for (const stmt of extractRewardInserts(read(`database/${name}`))) db.exec(stmt);
    }
    const mexcOld = db
      .prepare("SELECT body FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'zh-CN'")
      .get() as { body: string };
    expect(mexcOld.body).toContain("返佣");
    expect(rewardStatus("binance", "zh-CN")).toBe("pending_verification");
    // 按种子文件头警告：重放 021 恢复。
    db.exec(read("database/migration-021-rewards-completion.sql"));
    const mexcNew = db
      .prepare("SELECT body FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'zh-CN'")
      .get() as { body: string };
    expect(mexcNew.body).not.toContain("返佣");
    expect(rewardStatus("binance", "zh-CN")).toBe("published");
    expect((db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number }).n).toBe(414);
  });

  it("J1 内容补齐：新 14 家介绍 9 语言、FAQ 378 行、ESLive 详情三区 27 行", () => {
    const mexcLocales = db
      .prepare("SELECT locale FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc')")
      .all() as Array<{ locale: string }>;
    expect(mexcLocales.map((r) => r.locale).sort()).toEqual(["ar", "en", "es", "fr", "ja", "ko", "th", "zh-CN", "zh-TW"]);
    const faqNew14 = (
      db.prepare(
        "SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('mexc','htx','bingx','coinex','phemex','dydx','jupiter','lighter','paradex','duelbits','rollbit','gamdom','sportsbet','fortunejack'))",
      ).get() as { n: number }
    ).n;
    expect(faqNew14).toBe(378);
    expect(rewardCount("mexc")).toBe(9);
    const esliveSections = (
      db.prepare("SELECT COUNT(*) AS n FROM platform_detail_sections WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'eslive')").get() as { n: number }
    ).n;
    expect(esliveSections).toBe(27);
  });

  it("J2 Fun Web 打标落库：022 §4 与提议种子一致，总打标仍为 138 条（去重，BK8 下线减其 3 条），8 家 Fun Web 均已打标", () => {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_tags").get() as { n: number }).n;
    expect(n).toBe(138);
    const funTagged = db
      .prepare("SELECT DISTINCT platform_id FROM platform_tags WHERE platform_id IN (SELECT id FROM platforms WHERE category = 'fun-web')")
      .all() as Array<{ platform_id: string }>;
    expect(funTagged).toHaveLength(8);
  });

  it("J3 详情模板层：Fun Web 三类模板 + 6 家逐家覆盖齐全", async () => {
    const { resolveTemplateCategory, getTemplateSection, getOverrideSection } = await import("@/lib/detail-sections");
    expect(resolveTemplateCategory("fun-web", "eslive")).toBe("sports-live");
    expect(resolveTemplateCategory("fun-web", "missav")).toBe("adult-video");
    expect(resolveTemplateCategory("fun-web", "nordvpn")).toBe("vpn");
    expect(getTemplateSection("sports-live", "zh-CN", "guide")).not.toBeNull();
    expect(getTemplateSection("vpn", "en", "risk")).not.toBeNull();
    expect(getTemplateSection("adult-video", "zh-CN", "eligibility")).not.toBeNull();
    for (const slug of ["dydx", "jupiter", "lighter", "paradex", "rollbit", "phemex"]) {
      const hit = (["eligibility", "guide", "risk"] as const).some((s) => getOverrideSection(slug, "zh-CN", s) !== null || getOverrideSection(slug, "en", s) !== null);
      expect(hit).toBe(true);
    }
  });

  it("J4 ESLive 详情页：DB 行优先，三区齐全，指引含试用时长（邮箱 1 小时 / Telegram 12 小时）", async () => {
    const { getDetailSectionsForPlatform } = await import("@/lib/detail-sections");
    const sections = await getDetailSectionsForPlatform(makeD1(db), "eslive", "zh-CN", "fun-web");
    expect(sections.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    const guide = sections.find((s) => s.section === "guide");
    expect(guide?.body).toContain("1 小时");
    expect(guide?.body).toContain("12 小时");
  });
});
