/**
 * SEO P1–P4 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：
 * - P1：articleJsonLd / top5JsonLd 面包屑第 2 项指向真实存在的文章索引页 /{locale}/articles
 *  （app/[locale]/articles/page.tsx 真实存在；走查“无此路由”的结论不成立）。
 * - P2：lib/page-jsonld.ts 各 builder（WebSite / CollectionPage + 面包屑 / WebPage /
 *   Product + AggregateRating；无有效评分时不输出 aggregateRating；评分值与页上显示值一致）。
 * - P3：sitemap 动态读已发布文章（新发布文章进 sitemap、草稿/已删/legal 不进；含 /articles 索引）。
 * - P4：sitemap lastmod 用真实时间（文章 updated_at ?? publish_at、平台 updated_at；
 *   静态页不输出 lastmod）。
 * - sitemap 新增四类页（2026-12-02 补丁重排）：/evaluation、/brand、/legal/[page]
 *   （内置 7 slug + 库内已发布 legal 文章）。
 * - 2026-12-05 趣社区下架阶段 1：/community/[id] 帖子详情不再进 sitemap。
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行
 * database/cms/migration-001-articles.sql 与 database/migration-030-articles-merge.sql；
 * 不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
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

const { db } = await import("./fake-d1");
import { LOCALES } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";
import { articleJsonLd } from "@/lib/article-jsonld";
import { top5JsonLd } from "@/lib/top5-casinos";
import {
  websiteJsonLd,
  collectionJsonLd,
  webPageJsonLd,
  productJsonLd,
} from "@/lib/page-jsonld";
import sitemap from "@/app/sitemap";

const exec = (sql: string, ...args: unknown[]) => db.prepare(sql).run(...(args as never[]));

beforeAll(async () => {
  // migration-003 建 community_posts（sitemap 新增社区帖子详情用；先于文章种子执行，
  // 其“articles 转官方帖”INSERT 此时为空操作，不会多出帖子）。
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
  // 平台种子（两家，updated_at 各不同；先于 sitemap 调用入库，seedIfEmpty 不再补种）。
  exec(
    "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'Crypto CEX', '', 1, 1)",
  );
  exec(
    "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('dex', 'Chain DEX', '', 2, 1)",
  );
  exec(
    "INSERT INTO platforms (id, slug, name, category, official_url, updated_at, active) VALUES ('p-alpha', 'test-alpha', 'Test Alpha', 'cex', 'https://example.com/alpha', '2026-11-20 12:00:00', 1)",
  );
  exec(
    "INSERT INTO platforms (id, slug, name, category, official_url, updated_at, active) VALUES ('p-beta', 'test-beta', 'Test Beta', 'dex', 'https://example.com/beta', '2026-11-25 08:30:00', 1)",
  );
  // 文章种子：2 篇已发布（其一 updated_at 为空串，测回退 publish_at）、草稿/已删/legal 各 1 篇（应排除）。
  exec(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, updated_at) VALUES ('a1', 'phase-b-new-article', 'news', 'published', '2026-12-01 10:00:00', '2026-12-01 15:00:00')",
  );
  exec(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, updated_at) VALUES ('a2', 'top-5-crypto-exchanges-2026', 'cex-review', 'published', '2026-11-28 09:00:00', '')",
  );
  exec(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, updated_at) VALUES ('a3', 'draft-article', 'news', 'draft', '2026-12-01 10:00:00', '2026-12-01 10:00:00')",
  );
  exec(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, updated_at, deleted_at) VALUES ('a4', 'deleted-article', 'news', 'published', '2026-12-01 10:00:00', '2026-12-01 10:00:00', '2026-12-01 00:00:00')",
  );
  exec(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, updated_at) VALUES ('a5', 'legal-article', 'legal', 'published', '2026-12-01 10:00:00', '2026-12-01 10:00:00')",
  );
  // 2026-12-05 趣社区下架阶段 1：社区帖子详情不再进 sitemap，不再种帖子种子。
});

describe("P1 文章 JSON-LD 面包屑", () => {
  it("articleJsonLd / top5JsonLd 的面包屑第 2 项指向真实存在的文章索引页", () => {
    const generic = articleJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      slug: "phase-b-new-article",
      seo: { title: "T", description: "D" },
      publishDate: "2026-12-01",
      modifiedDate: "2026-12-01",
      author: "JB8.ai",
    });
    const breadcrumb = generic[1] as { itemListElement: { item: string }[] };
    expect(breadcrumb.itemListElement[1].item).toBe(`${SITE_URL}/en/articles`);
    const top5 = top5JsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      seo: { title: "T", description: "D", keywords: [] },
      publishDate: "2026-11-30",
      modifiedDate: "2026-11-30",
      author: "JB8.ai",
      faq: [],
    });
    const top5Crumb = top5[1] as { itemListElement: { item: string }[] };
    expect(top5Crumb.itemListElement[1].item).toBe(`${SITE_URL}/en/articles`);
  });
});

describe("P2 通用 JSON-LD builder", () => {
  it("WebSite 含 name/description/url/发布者", () => {
    const node = websiteJsonLd({ siteUrl: SITE_URL, locale: "en", path: "", name: "JB8.ai", description: "D" });
    expect(node["@type"]).toBe("WebSite");
    expect(node.url).toBe(`${SITE_URL}/en`);
    expect(node.description).toBe("D");
  });

  it("CollectionPage 带首页 → 父级 → 本页面包屑", () => {
    const [page, crumb] = collectionJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      path: "/apps/cex",
      name: "Crypto CEX",
      description: "D",
      parents: [{ name: "Web3 App", path: "/apps" }],
    });
    expect(page["@type"]).toBe("CollectionPage");
    const items = (crumb as { itemListElement: { position: number; item: string }[] }).itemListElement;
    expect(items.map((i) => i.item)).toEqual([
      `${SITE_URL}/en`,
      `${SITE_URL}/en/apps`,
      `${SITE_URL}/en/apps/cex`,
    ]);
    expect(items.map((i) => i.position)).toEqual([1, 2, 3]);
  });

  it("WebPage 带两节面包屑", () => {
    const [page, crumb] = webPageJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      path: "/explorer",
      name: "Explorer",
      description: "D",
    });
    expect(page["@type"]).toBe("WebPage");
    const items = (crumb as { itemListElement: unknown[] }).itemListElement;
    expect(items).toHaveLength(2);
  });

  it("Product 有有效评分时输出 AggregateRating（值与显示值一致）", () => {
    const [product] = productJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      path: "/platform/binance",
      name: "Binance",
      description: "D",
      rating: 4.4,
      reviewCount: 78,
    });
    expect(product["@type"]).toBe("Product");
    expect(product.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.4,
      reviewCount: 78,
      bestRating: 5,
    });
  });

  it("Product 无有效评分时不输出 aggregateRating", () => {
    const [noRating] = productJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      path: "/platform/binance",
      name: "Binance",
      description: "D",
      rating: null,
      reviewCount: 0,
    });
    expect(noRating.aggregateRating).toBeUndefined();
    const [zeroCount] = productJsonLd({
      siteUrl: SITE_URL,
      locale: "en",
      path: "/platform/binance",
      name: "Binance",
      description: "D",
      rating: 4.5,
      reviewCount: 0,
    });
    expect(zeroCount.aggregateRating).toBeUndefined();
  });
});

describe("补项 /apps + /community JSON-LD 与部署阻塞 2 号 import", () => {
  it("/apps 与 /community 均为 CollectionPage + 首页 → 本页面包屑", () => {
    for (const pagePath of ["/apps", "/community"]) {
      const [page, crumb] = collectionJsonLd({
        siteUrl: SITE_URL,
        locale: "en",
        path: pagePath,
        name: "X",
        description: "D",
      });
      expect(page["@type"]).toBe("CollectionPage");
      expect(page.url).toBe(`${SITE_URL}/en${pagePath}`);
      const items = (crumb as { itemListElement: { position: number; item: string }[] }).itemListElement;
      expect(items.map((i) => i.item)).toEqual([`${SITE_URL}/en`, `${SITE_URL}/en${pagePath}`]);
      expect(items.map((i) => i.position)).toEqual([1, 2]);
    }
  });

  it("两页源码含 collectionJsonLd 调用与 ld+json 脚本渲染", () => {
    for (const rel of ["app/[locale]/apps/page.tsx", "app/[locale]/community/page.tsx"]) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(src).toContain('from "@/lib/page-jsonld"');
      expect(src).toContain("collectionJsonLd({");
      expect(src).toContain('type="application/ld+json"');
    }
  });

  it("详情页 buildPlatformUpdatesLabels 改从服务端安全模块 import", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/[locale]/platform/[slug]/page.tsx"),
      "utf8",
    );
    expect(src).toContain('from "@/components/evaluation/platform-updates-labels"');
    expect(src).not.toContain("buildPlatformUpdatesLabels,\n} from");
    const { buildPlatformUpdatesLabels } = await import(
      "@/components/evaluation/platform-updates-labels"
    );
    expect(typeof buildPlatformUpdatesLabels).toBe("function");
    const labels = buildPlatformUpdatesLabels((p, fb) => fb);
    expect(labels.title).toBeTruthy();
  });
});

describe("P3/P4 sitemap 动态文章与真实 lastmod", () => {
  it("新发布文章进 sitemap（十语言全齐），草稿/已删/legal 不进", async () => {
    const entries = await sitemap();
    const urls = new Set(entries.map((e) => e.url));
    for (const locale of LOCALES) {
      expect(urls.has(`${SITE_URL}/${locale}/articles/phase-b-new-article`)).toBe(true);
      expect(urls.has(`${SITE_URL}/${locale}/articles/top-5-crypto-exchanges-2026`)).toBe(true);
      expect(urls.has(`${SITE_URL}/${locale}/articles/draft-article`)).toBe(false);
      expect(urls.has(`${SITE_URL}/${locale}/articles/deleted-article`)).toBe(false);
      expect(urls.has(`${SITE_URL}/${locale}/articles/legal-article`)).toBe(false);
      // 文章索引页本身也在 sitemap 内。
      expect(urls.has(`${SITE_URL}/${locale}/articles`)).toBe(true);
    }
  });

  it("lastmod 用真实时间：文章 updated_at ?? publish_at、平台 updated_at；静态页无 lastmod", async () => {
    const entries = await sitemap();
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    const artNew = byUrl.get(`${SITE_URL}/zh-CN/articles/phase-b-new-article`);
    expect(artNew?.lastModified).toEqual(new Date("2026-12-01T15:00:00.000Z"));
    // updated_at 为空串 → 回退 publish_at。
    const artOld = byUrl.get(`${SITE_URL}/zh-CN/articles/top-5-crypto-exchanges-2026`);
    expect(artOld?.lastModified).toEqual(new Date("2026-11-28T09:00:00.000Z"));
    const platform = byUrl.get(`${SITE_URL}/zh-CN/platform/test-alpha`);
    expect(platform?.lastModified).toEqual(new Date("2026-11-20T12:00:00.000Z"));
    const platformBeta = byUrl.get(`${SITE_URL}/zh-CN/platform/test-beta`);
    expect(platformBeta?.lastModified).toEqual(new Date("2026-11-25T08:30:00.000Z"));
    // 静态页（首页）无行时间，不输出 lastmod（不再是请求时时间戳）。
    const home = byUrl.get(`${SITE_URL}/zh-CN`);
    expect(home?.lastModified).toBeUndefined();
  });
});

describe("sitemap 新增四类页（SEO 补丁重排，2026-12-02）", () => {
  it("/evaluation 与 /brand 十语言全齐，静态页无 lastmod", async () => {
    const entries = await sitemap();
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    for (const locale of LOCALES) {
      const evalEntry = byUrl.get(`${SITE_URL}/${locale}/evaluation`);
      expect(evalEntry).toBeDefined();
      expect(evalEntry?.priority).toBe(0.9);
      expect(evalEntry?.lastModified).toBeUndefined();
      const brandEntry = byUrl.get(`${SITE_URL}/${locale}/brand`);
      expect(brandEntry).toBeDefined();
      expect(brandEntry?.priority).toBe(0.7);
      expect(brandEntry?.lastModified).toBeUndefined();
    }
  });

  it("/legal/[page]：内置 7 slug + 库内已发布 legal 文章，十语言全齐", async () => {
    const entries = await sitemap();
    const urls = new Set(entries.map((e) => e.url));
    const slugs = [
      "about",
      "terms",
      "privacy",
      "risk",
      "cookies",
      "affiliate-disclosure",
      "disclaimer",
      "legal-article",
    ];
    for (const locale of LOCALES) {
      for (const slug of slugs) {
        expect(urls.has(`${SITE_URL}/${locale}/legal/${slug}`)).toBe(true);
      }
    }
  });

  it("/community/[id]：帖子详情不再进 sitemap（2026-12-05 阶段 1 下线）", async () => {
    const entries = await sitemap();
    const urls = new Set(entries.map((e) => e.url));
    for (const locale of LOCALES) {
      expect(urls.has(`${SITE_URL}/${locale}/community/c1`)).toBe(false);
      expect(urls.has(`${SITE_URL}/${locale}/community/c2`)).toBe(false);
    }
    expect([...urls].some((u) => /\/community\/(?!$)/.test(u.replace(`${SITE_URL}/`, "")))).toBe(false);
  });
});
