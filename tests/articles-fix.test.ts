/**
 * 文章页修复 lane（2026-12-04 articles-fix）：黑金首图接线 + /en/articles
 * 本地化 + 作者映射 + image_alt 回退 + 词典披露 + rewards 回退。
 * 另含 CTO 方案 B 并入的 brand.ownBrandDesc 发光款文案替换。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const readJson = (locale: string) =>
  JSON.parse(read(`locales/${locale}.json`)) as Record<string, Record<string, string>>;
const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "th", "es", "fr", "ar", "ru"] as const;
const CJK = /[\u4e00-\u9fff]/;

const ARTICLES_KEYS = [
  "title",
  "subtitle",
  "all",
  "noArticles",
  "prevPage",
  "nextPage",
  "reads",
  "backToArticles",
  "platformsSection",
  "faqSection",
  "linksSection",
  "fallbackNotice",
  "pendingNotice",
  "riskLabel",
  "disclosureLabel",
  "categoryFilterLabel",
  "paginationLabel",
  "disclosureGambling",
  "disclosureTrading",
  "disclosureAdult",
  "disclosureInfo",
  "affiliateDisclosure",
  "viewPlatformDetails",
];

describe("articles 词典分区（10 语种 × 23 key）", () => {
  it("每语种 articles 分区齐 key、无空值", () => {
    for (const locale of LOCALES) {
      const dict = readJson(locale);
      expect(Object.keys(dict.articles).sort()).toEqual([...ARTICLES_KEYS].sort());
      for (const key of ARTICLES_KEYS) {
        expect(dict.articles[key]?.trim().length, `${locale}.articles.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("en/ko/th/es/fr/ar/ru 的 articles 值不含汉字", () => {
    for (const locale of ["en", "ko", "th", "es", "fr", "ar", "ru"] as const) {
      const dict = readJson(locale);
      for (const [key, value] of Object.entries(dict.articles)) {
        expect(CJK.test(value), `${locale}.articles.${key} 不应含汉字`).toBe(false);
      }
    }
  });

  it("fallbackNotice 含 {locale} 占位符（详情页替换用）", () => {
    for (const locale of LOCALES) {
      expect(readJson(locale).articles.fallbackNotice).toContain("{locale}");
    }
  });

  it("viewPlatformDetails 含 {name} 占位符", () => {
    for (const locale of LOCALES) {
      expect(readJson(locale).articles.viewPlatformDetails).toContain("{name}");
    }
  });
});

describe("brand.ownBrandDesc 发光款文案（CTO 方案 B）", () => {
  it("10 语种均写发光款 logo-luminous.png（横版），不再提 logo.svg / logo-light.svg 作深底", () => {
    for (const locale of LOCALES) {
      const desc = readJson(locale).brand.ownBrandDesc;
      expect(desc).toContain("logo-luminous.png");
      expect(desc).toContain("logo-dark.svg");
      expect(desc, `${locale} 仍写旧深底 logo`).not.toContain("logo.svg / logo-light.svg");
    }
  });
});

describe("resolveArticleDisclosureKey（按分类取词典披露）", () => {
  it("casino/exchange/dex/web3/其余分桶正确，未知分类回退 info", async () => {
    const { resolveArticleDisclosureKey } = await import("@/lib/cms-articles");
    expect(resolveArticleDisclosureKey("casino")).toBe("disclosureGambling");
    expect(resolveArticleDisclosureKey("casino-review")).toBe("disclosureGambling");
    expect(resolveArticleDisclosureKey("exchange")).toBe("disclosureTrading");
    expect(resolveArticleDisclosureKey("dex")).toBe("disclosureTrading");
    expect(resolveArticleDisclosureKey("cex-review")).toBe("disclosureTrading");
    expect(resolveArticleDisclosureKey("dex-review")).toBe("disclosureTrading");
    expect(resolveArticleDisclosureKey("exchange-review")).toBe("disclosureTrading");
    expect(resolveArticleDisclosureKey("web3")).toBe("disclosureAdult");
    expect(resolveArticleDisclosureKey("news")).toBe("disclosureInfo");
    expect(resolveArticleDisclosureKey("community")).toBe("disclosureInfo");
    expect(resolveArticleDisclosureKey("security")).toBe("disclosureInfo");
    expect(resolveArticleDisclosureKey("tutorial")).toBe("disclosureInfo");
    expect(resolveArticleDisclosureKey("unknown-category")).toBe("disclosureInfo");
    expect(resolveArticleDisclosureKey("")).toBe("disclosureInfo");
  });
});

describe("resolveArticleImageAlt（非中文页优先用翻译标题）", () => {
  it("中文页 image_alt 优先；非中文页 h1 优先；缺 h1 回退 slug", async () => {
    const { resolveArticleImageAlt } = await import("@/lib/cms-articles");
    expect(resolveArticleImageAlt("中文 alt", "英文标题", "slug", "en")).toBe("英文标题");
    expect(resolveArticleImageAlt("中文 alt", "英文标题", "slug", "ja")).toBe("英文标题");
    expect(resolveArticleImageAlt("中文 alt", "英文标题", "slug", "zh-CN")).toBe("中文 alt");
    expect(resolveArticleImageAlt("中文 alt", "繁體標題", "slug", "zh-TW")).toBe("中文 alt");
    expect(resolveArticleImageAlt("", "英文标题", "slug", "en")).toBe("英文标题");
    expect(resolveArticleImageAlt("", "", "slug", "en")).toBe("slug");
    expect(resolveArticleImageAlt(null, null, "slug", "zh-CN")).toBe("slug");
  });
});

describe("文章页源码接线（黑金首图 + chrome 走词典）", () => {
  const detail = read("app/[locale]/articles/[slug]/page.tsx");
  const list = read("app/[locale]/articles/page.tsx");

  it("详情页：首图/coverImage/OG 图 + JSON-LD 均走 resolveTop5CoverImageUrl", () => {
    expect(detail).toContain("resolveTop5CoverImageUrl(slug, l, found.article.featured_image || TOP5_COVER_IMAGE");
    expect(detail).toContain("resolveTop5CoverImageUrl(slug, l, found.article.featured_image || null");
    expect(detail).toContain("resolveTop5CoverImageUrl(slug, l, article.featured_image || null");
    expect(detail).not.toContain("images: [{ url: `${SITE_URL}${found.article.featured_image || TOP5_COVER_IMAGE}` }]");
  });

  it("详情页：面包屑/署名/披露/分区标题走词典与作者映射", () => {
    expect(detail).toContain('t("backToArticles"');
    expect(detail).toContain("localizeTop5Author(article.author");
    expect(detail).toContain("resolveArticleDisclosureKey(article.category)");
    expect(detail).toContain('t("platformsSection"');
    expect(detail).toContain('t("faqSection"');
    expect(detail).toContain('t("linksSection"');
    expect(detail).toContain('t("disclosureLabel"');
    expect(detail).toContain('t("affiliateDisclosure"');
    expect(detail).toContain('t("viewPlatformDetails"');
    expect(detail).not.toContain('<Link href={`/${l}/articles`} className="hover:underline">文章</Link>');
    expect(detail).not.toContain("风险提示：{article.risk_disclosure}");
  });

  it("列表页：标题/筛选/空态/分页/阅读量走词典，作者走映射", () => {
    expect(list).toContain('seoDict(dict, "articles", "title"');
    expect(list).toContain('t("all"');
    expect(list).toContain('t("noArticles"');
    expect(list).toContain('t("prevPage"');
    expect(list).toContain('t("nextPage"');
    expect(list).toContain('t("reads"');
    expect(list).toContain("localizeTop5Author(article.author");
    expect(list).toContain("resolveArticleImageAlt(article.image_alt");
  });
});

describe("文章列表页修复 lane（2026-12-04 articles-list-fix）", () => {
  it("列表页：卡片缩略图走 resolveTop5CoverImageUrl（黑金 → 紫系 → 原图），不再直用 featured_image", () => {
    const list = read("app/[locale]/articles/page.tsx");
    expect(list).toContain(
      'import { resolveArticleInfographicUrl, resolveTop5CoverImageUrl, TOP5_COVER_MANIFEST, TOP5_COVER_MANIFEST_BLACKGOLD } from "@/lib/featured-covers"',
    );
    expect(list).toContain(
      "resolveTop5CoverImageUrl(article.slug, l, article.featured_image, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST)",
    );
    expect(list).not.toContain("<img src={article.featured_image}");
    expect(list).not.toContain("{article.featured_image ? (");
  });

  it("列表页：卡片缩略图非中文语种再走英文版信息图（英文版 → 原图）", () => {
    const list = read("app/[locale]/articles/page.tsx");
    expect(list).toContain(
      "resolveArticleInfographicUrl(article.slug, l, resolveTop5CoverImageUrl(article.slug, l, article.featured_image, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST))",
    );
  });

  it("详情页：首图/coverImage/OG 图均再走英文版信息图（英文版 → 原图）", () => {
    const detail = read("app/[locale]/articles/[slug]/page.tsx");
    expect(detail).toContain("resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, found.article.featured_image || TOP5_COVER_IMAGE");
    expect(detail).toContain("resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, found.article.featured_image || null");
    expect(detail).toContain("resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, article.featured_image || null");
  });

  it("分页措辞：nextPage/prevPage 为 '… page' 形式（10 语种）", () => {
    const expected: Record<string, { prevPage: string; nextPage: string }> = {
      "zh-CN": { prevPage: "上一页", nextPage: "下一页" },
      "zh-TW": { prevPage: "上一頁", nextPage: "下一頁" },
      en: { prevPage: "Previous page", nextPage: "Next page" },
      ko: { prevPage: "이전 페이지", nextPage: "다음 페이지" },
      ja: { prevPage: "前のページ", nextPage: "次のページ" },
      ar: { prevPage: "الصفحة السابقة", nextPage: "الصفحة التالية" },
      th: { prevPage: "หน้าก่อนหน้า", nextPage: "หน้าถัดไป" },
      es: { prevPage: "Página anterior", nextPage: "Página siguiente" },
      fr: { prevPage: "Page précédente", nextPage: "Page suivante" },
      ru: { prevPage: "Предыдущая страница", nextPage: "Следующая страница" },
    };
    for (const locale of LOCALES) {
      const dict = readJson(locale);
      expect(dict.articles.prevPage, `${locale}.articles.prevPage`).toBe(expected[locale].prevPage);
      expect(dict.articles.nextPage, `${locale}.articles.nextPage`).toBe(expected[locale].nextPage);
    }
  });
});

describe("getFeaturedRewards 回退：请求语言 > en，永不回退中文", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-006-platform-rewards.sql"));
    db.exec(read("database/migration-011-rewards-traceability.sql"));
    db.prepare(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    ).run();
    db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, logo_path, sort_order, active, updated_at) VALUES (?, ?, ?, ?, 'https://example.com', ?, ?, 1, ?)",
    ).run("p-articles-a", "articles-a", "Articles A", "cex", "/platforms/articles-a.svg", 10, "2026-12-04 10:00:00");
    db.prepare(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, logo_path, sort_order, active, updated_at) VALUES (?, ?, ?, ?, 'https://example.com', ?, ?, 1, ?)",
    ).run("p-articles-b", "articles-b", "Articles B", "cex", "/platforms/articles-b.svg", 11, "2026-12-04 10:00:00");
    const rw = db.prepare(
      "INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, badge, disclaimer, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    // A 平台：中 + 英两行；B 平台：仅中文一行（旧逻辑会回退中文露出，新逻辑须不出现）。
    rw.run("rw-a-zh", "p-articles-a", "zh-CN", "A 中文奖励", "A 文案", "A 条件", "", "", "published", "2026-12-04 10:00:00");
    rw.run("rw-a-en", "p-articles-a", "en", "A English reward", "A body", "A terms", "", "", "published", "2026-12-04 10:00:00");
    rw.run("rw-b-zh", "p-articles-b", "zh-CN", "B 中文奖励", "B 文案", "B 条件", "", "", "published", "2026-12-04 10:00:00");
  });

  it("非中文请求语言：有英文行取英文，无英文行不取中文", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const fr = await getFeaturedRewards(d1, "fr", 10);
    const a = fr.find((r) => r.slug === "articles-a");
    expect(a?.title).toBe("A English reward");
    expect(fr.some((r) => r.slug === "articles-b")).toBe(false);
    expect(fr.every((r) => r.title !== "B 中文奖励")).toBe(true);
  });

  it("请求语言为中文时中文行胜出；英文请求取英文行", async () => {
    const { getFeaturedRewards } = await import("@/lib/rewards");
    const d1 = makeD1(db);
    const zh = await getFeaturedRewards(d1, "zh-CN", 10);
    expect(zh.find((r) => r.slug === "articles-a")?.title).toBe("A 中文奖励");
    const en = await getFeaturedRewards(d1, "en", 10);
    expect(en.find((r) => r.slug === "articles-a")?.title).toBe("A English reward");
    expect(en.some((r) => r.slug === "articles-b")).toBe(false);
  });
});
