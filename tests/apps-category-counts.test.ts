/**
 * /en/apps 分类计数统一口径回归测试（2026-12-05 apps-counts-fix）。
 *
 * 背景（只读调查 ~/workspace/data-files/apps-counts-20261205/PROGRESS.md）：
 * 分类卡片数 D1 COUNT（49：CEX 14 / DEX 13 / Betting 14 / Fun 8），
 * 筛选按钮却数 getPlatforms() 数组；D1 限额故障时后者静默回退静态注册表
 * （43 行：含已下线 coinex/sportsbet，缺 8 趣站），同页出现 15/13/15/0
 * 与 14/13/14/8 打架。修法：按钮、“全部”、浏览区标题计数改与卡片同源
 * （loadCategories 的 platform_count），只改显示不改数据。
 *
 * 两夹具（同一 fake D1，49 行在线平台）：
 *  A) D1 健康：getPlatforms() 走真 D1，卡片 == 按钮 == 标题；
 *  B) getPlatforms() 回退静态 43 行、分类 COUNT 仍为 D1 数——按钮/标题
 *     仍须是 D1 数，不得出现静态回退的 15/13/15/0 与 43。
 * 渲染：vitest + node:sqlite 内存 D1 替身 + renderToReadableStream。
 * 回退失真根治（列表仍走静态 43 行）另行评估，不在本文件范围。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import type { Locale } from "@/lib/i18n";
import type { PlatformCategory } from "@/lib/data/platforms";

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

// next/font/google：lib/fonts.ts 在模块顶层调 Geist()，vitest 环境无
// Next 字体编译期转换；只在测试环境 mock 字体，不动业务代码。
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

// next/navigation：BrowseFilterLink（52b1930 apps 筛选点击修复）在 SSR 测试
// 渲染时调 useRouter，vitest 的 renderToReadableStream 无 AppRouter 上下文
// 会抛 "invariant expected app router to be mounted"；生产 SSR 在路由器
// 上下文内渲染，不受影响。按 tests/p2-a-search.test.ts 同款 mock。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

// 夹具 B：getPlatforms() 返回静态注册表 43 行，模拟 D1 限额故障时的回退，
// 而 loadCategories 仍读真 D1。vi.mock 工厂提升后读不到文件顶层变量，
// 用 globalThis 在调用时读开关，同一文件内两用例可切换。
vi.mock("@/lib/content", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/content")>();
  const { PLATFORMS } = await import("@/lib/data/platforms");
  return {
    ...actual,
    getPlatforms: async (locale: Locale, category?: PlatformCategory) => {
      if ((globalThis as Record<string, unknown>).__APPS_COUNTS_FORCE_STATIC__) {
        // 与 lib/content.ts 内 staticPlatforms 同款字段映射（该函数未导出）；
        // 计数只依赖 category 与数组长度。
        return PLATFORMS.filter((p) => !category || p.category === category).map((p) => ({
          slug: p.slug,
          name: p.name,
          category: p.category,
          tagline: p.tagline,
          description: p.description,
          officialUrl: p.officialUrl,
          affiliateUrl: p.affiliateUrl ?? "",
          hasAffiliate: false,
          brandColor: p.brandColor,
          logoPath: p.logoPath ?? `/platforms/${p.slug}.svg`,
          logoKind: p.logoKind ?? "jb8",
          isAdult: p.category === "fun-web",
          featured: p.featured ?? false,
          sortOrder: p.sortOrder ?? 0,
          active: p.active,
          tags: [],
        }));
      }
      return actual.getPlatforms(locale, category);
    },
  };
});

const { db } = await import("./fake-d1");

/** D1 夹具：4 分类 + 49 行在线平台（CEX 14 / DEX 13 / Betting 14 / Fun 8）。 */
beforeAll(() => {
  const categories: Array<[string, string, number]> = [
    ["cex", "Crypto CEX", 1],
    ["dex", "Chain DEX", 2],
    ["casino", "We3 Betting", 3],
    ["fun-web", "Fun Web", 4],
  ];
  for (const [slug, name, sortOrder] of categories) {
    db.prepare(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES (?, ?, '', ?, 1)",
    ).run(slug, name, sortOrder);
  }
  const counts: Record<string, number> = { cex: 14, dex: 13, casino: 14, "fun-web": 8 };
  let n = 0;
  for (const [category, count] of Object.entries(counts)) {
    for (let i = 1; i <= count; i++) {
      n++;
      const slug = `${category}-${String(i).padStart(2, "0")}`;
      db.prepare(
        `INSERT OR IGNORE INTO platforms
           (id, slug, name, brand_name, category, tagline, description, official_url,
            affiliate_url, brand_color, logo_path, logo_kind, featured, sort_order, active)
         VALUES (?, ?, ?, ?, ?, '', '', ?, '', '#7C5CFF', '', 'jb8', 0, ?, 1)`,
      ).run(
        `seed_${slug}`,
        slug,
        `${category.toUpperCase()} ${i}`,
        `${category.toUpperCase()} ${i}`,
        category,
        `https://example.com/${slug}`,
        n * 10,
      );
    }
  }
});

