/**
 * P2-2 首页文章展示：只展示已发布文章、同一篇文章只出现一次。
 * 覆盖：dedupeBySlug（同 slug 只留首次）、excludePostsMatchingArticles
 * （与文章同题的官方帖只留文章卡片）、getFeaturedArticleCards（内存 D1
 * 实测：只读 published 行、草稿与无翻译行不出现、publish_at 倒序、limit）、
 * 九语言词典新 key（home.featuredPrefix / home.viewAllArticles /
 * articleCategory 8 项）齐全、首页源码走列表渲染而非单篇硬编码。
 * 不碰线上 D1、不部署。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  dedupeBySlug,
  excludePostsMatchingArticles,
  getFeaturedArticleCards,
} from "@/lib/cms-store";
import { makeD1 } from "./fake-d1";
import { LOCALES } from "@/lib/i18n";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

function seedDb() {
  const mem = new DatabaseSync(":memory:");
  mem.exec(read("database/d1-schema.sql"));
  mem.exec(read("database/cms/migration-001-articles.sql"));
  mem.exec(read("database/migration-030-articles-merge.sql"));
  mem.exec(read("database/migration-038-cms-top5-feature-20261128.sql"));
  const art = mem.prepare(
    `INSERT INTO cms_articles (id, slug, category, status, publish_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const tr = mem.prepare(
    `INSERT INTO cms_article_translations
       (article_id, locale, seo_title, meta_description, h1, body_markdown, status)
     VALUES (?, ?, ?, ?, ?, ?, 'published')`,
  );
  // A：已发布（赌场评测），zh-CN + en 翻译均已发布
  art.run("a1", "top-5-asian-online-casinos-2026", "casino-review", "published", "2026-11-28T01:40:25.000Z");
  tr.run("a1", "zh-CN", "Top5 测评 zh-CN", "摘要 zh-CN", "2026年亚洲五大在线赌场（zh-CN）", "正文");
  tr.run("a1", "en", "Top5 Review en", "Summary en", "Top 5 Asian Online Casinos (en)", "Body");
  // B：已发布（教程），只有 en 翻译——zh-CN 请求应回退 en 翻译
  art.run("a2", "how-to-verify-a-casino", "tutorial", "published", "2026-11-27T00:00:00.000Z");
  tr.run("a2", "en", "How to Verify en", "Summary B", "How to Verify a Casino (en)", "Body");
  // C：草稿——即使翻译已发布也不得出现
  art.run("a3", "draft-top5-casinos", "casino-review", "draft", "2026-11-29T00:00:00.000Z");
  tr.run("a3", "zh-CN", "草稿标题", "草稿摘要", "草稿 Top5（zh-CN）", "正文");
  // D：已发布但无任何翻译行——无标题，不得用 slug 充数
  art.run("a4", "no-translation-article", "news", "published", "2026-11-26T00:00:00.000Z");
  return makeD1(mem);
}

describe("dedupeBySlug", () => {
  it("同 slug 只留首次出现，顺序不变", () => {
    const items = [
      { slug: "a", title: "A1" },
      { slug: "b", title: "B" },
      { slug: "a", title: "A2" },
      { slug: "c", title: "C" },
      { slug: "b", title: "B2" },
    ];
    expect(dedupeBySlug(items)).toEqual([
      { slug: "a", title: "A1" },
      { slug: "b", title: "B" },
      { slug: "c", title: "C" },
    ]);
  });

  it("空 slug 行丢弃", () => {
    expect(dedupeBySlug([{ slug: "", title: "x" }, { slug: "a", title: "A" }])).toEqual([
      { slug: "a", title: "A" },
    ]);
  });
});

describe("excludePostsMatchingArticles", () => {
  it("与文章同题的官方帖只留文章卡片（大小写/空白不敏感），其余帖保留", () => {
    const posts = [
      { id: "p1", title: "2026年亚洲五大在线赌场（zh-CN）" },
      { id: "p2", title: "防骗公告：JB8.ai 绝不会索要助记词" },
      { id: "p3", title: "  top 5 asian online casinos (en) " },
    ];
    const articles = [
      { title: "2026年亚洲五大在线赌场（zh-CN）" },
      { title: "Top 5 Asian Online Casinos (en)" },
    ];
    expect(excludePostsMatchingArticles(posts, articles)).toEqual([
      { id: "p2", title: "防骗公告：JB8.ai 绝不会索要助记词" },
    ]);
  });

  it("无文章时原样返回", () => {
    const posts = [{ id: "p1", title: "A" }];
    expect(excludePostsMatchingArticles(posts, [])).toEqual(posts);
  });
});

describe("getFeaturedArticleCards（内存 D1）", () => {
  it("只返回已发布且有标题的文章，publish_at 倒序，草稿与无翻译行不出现", async () => {
    const db = seedDb();
    const cards = await getFeaturedArticleCards(db, "zh-CN", 4);
    expect(cards.map((c) => c.slug)).toEqual([
      "top-5-asian-online-casinos-2026",
      "how-to-verify-a-casino",
    ]);
    expect(cards[0]).toMatchObject({
      title: "2026年亚洲五大在线赌场（zh-CN）",
      summary: "摘要 zh-CN",
      date: "2026-11-28",
      category: "casino-review",
    });
    // B 只有 en 翻译：zh-CN 请求回退 en 标题，不丢文章
    expect(cards[1].title).toBe("How to Verify a Casino (en)");
    expect(cards[1].category).toBe("tutorial");
  });

  it("limit 生效；en 请求取 en 标题", async () => {
    const db = seedDb();
    expect((await getFeaturedArticleCards(db, "zh-CN", 1)).map((c) => c.slug)).toEqual([
      "top-5-asian-online-casinos-2026",
    ]);
    expect((await getFeaturedArticleCards(db, "en", 4))[0].title).toBe(
      "Top 5 Asian Online Casinos (en)",
    );
  });
});

describe("九语言词典：P2-2 新增 key 齐全", () => {
  it("home.featuredPrefix / home.viewAllArticles / articleCategory 10 项十语言一致且非空", () => {
    const expected = [
      "news",
      "cexReview",
      "dexReview",
      "casinoReview",
      "exchangeReview",
      "funWebReview",
      "platformReview",
      "tutorial",
      "communityFeature",
      "announcements",
    ];
    for (const locale of LOCALES) {
      const file = JSON.parse(read(`locales/${locale}.json`)) as Record<
        string,
        Record<string, string>
      >;
      expect(file.home.featuredPrefix, `${locale}.home.featuredPrefix`).toBeTruthy();
      expect(file.home.viewAllArticles, `${locale}.home.viewAllArticles`).toBeTruthy();
      expect(file.home.featuredArticleLabel, `${locale} 不应再有旧 key`).toBeUndefined();
      expect(Object.keys(file.articleCategory ?? {}).sort()).toEqual([...expected].sort());
      for (const key of expected) {
        expect(file.articleCategory[key], `${locale}.articleCategory.${key}`).toBeTruthy();
      }
    }
  });
});

describe("首页源码：文章列表渲染（非单篇硬编码）", () => {
  it("page.tsx 取已发布列表、按 slug 去重、渲染文章列表并给 /articles 入口", () => {
    const code = read("app/[locale]/(home)/page.tsx");
    expect(code).toContain("getFeaturedArticleCards");
    expect(code).toContain("const articles = dedupeBySlug(featuredArticles");
    expect(code).toContain("articles.map((a)");
    expect(code).toContain("excludePostsMatchingArticles(posts, articles)");
    expect(code).toContain("home.viewAllArticles");
    expect(code).toContain("`/${locale}/articles`");
    expect(code).not.toContain("getPublishedCmsArticleBySlug");
    expect(code).not.toContain("TOP5_SLUG");
  });
});
