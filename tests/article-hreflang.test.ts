/**
 * 文章页页内 hreflang 回归测试（SEO 健康审计问题 ①，2026-12-03）。
 * 审计称线上 2 篇样本原始 HTML 为 0 条 hreflang；复核审计自存文件后锁定
 * 为取样 artifact：成功取回的 art-gas.html（100,262 B）与 art-dec2.html
 * （128,366 B）均在 <head> 内含 11 条 <link rel="alternate" hrefLang>
 * （x-default + 10 语种），判 0 条的两份文件分别是 6,489 B 截断取数
 * （head 在 <script> 处被切断）与 17 B 的 "error code: 1102" 错误页。
 * 本测试锁定正确行为：generateMetadata 全部三个分支（通用有译文 /
 * 通用无译文 / TOP5 专题）均返回 alternates.languages 恰 11 条
 * （x-default + 10 LOCALES）且 canonical 自指；任一分支丢 languages
 * 即失败。生产代码无改动（无渲染 bug 可修）。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

// vi.mock 工厂会被提升到文件顶部，工厂内引用的顶层变量须用 vi.hoisted 定义。
const { LOCALES } = vi.hoisted(() => ({
  LOCALES: ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const,
}));

// next/navigation / next/link：页面组件才用，generateMetadata 不调；照 soft404 同款 mock。
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({ default: () => null }));

// app/[locale]/layout 会 import next/font 与 CSS，测试里只用常量与 asLocale（同款 mock）。
vi.mock("@/app/[locale]/layout", () => ({
  LOCALES,
  asLocale: (value: string) =>
    (LOCALES as readonly string[]).includes(value) ? value : "zh-CN",
  SITE_URL: "https://jb8.ai",
}));

// lib/i18n：只用 LOCALES；getDictionary  stub 成空词典（seoDict 走 fallback 标题）。
vi.mock("@/lib/i18n", () => ({
  LOCALES,
  getDictionary: async () => ({}),
}));

// lib/d1：测试环境无 Cloudflare 上下文，mock 成非空句柄。
vi.mock("@/lib/d1", () => ({
  getDb: () => ({}),
}));

const getArticleMock = vi.fn();
vi.mock("@/lib/cms-store", () => ({
  getPublishedCmsArticleBySlug: (...args: unknown[]) => getArticleMock(...args),
  getTop5ExtraFields: async () => null,
  getCmsPlatformCard: async () => null,
  faqOf: () => [],
  linksOf: () => [],
  keywordsOf: () => [],
}));

// 页面组件才用的模块：全部 stub，generateMetadata 不依赖它们。
vi.mock("@/components/Top5CasinosArticle", () => ({ default: () => null }));
vi.mock("@/components/AdSlot", () => ({ default: () => null }));
vi.mock("@/components/CmsArticleView", () => ({ default: () => null }));
vi.mock("@/app/[locale]/apps/PlatformCard", () => ({ default: () => null }));
vi.mock("@/lib/cms-articles", () => ({
  isRtlLocale: () => false,
  renderMarkdownToHtml: () => "",
}));
vi.mock("@/lib/cms-categories", () => ({
  channelLabel: () => "",
  getArticleChannels: () => [],
}));
vi.mock("@/lib/article-jsonld", () => ({ articleJsonLd: () => [] }));
vi.mock("@/lib/display-views", () => ({ seededDisplayClicks: () => 0 }));
vi.mock("@/app/api/_lib/display-overrides", () => ({
  applyPlatformDisplayOverrides: (x: unknown) => x,
}));

import { generateMetadata } from "@/app/[locale]/articles/[slug]/page";
import { TOP5_SLUG } from "@/lib/top5-casinos";

const EXPECTED_LANG_KEYS = ["x-default", ...LOCALES];

function assertHreflang(
  meta: Awaited<ReturnType<typeof generateMetadata>>,
  locale: string,
  slug: string,
) {
  const alternates = meta.alternates as
    | { canonical?: string; languages?: Record<string, string> }
    | undefined;
  expect(alternates).toBeDefined();
  expect(alternates?.canonical).toBe(`https://jb8.ai/${locale}/articles/${slug}`);
  const languages = alternates?.languages ?? {};
  expect(Object.keys(languages).sort()).toEqual([...EXPECTED_LANG_KEYS].sort());
  expect(languages["x-default"]).toBe(`https://jb8.ai/en/articles/${slug}`);
  for (const lang of LOCALES) {
    expect(languages[lang]).toBe(`https://jb8.ai/${lang}/articles/${slug}`);
  }
}

describe("文章页 generateMetadata 页内 hreflang", () => {
  beforeEach(() => {
    getArticleMock.mockReset();
  });

  it("通用分支有译文：11 条 hreflang + 自指 canonical", async () => {
    getArticleMock.mockResolvedValue({
      article: {
        id: "a1",
        slug: "gas-fee-guide-2026",
        featured_image: null,
        publish_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-02T00:00:00Z",
      },
      translation: {
        seo_title: "Gas 费指南",
        meta_description: "Gas 费说明",
        h1: "Gas 费指南",
        body_markdown: "# Gas\n正文",
      },
      fallbackLocale: null,
    });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "zh-CN", slug: "gas-fee-guide-2026" }),
    });
    expect(meta.title).toBe("Gas 费指南");
    assertHreflang(meta, "zh-CN", "gas-fee-guide-2026");
  });

  it("通用分支有译文：英文页同样 11 条（与请求语种无关）", async () => {
    getArticleMock.mockResolvedValue({
      article: {
        id: "a1",
        slug: "gas-fee-guide-2026",
        featured_image: null,
        publish_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-02T00:00:00Z",
      },
      translation: {
        seo_title: "Gas Fee Guide",
        meta_description: "Gas fee guide",
        h1: "Gas Fee Guide",
        body_markdown: "# Gas\nBody",
      },
      fallbackLocale: null,
    });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "gas-fee-guide-2026" }),
    });
    assertHreflang(meta, "en", "gas-fee-guide-2026");
  });

  it("通用分支无译文：fallback 标题仍带 11 条 hreflang", async () => {
    getArticleMock.mockResolvedValue({
      article: { id: "a2", slug: "some-untranslated" },
      translation: null,
      fallbackLocale: null,
    });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "zh-CN", slug: "some-untranslated" }),
    });
    expect(meta.title).toBe("文章 | JB8.ai");
    assertHreflang(meta, "zh-CN", "some-untranslated");
  });

  it("TOP5 专题分支有译文：11 条 hreflang 指向专题 slug", async () => {
    getArticleMock.mockResolvedValue({
      article: {
        id: "a3",
        slug: TOP5_SLUG,
        featured_image: null,
        publish_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-12-03T00:00:00Z",
        author: "JB8.ai 编辑部",
      },
      translation: {
        seo_title: "Top 5",
        meta_description: "Top 5 casinos",
        h1: "Top 5",
        body_markdown: "# Top 5\n正文",
      },
      fallbackLocale: null,
    });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "zh-CN", slug: TOP5_SLUG }),
    });
    assertHreflang(meta, "zh-CN", TOP5_SLUG);
  });

  it("TOP5 专题分支无译文（mock 兜底）：11 条 hreflang 不丢", async () => {
    getArticleMock.mockResolvedValue(null);
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: TOP5_SLUG }),
    });
    assertHreflang(meta, "en", TOP5_SLUG);
  });
});
