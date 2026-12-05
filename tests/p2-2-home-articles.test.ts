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
  getFeaturedArticleCardsBySlugs,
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
      // Top-5 文章走黑金清单（zh-CN 取 cover.zh-CN.blackgold.png，不再回退空 featured_image）
      imageUrl: "/articles/top5-casinos-2026/cover.zh-CN.blackgold.png",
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

describe("getFeaturedArticleCardsBySlugs（按 slug 直取，内存 D1）", () => {
  it("按 slug 直取老文章（倒序窗口外也能取到），顺序即传入顺序，草稿与无翻译行跳过", async () => {
    const db = seedB3Db();
    // 对照：倒序前 4 全是新文章，不含两篇老评测（生产 16 篇新评测同款情形）
    const recent = await getFeaturedArticleCards(db, "zh-CN", 4);
    expect(recent.map((c) => c.slug)).not.toContain("binance-review-2026");
    expect(recent.map((c) => c.slug)).not.toContain("okx-review-2026");
    const cards = await getFeaturedArticleCardsBySlugs(db, "zh-CN", [
      "binance-review-2026",
      "okx-review-2026",
      "bc-game-review-2026",
      "no-translation-review",
      "missing-slug",
    ]);
    expect(cards.map((c) => c.slug)).toEqual(["binance-review-2026", "okx-review-2026"]);
    expect(cards[0]).toMatchObject({
      title: "Binance 评测（zh-CN）",
      summary: "摘要 B1",
      date: "2026-11-25",
      category: "cex-review",
      // 封面来自 featured_image（2026-12-03 首页修复问题 4）
      imageUrl: "/articles/binance-review-2026/cover.png",
    });
    // okx 无封面（featured_image 为空串）→ null，不占位
    expect(cards[1].imageUrl).toBeNull();
  });

  it("重复 slug 只留一次；en 请求取 en 标题，zh-CN 唯一翻译的行跳过", async () => {
    const db = seedB3Db();
    const cards = await getFeaturedArticleCardsBySlugs(db, "en", [
      "binance-review-2026",
      "binance-review-2026",
      "okx-review-2026",
    ]);
    // okx 只有 zh-CN 翻译，en 不回退 zh-CN，故跳过
    expect(cards.map((c) => c.slug)).toEqual(["binance-review-2026"]);
    expect(cards[0].title).toBe("Binance Review (en)");
  });

  it("空列表返回空数组", async () => {
    const db = seedB3Db();
    expect(await getFeaturedArticleCardsBySlugs(db, "zh-CN", [])).toEqual([]);
  });
});

/** 按 slug 直取专用种子库：老评测（2026-11-25）+ 5 篇新文章（2026-12-02）。
 * 注：2026-12-03 起这 3 篇评测不再属于静态置顶集（STATIC_FEATURED_ARTICLE_SLUGS
 * 只剩 3 篇 top-5），此处只测按 slug 直取函数本身的行为，与置顶集无关。 */