async function renderApps(locale = "en"): Promise<string> {
  const { renderToReadableStream } = await import("react-dom/server");
  const { createElement } = await import("react");
  const page = await import("@/app/[locale]/apps/page");
  const el = createElement(page.default, {
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve({}),
  });
  const stream = await renderToReadableStream(el);
  const html = await new Response(stream as unknown as BodyInit).text();
  // SSR 在相邻文本/表达式间插 <!-- -->，断言前去掉。
  return html.replace(/<!-- -->/g, "");
}

function countOccurrences(html: string, sub: string): number {
  return html.split(sub).length - 1;
}

/** 卡片数、按钮数、标题数三处一致，且均为 D1 数 14/13/14/8、总量 49。 */
function expectD1Counts(html: string) {
  // 分类卡片（D1 COUNT）："14 platforms" 出现两次（CEX 卡 + Betting 卡）。
  expect(countOccurrences(html, "14 platforms")).toBe(2);
  expect(countOccurrences(html, "13 platforms")).toBe(1);
  expect(countOccurrences(html, "8 platforms")).toBe(1);
  // 筛选按钮与卡片同源。
  expect(html).toContain("Crypto CEX (14)");
  expect(html).toContain("Chain DEX (13)");
  expect(html).toContain("We3 Betting (14)");
  expect(html).toContain("Fun Web (8)");
  // “全部”按钮与浏览区标题同为总量 49（标题只出现一次）。
  expect(html).toContain("All (49)");
  expect(countOccurrences(html, "49 platforms")).toBe(1);
  // 静态回退的旧数不得出现。
  expect(html).not.toContain("Crypto CEX (15)");
  expect(html).not.toContain("We3 Betting (15)");
  expect(html).not.toContain("Fun Web (0)");
  expect(html).not.toContain("All (43)");
  expect(html).not.toContain("43 platforms");
}

describe("/apps 分类计数与卡片同源", () => {
  it("夹具 A：D1 健康——卡片 == 按钮 == 标题（14/13/14/8，总 49）", async () => {
    (globalThis as Record<string, unknown>).__APPS_COUNTS_FORCE_STATIC__ = false;
    const html = await renderApps("en");
    expectD1Counts(html);
  });

  it("夹具 B：getPlatforms() 回退静态 43 行——按钮/标题仍为 D1 数", async () => {
    (globalThis as Record<string, unknown>).__APPS_COUNTS_FORCE_STATIC__ = true;
    try {
      const html = await renderApps("en");
      expectD1Counts(html);
    } finally {
      (globalThis as Record<string, unknown>).__APPS_COUNTS_FORCE_STATIC__ = false;
    }
  });
});
