/**
 * P1 A 组 — 平台详情页整页渲染实测（A-4 / A-6 / A-7 已作废 2026-11-30 / P0 遗留 3）。
 * 用 vitest + node:sqlite 内存 D1 替身 + react-dom/server 静态渲染详情页
 *（Server Component 直接调用，getDb 走 fake-d1；seedIfEmpty 种静态平台数据）。
 * 奖励行取自 database/seed-platform-rewards-20261127.sql 的真实行
 *（标题与 source_url 原样引用，不编造）。
 */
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
    headers: async () => ({ get: () => null }),
  };
});

// next/font/google：lib/fonts.ts 在模块顶层调 Geist()/Geist_Mono()，vitest
// 环境无 Next 字体编译期转换，真实导出为 undefined。字体集中重构
//（2026-12-02 lang lane，lib/fonts.ts，四根布局共用）已稳定落地，
// 本文件只在测试环境 mock 字体，不动业务代码。
// 链路：page.tsx:63 import asLocale ← app/[locale]/layout ← lib/fonts.ts。
vi.mock("next/font/google", () => ({
  Geist: (opts: { variable?: string }) => ({
    variable: opts?.variable ?? "--font-geist-sans",
    className: "mock-geist-sans",
  }),
  Geist_Mono: (opts: { variable?: string }) => ({
    variable: opts?.variable ?? "--font-geist-mono",
    className: "mock-geist-mono",
  }),
}));

const { db } = await import("./fake-d1");

/** 详情页渲染：先调一次 getPlatform 触发 seedIfEmpty，再渲染整页。
 * 详情页是 async Server Component，须用 renderToReadableStream 流式渲染
 *（renderToStaticMarkup 不支持 Suspense/异步组件，会抛 "suspended"）。 */
async function renderPlatform(locale: string, slug: string): Promise<string> {
  const { getPlatform } = await import("@/lib/content");
  await getPlatform(locale as "en", slug);
  const { renderToReadableStream } = await import("react-dom/server");
  const { createElement } = await import("react");
  const page = await import("@/app/[locale]/platform/[slug]/page");
  const el = createElement(page.default, {
    params: Promise.resolve({ locale, slug }),
  });
  const stream = await renderToReadableStream(el);
  return new Response(stream as unknown as BodyInit).text();
}