function seedB3Db() {
  const mem = new DatabaseSync(":memory:");
  mem.exec(read("database/d1-schema.sql"));
  mem.exec(read("database/cms/migration-001-articles.sql"));
  mem.exec(read("database/migration-030-articles-merge.sql"));
  mem.exec(read("database/migration-038-cms-top5-feature-20261128.sql"));
  const art = mem.prepare(
    `INSERT INTO cms_articles (id, slug, category, status, publish_at, featured_image)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const tr = mem.prepare(
    `INSERT INTO cms_article_translations
       (article_id, locale, seo_title, meta_description, h1, body_markdown, status)
     VALUES (?, ?, ?, ?, ?, ?, 'published')`,
  );
  // 老评测（2026-11-25）：5 篇新文章把它们挤出倒序前 4 窗口
  art.run("b1", "binance-review-2026", "cex-review", "published", "2026-11-25T00:00:00.000Z", "/articles/binance-review-2026/cover.png");
  tr.run("b1", "zh-CN", "Binance 评测 zh-CN", "摘要 B1", "Binance 评测（zh-CN）", "正文");
  tr.run("b1", "en", "Binance Review en", "Summary B1", "Binance Review (en)", "Body");
  art.run("b2", "okx-review-2026", "cex-review", "published", "2026-11-25T00:00:00.000Z", "");
  tr.run("b2", "zh-CN", "OKX 评测 zh-CN", "摘要 B2", "OKX 评测（zh-CN）", "正文");
  // 草稿评测：即使翻译已发布也不得出现
  art.run("b3", "bc-game-review-2026", "casino-review", "draft", "2026-11-25T00:00:00.000Z", "");
  tr.run("b3", "zh-CN", "BC.GAME 评测 zh-CN", "摘要 B3", "BC.GAME 评测（zh-CN）", "正文");
  // 已发布但无任何翻译行：不得用 slug 充数
  art.run("b4", "no-translation-review", "news", "published", "2026-11-25T00:00:00.000Z", "");
  // 5 篇新文章（2026-12-02）：把老评测挤出倒序窗口（生产 16 篇新评测同款情形）
  for (let n = 1; n <= 5; n++) {
    art.run(`n${n}`, `new-0${n}-review-2026`, "news", "published", "2026-12-02T00:00:00.000Z", "");
    tr.run(`n${n}`, "zh-CN", `最新文章 ${n} zh-CN`, `摘要 N${n}`, `最新文章 ${n}（zh-CN）`, "正文");
    tr.run(`n${n}`, "en", `New Review ${n} en`, `Summary N${n}`, `New Review ${n} (en)`, "Body");
  }
  return makeD1(mem);
}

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
    // 静态例外文章按 slug 直取并入（不受倒序窗口限制），
    // 仍走列表渲染，不单篇硬编码（故仍不得出现 getPublishedCmsArticleBySlug）。
    // 2026-12-03 起静态集只剩 3 篇 top-5，评测不再置顶、流入实时流。
    expect(code).toContain("getFeaturedArticleCardsBySlugs");
    expect(code).toContain("STATIC_FEATURED_ARTICLE_SLUGS");
    // 实时流（2026-12-01）：文章拆为静态例外（staticArticles）+ 实时流
    //（FeaturedLive / getLiveFeaturedItems）；去重与同题帖子排除仍在，
    // 只是作用在静态子集上（实时流的去重在 lib/featured-feed.ts 内做）。
    // 2026-12-02 前端 P1：map 回调多取下标 ai（末篇奇数时 lg:col-span-2），
    // 列表渲染本身未变——是测试旧了，不是页面改坏了。
    expect(code).toContain("const allArticles = dedupeBySlug(featuredArticles");
    expect(code).toContain("staticArticles.map((a, ai)");
    expect(code).toContain("excludePostsMatchingArticles(pinnedPosts, staticArticles)");
    expect(code).toContain("FeaturedLive");
    expect(code).toContain("getLiveFeaturedItems");
    expect(code).toContain("home.viewAllArticles");
    expect(code).toContain("`/${locale}/articles`");
    // 静态卡带封面（2026-12-03 首页修复问题 4）：imageUrl 来自 featured_image，
    // 标题上方 16/9 渲染，与 FeaturedLive 同款处理（lazy + onError 隐藏）。
    // 2026-12-03 P0 修复：封面 img 不得直接写在服务端 page.tsx 里（RSC 无法
    // 序列化 onError，整页落入错误边界），改走 client 组件 FeaturedArticleImage；
    // 16/9 与 lazy + onError 隐藏的断言改到该组件源码上。
    expect(code).toContain("a.imageUrl");
    expect(code).toContain("<FeaturedArticleImage src={a.imageUrl} />");
    const img = read("components/home/FeaturedArticleImage.tsx");
    expect(img).toContain("aspect-[16/9]");
    expect(img).toContain('loading="lazy"');
    expect(img).toContain("onError=");
    expect(code).not.toContain("getPublishedCmsArticleBySlug");
    expect(code).not.toContain("TOP5_SLUG");
  });
});
