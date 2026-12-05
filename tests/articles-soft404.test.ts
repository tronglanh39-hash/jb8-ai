/**
 * 文章详情软 404 回归测试（2026-12-03 文章软 404 修复）。
 * 根因：app/[locale]/articles/loading.tsx 把详情页包进 Suspense 边界，
 * 文档先以 HTTP 200 流出骨架屏，页内 notFound() 只能经 flight 载荷送达
 * 404 界面、改不了已发出的状态码；且按 Next 文档父级 loading.js 会把
 * 嵌套的 layout.js 也包进 Suspense，所以只在 [slug] 加 layout 是不够
 * 的——本次同时删掉了父级 loading.tsx，列表骨架改由列表页内
 * <Suspense> 提供，[slug] 路由上不再有 loading 边界，布局的
 * notFound() 在流式输出开始前生效、返回真 HTTP 404。真实 HTTP 状态
 * 由 cf:preview 实测（本地无 D1，preview 只能验 404 侧；已知文章仍
 * 渲染由生产实测复核）。
 * 判定口径与 page.tsx 逐项一致（tests/platform-soft404.test.ts 同款
 * mock 模式；专题页生产分支用 NODE_ENV=production 动态重导入覆盖）。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

// next/navigation：notFound 抛错供断言（tests/i18n-c-community.test.ts:44 同款）。
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// app/[locale]/layout 会 import rtl.css，测试里只用 asLocale（同款 mock）。
vi.mock("@/app/[locale]/layout", () => ({
  asLocale: (value: string) =>
    ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"].includes(value)
      ? value
      : "zh-CN",
}));

const getArticleMock = vi.fn();
vi.mock("@/lib/cms-store", () => ({
  getPublishedCmsArticleBySlug: (...args: unknown[]) => getArticleMock(...args),
}));

// 布局经 getDb() 取库；测试环境无 Cloudflare 上下文，mock 成非空句柄。
vi.mock("@/lib/d1", () => ({
  getDb: () => ({}),
}));

vi.mock("@/lib/top5-casinos", () => ({
  TOP5_SLUG: "top-5-asian-online-casinos-2026",
}));

import ArticleSlugLayout from "@/app/[locale]/articles/[slug]/layout";

const TOP5 = "top-5-asian-online-casinos-2026";

describe("articles [slug] layout 404", () => {
  beforeEach(() => {
    getArticleMock.mockReset();
  });

  it("未知 slug 调 notFound，不渲染 children", async () => {
    getArticleMock.mockResolvedValue(null);
    await expect(
      ArticleSlugLayout({
        children: "CHILDREN",
        params: Promise.resolve({ locale: "zh-CN", slug: "top5-casinos-2026" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getArticleMock).toHaveBeenCalledWith({}, "top5-casinos-2026", "zh-CN");
  });

  it("查库抛错按不存在处理，调 notFound", async () => {
    getArticleMock.mockRejectedValue(new Error("D1 down"));
    await expect(
      ArticleSlugLayout({
        children: "CHILDREN",
        params: Promise.resolve({ locale: "en", slug: "zzz-nope-slug" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("已知 slug 原样渲染 children", async () => {
    getArticleMock.mockResolvedValue({
      article: { slug: "bingx-review-2026" },
      translation: { h1: "BingX" },
      fallbackLocale: null,
    });
    const out = (await ArticleSlugLayout({
      children: "CHILDREN",
      params: Promise.resolve({ locale: "en", slug: "bingx-review-2026" }),
    })) as unknown as { props: { children: unknown } };
    expect(out.props.children).toBe("CHILDREN");
    expect(getArticleMock).toHaveBeenCalledWith({}, "bingx-review-2026", "en");
  });

  it("已发布但无翻译的通用文章不拦截（page 渲染内容待发布占位）", async () => {
    getArticleMock.mockResolvedValue({
      article: { slug: "some-untranslated" },
      translation: null,
      fallbackLocale: null,
    });
    const out = (await ArticleSlugLayout({
      children: "CHILDREN",
      params: Promise.resolve({ locale: "zh-CN", slug: "some-untranslated" }),
    })) as unknown as { props: { children: unknown } };
    expect(out.props.children).toBe("CHILDREN");
  });

  it("非生产环境专题页不拦截（mock 兜底渲染）", async () => {
    getArticleMock.mockResolvedValue(null);
    const out = (await ArticleSlugLayout({
      children: "CHILDREN",
      params: Promise.resolve({ locale: "zh-CN", slug: TOP5 }),
    })) as unknown as { props: { children: unknown } };
    expect(out.props.children).toBe("CHILDREN");
  });
});

describe("articles [slug] layout 404（生产环境专题页）", () => {
  async function loadProdLayout() {
    const prev = process.env.NODE_ENV;
    // process.env.NODE_ENV 在类型上只读，经 Record 中转赋值（vitest 运行期可写）。
    const env = process.env as Record<string, string | undefined>;
    env.NODE_ENV = "production";
    vi.resetModules();
    const mod = await import("@/app/[locale]/articles/[slug]/layout");
    return { ProdLayout: mod.default as typeof ArticleSlugLayout, restore: () => {
      env.NODE_ENV = prev;
      vi.resetModules();
    } };
  }

  it("生产环境专题页无已发布翻译调 notFound", async () => {
    const { ProdLayout, restore } = await loadProdLayout();
    try {
      getArticleMock.mockReset();
      getArticleMock.mockResolvedValue(null);
      await expect(
        ProdLayout({
          children: "CHILDREN",
          params: Promise.resolve({ locale: "zh-CN", slug: TOP5 }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
      getArticleMock.mockResolvedValue({
        article: { slug: TOP5 },
        translation: null,
        fallbackLocale: null,
      });
      await expect(
        ProdLayout({
          children: "CHILDREN",
          params: Promise.resolve({ locale: "en", slug: TOP5 }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
    } finally {
      restore();
    }
  });

  it("生产环境专题页有翻译原样渲染 children", async () => {
    const { ProdLayout, restore } = await loadProdLayout();
    try {
      getArticleMock.mockReset();
      getArticleMock.mockResolvedValue({
        article: { slug: TOP5 },
        translation: { h1: "Top 5" },
        fallbackLocale: null,
      });
      const out = (await ProdLayout({
        children: "CHILDREN",
        params: Promise.resolve({ locale: "en", slug: TOP5 }),
      })) as unknown as { props: { children: unknown } };
      expect(out.props.children).toBe("CHILDREN");
    } finally {
      restore();
    }
  });
});