beforeAll(() => {
  // 评分调整表（lib/ratings 的 getEffectiveRating 必查；真实库由 migration-003 建表）。
  db.exec(`CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
    id TEXT PRIMARY KEY, platform_slug TEXT NOT NULL,
    manual_rating REAL NOT NULL CHECK (manual_rating >= 0 AND manual_rating <= 5),
    reason TEXT NOT NULL, admin_id TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    reverted_at TEXT, reverted_by TEXT NOT NULL DEFAULT ''
  )`);
  // 奖励/FAQ 表（手动建全列版，与 lib/rewards.ts 的 REWARD_COLUMNS 对齐）。
  db.exec(`CREATE TABLE IF NOT EXISTS platform_rewards (
    id TEXT PRIMARY KEY, platform_id TEXT NOT NULL, locale TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    terms TEXT NOT NULL DEFAULT '', cta_label TEXT NOT NULL DEFAULT '',
    badge TEXT NOT NULL DEFAULT '', disclaimer TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    source_url TEXT NOT NULL DEFAULT '', verified_at TEXT,
    verified_by TEXT NOT NULL DEFAULT '', expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (platform_id, locale)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS platform_faqs (
    id TEXT PRIMARY KEY, platform_id TEXT NOT NULL, locale TEXT NOT NULL,
    question TEXT NOT NULL DEFAULT '', answer TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft',
    created_by TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  // 奖励行：标题与 source_url 原样取自 seed-platform-rewards-20261127.sql。
  const rows: Array<[string, string, string, string, string]> = [
    // [platform_slug, title, source_url, verified_at, body]
    ["stake", "Stake New Player Bonus", "https://www.si.com/betting/sportsbook-promos/stake-promo-code", "2026-11-27", "Exclusive code: code SICOM unlocks a 200% first-deposit match of up to $4,000."],
    ["shuffle", "Shuffle New Player Bonus", "https://www.casino.org/crypto/shuffle-promo-code/", "2026-11-27", "Exclusive code: code CORG unlocks a 200% first-deposit match of up to $2,000."],
    ["betfury", "BetFury New Player Bonus", "https://www.strafe.com/esports-betting/reviews/betfury/promo-codes/", "2026-11-27", "BetFury new player bonus."],
    ["rainbet", "Rainbet New Player Bonus", "https://99casinos.com/reviews/rainbet/", "2026-11-27", "Rainbet new player bonus."],
  ];
  for (const [slug, title, sourceUrl, verifiedAt, body] of rows) {
    db.exec(
      "INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by) VALUES " +
        `('rw-test-${slug}-en', 'seed_${slug}', 'en', '${title.replace(/'/g, "''")}', '${body.replace(/'/g, "''")}', '', 'Claim reward', '', 'Specific offers are subject to the official website.', 'published', '${sourceUrl}', '${verifiedAt}', 'rewards-research-20261127')`,
    );
  }
});

describe("P0 遗留 3：Stake 与 BC.GAME 元描述不再相同", () => {
  it(
    "generateMetadata 取 description 优先（tagline 均为同一句时不再雷同）",
    async () => {
      const page = await import("@/app/[locale]/platform/[slug]/page");
      const stake = await page.generateMetadata({
        params: Promise.resolve({ locale: "en", slug: "stake" }),
      });
      const bcgame = await page.generateMetadata({
        params: Promise.resolve({ locale: "en", slug: "bc-game" }),
      });
      // 2026-12-03 回退表同步：stake en 已改为专属描述（原 "well-known" 模板句已清）。
      expect(stake.description).toContain("founded in 2017");
      expect(bcgame.description).toContain("BC.GAME is a crypto casino and sportsbook");
      expect(stake.description).not.toBe(bcgame.description);
      expect(stake.description).not.toBe("Crypto casino and sportsbook");
      expect(bcgame.description).not.toBe("Crypto casino and sportsbook");
    },
    // 详情页模块较重（并行跑全量时 transform + seed 耗时接近默认 5s 上限）。
    30000,
  );
});

describe("A-4 + A-7 已作废（2026-11-30）：详情页主按钮与奖励来源", () => {
  it(
    "全页只有一个主按钮（Visit platform），无 Claim reward；只显示核验日期，不显示来源域名/链接",
    async () => {
      const html = await renderPlatform("en", "stake");
      // A-4：Visit 保留，Claim 入口删除（奖励区不再放重复出站按钮）。
      expect(html).toContain("Visit platform");
      expect(html).not.toContain("Claim reward");
      // 主按钮目标：无真实 Affiliate 时直链官网 stake.com。
      expect(html).toContain('href="https://stake.com"');
      // A-7 已作废（2026-11-30 用户纠正）：前台只显示核验日期，不显示来源域名/链接——
      // 显示第三方域名等于给别家打广告。source_url 仍在库里（可追溯/以后换联盟链接），但不渲染。
      expect(html).toContain("Last verified: 11/27/2026");
      expect(html).not.toContain("www.si.com");
      expect(html).not.toContain("si.com");
      expect(html).not.toContain(">Source</a>");
    },
    30000,
  );
});

describe("A-6：相关平台简介各不相同", () => {
  it(
    "Stake 页 4 个相关平台简介互不相同（去重后各家专属描述，不再加后缀）",
    async () => {
    const html = await renderPlatform("en", "stake");
    // 相关平台：Shuffle、BC.GAME、BetFury、Rainbet（同分类 sort_order 前 4）。
    for (const name of ["Shuffle", "BC.GAME", "BetFury", "Rainbet"]) {
      expect(html).toContain(name);
    }
    // 2026-12-03 SEO Betting 描述去重：7 家回退描述已改为各家专属描述
    //（lib/platform-i18n.ts，与最终 D1 文本逐字一致），不再共用模板句；
    // 展示层去重后缀只在简介重复时才追加（page.tsx relatedBlurbs：计数 > 1
    // 才加 " — 奖励标题"），四家简介现已互不相同，故均以裸简介出现、不加后缀。
    expect(html).toContain(
      "Shuffle is a crypto-first casino known for its original games, live casino tables and sports betting. Please follow local laws and age requirements.",
    );
    expect(html).toContain(
      "BetFury is a crypto casino built around its BFG token, with staking, original games, slots and live casino. Please follow local laws and age requirements.",
    );
    expect(html).toContain(
      "Rainbet is a crypto casino with slots, live games and originals, plus community rain drops of free crypto. Please follow local laws and age requirements.",
    );
    expect(html).toContain(
      "BC.GAME is a crypto casino and sportsbook with its own original games and the $BC token ecosystem. Please follow local laws and age requirements.",
    );
    // 旧模板句与旧后缀形式均不再出现。
    expect(html).not.toContain("An online entertainment platform supporting crypto assets");
    expect(html).not.toContain("— Shuffle New Player Bonus");
    expect(html).not.toContain("— BetFury New Player Bonus");
    expect(html).not.toContain("— Rainbet New Player Bonus");
    expect(html).not.toContain("BC.GAME New Player Bonus");
    },
    30000,
  );
});
