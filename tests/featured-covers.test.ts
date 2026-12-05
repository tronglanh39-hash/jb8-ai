/**
 * Top-5 专题封面多语言变体（featured-covers，黑金系）。
 * 覆盖：resolveTop5CoverImageUrl（自备清单单元测试）、
 * getFeaturedArticleCardsBySlugs（内存 D1 + 真实清单集成测试）。
 * 口径（用户 2026-12-04 10:01 选定黑金系）：主清单取 cover.{locale}.blackgold.png；
 * 黑金缺失回退紫系 cover.{locale}.png；再缺失回退原 featured_image；
 * zh-CN 亦用黑金（cover.zh-CN.blackgold.png 已出图，不再回退原封面）；
 * 非 Top-5 文章不动。
 * 注意：集成测试的 en/zh-CN 档依赖真实清单已合入对应条目——清单合入前
 * （设计出图未完工）会回退，属预期；清单合入后再跑全绿。
 * 不碰线上 D1、不部署。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getFeaturedArticleCardsBySlugs } from "@/lib/cms-store";
import {
  ARTICLE_INFOGRAPHIC_EN_MANIFEST,
  TOP5_COVER_MANIFEST,
  TOP5_COVER_MANIFEST_BLACKGOLD,
  resolveArticleInfographicUrl,
  resolveTop5CoverImageUrl,
} from "@/lib/featured-covers";
import { makeD1 } from "./fake-d1";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

/** 自备黑金清单（单元测试用，不依赖真实清单是否已合入）。 */
const TEST_MANIFEST: Record<string, Record<string, string>> = {
  "top-5-crypto-exchanges-2026": {
    "zh-CN": "/articles/top5-crypto-exchanges-2026/cover.zh-CN.blackgold.png",
    en: "/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png",
    ko: "/articles/top5-crypto-exchanges-2026/cover.ko.blackgold.png",
  },
  "top-5-asian-online-casinos-2026": {
    en: "/articles/top5-casinos-2026/cover.en.blackgold.png",
  },
};

/** 自备紫系回退清单（单元测试用，覆盖黑金缺失 → 紫系回退路径）。 */
const TEST_MANIFEST_PURPLE: Record<string, Record<string, string>> = {
  "top-5-crypto-exchanges-2026": {
    en: "/articles/top5-crypto-exchanges-2026/cover.en.png",
    ja: "/articles/top5-crypto-exchanges-2026/cover.ja.png",
  },
  "top-5-crypto-casinos-2026": {
    en: "/articles/top5-crypto-casinos-2026/cover.en.png",
  },
};

describe("resolveTop5CoverImageUrl（自备清单，黑金系）", () => {
  it("清单里有该语种黑金变体时取黑金路径", () => {
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "en",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png");
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "ko",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.ko.blackgold.png");
  });

  it("zh-CN 亦用黑金变体（不再回退原封面）", () => {
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "zh-CN",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.zh-CN.blackgold.png");
    // 该文章黑金清单里无 zh-CN → 回退紫系清单亦无 zh-CN → 回退原封面
    expect(
      resolveTop5CoverImageUrl(
        "top-5-asian-online-casinos-2026",
        "zh-CN",
        "/articles/top5-casinos-2026/cover.svg",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-casinos-2026/cover.svg");
  });

  it("黑金缺失时回退紫系变体", () => {
    // ja 不在黑金清单里，紫系清单里有 → 取紫系
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "ja",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.ja.png");
    // 该文章黑金清单里没有任何变体，紫系清单里有 en → 取紫系
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-casinos-2026",
        "en",
        "/articles/top5-crypto-casinos-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-casinos-2026/cover.en.png");
  });

  it("黑金与紫系均缺失时回退原封面", () => {
    // ja 两清单里都没有（紫系清单只有 en/ja——此处用 fr）→ 回退
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "fr",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.png");
    // 未传回退清单时（参省缺为空）黑金缺失直接回退原封面
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "ja",
        "/articles/top5-crypto-exchanges-2026/cover.png",
        TEST_MANIFEST,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.png");
  });

  it("非 Top-5 文章一律回退原封面（其他文章不动）", () => {
    expect(
      resolveTop5CoverImageUrl(
        "binance-review-2026",
        "en",
        "/articles/binance-review-2026/cover.png",
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBe("/articles/binance-review-2026/cover.png");
  });

  it("原封面为 null 时回退 null，不占位", () => {
    expect(
      resolveTop5CoverImageUrl(
        "top-5-crypto-exchanges-2026",
        "fr",
        null,
        TEST_MANIFEST,
        TEST_MANIFEST_PURPLE,
      ),
    ).toBeNull();
  });
});

describe("TOP5_COVER_MANIFEST_BLACKGOLD / TOP5_COVER_MANIFEST（真实清单完整性）", () => {
  it("黑金清单 30 条路径都对应磁盘上存在的文件（不存在的文件绝不进清单）", () => {
    let count = 0;
    for (const [slug, byLocale] of Object.entries(TOP5_COVER_MANIFEST_BLACKGOLD)) {
      for (const [locale, coverPath] of Object.entries(byLocale)) {
        count += 1;
        const diskPath = path.join(process.cwd(), "public", coverPath);
        expect(
          fs.existsSync(diskPath),
          `${slug} / ${locale} 黑金清单路径 ${coverPath} 磁盘上不存在`,
        ).toBe(true);
        expect(coverPath.endsWith(".blackgold.png")).toBe(true);
      }
    }
    expect(count).toBe(30);
  });

  it("黑金清单含 zh-CN（三篇各 10 语种），紫系清单不含 zh-CN", () => {
    for (const [slug, byLocale] of Object.entries(TOP5_COVER_MANIFEST_BLACKGOLD)) {
      expect(Object.keys(byLocale)).toHaveLength(10);
      expect(
        byLocale["zh-CN"],
        `${slug} 黑金清单应含 zh-CN`,
      ).toBe(`/articles/${slug === "top-5-asian-online-casinos-2026" ? "top5-casinos-2026" : slug === "top-5-crypto-exchanges-2026" ? "top5-crypto-exchanges-2026" : "top5-crypto-casinos-2026"}/cover.zh-CN.blackgold.png`);
    }
    for (const [slug, byLocale] of Object.entries(TOP5_COVER_MANIFEST)) {
      expect(Object.keys(byLocale)).toHaveLength(9);
      expect(byLocale["zh-CN"], `${slug} 紫系清单不应含 zh-CN`).toBeUndefined();
    }
  });

  it("紫系清单每条路径都对应磁盘上存在的文件", () => {
    let count = 0;
    for (const [slug, byLocale] of Object.entries(TOP5_COVER_MANIFEST)) {
      for (const [locale, coverPath] of Object.entries(byLocale)) {
        count += 1;
        const diskPath = path.join(process.cwd(), "public", coverPath);
        expect(
          fs.existsSync(diskPath),
          `${slug} / ${locale} 紫系清单路径 ${coverPath} 磁盘上不存在`,
        ).toBe(true);
      }
    }
    expect(count).toBe(27);
  });
});

/** 三篇 Top-5 + 一篇非 Top-5 对照文章（内存 D1）。 */
function seedTop5Db() {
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
  const rows: Array<[string, string, string, string, string]> = [
    [
      "t1",
      "top-5-asian-online-casinos-2026",
      "casino-review",
      "2026-11-28T01:40:25.000Z",
      "/articles/top5-casinos-2026/cover.svg",
    ],
    [
      "t2",
      "top-5-crypto-exchanges-2026",
      "cex-review",
      "2026-11-28T01:40:25.000Z",
      "/articles/top5-crypto-exchanges-2026/cover.png",
    ],
    [
      "t3",
      "top-5-crypto-casinos-2026",
      "casino-review",
      "2026-11-28T01:40:25.000Z",
      "/articles/top5-crypto-casinos-2026/cover.png",
    ],
    [
      "t4",
      "binance-review-2026",
      "cex-review",
      "2026-11-25T00:00:00.000Z",
      "/articles/binance-review-2026/cover.png",
    ],
  ];
  for (const [id, slug, category, publishAt, cover] of rows) {
    art.run(id, slug, category, "published", publishAt, cover);
    tr.run(id, "zh-CN", `${slug} zh-CN`, `摘要 ${slug}`, `${slug}（zh-CN）`, "正文");
    tr.run(id, "en", `${slug} en`, `Summary ${slug}`, `${slug} (en)`, "Body");
  }
  return makeD1(mem);
}

const TOP5_SLUGS = [
  "top-5-asian-online-casinos-2026",
  "top-5-crypto-exchanges-2026",
  "top-5-crypto-casinos-2026",
] as const;

describe("getFeaturedArticleCardsBySlugs（内存 D1 + 真实清单，黑金系）", () => {
  it("/en 首页三篇用 cover.en.blackgold.png（清单合入后）", async () => {
    const db = seedTop5Db();
    const cards = await getFeaturedArticleCardsBySlugs(db, "en", [...TOP5_SLUGS]);
    expect(cards.map((c) => c.slug)).toEqual([...TOP5_SLUGS]);
    expect(cards[0].imageUrl).toBe("/articles/top5-casinos-2026/cover.en.blackgold.png");
    expect(cards[1].imageUrl).toBe(
      "/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png",
    );
    expect(cards[2].imageUrl).toBe(
      "/articles/top5-crypto-casinos-2026/cover.en.blackgold.png",
    );
  });

  it("/zh-CN 首页三篇用 cover.zh-CN.blackgold.png（不再回退原封面）", async () => {
    const db = seedTop5Db();
    const cards = await getFeaturedArticleCardsBySlugs(db, "zh-CN", [...TOP5_SLUGS]);
    expect(cards.map((c) => c.slug)).toEqual([...TOP5_SLUGS]);
    expect(cards[0].imageUrl).toBe("/articles/top5-casinos-2026/cover.zh-CN.blackgold.png");
    expect(cards[1].imageUrl).toBe(
      "/articles/top5-crypto-exchanges-2026/cover.zh-CN.blackgold.png",
    );
    expect(cards[2].imageUrl).toBe(
      "/articles/top5-crypto-casinos-2026/cover.zh-CN.blackgold.png",
    );
  });

  it("非 Top-5 文章不受清单影响（en 也用原封面）", async () => {
    const db = seedTop5Db();
    const cards = await getFeaturedArticleCardsBySlugs(db, "en", ["binance-review-2026"]);
    expect(cards).toHaveLength(1);
    expect(cards[0].imageUrl).toBe("/articles/binance-review-2026/cover.png");
  });
});

/** 自备英文信息图清单（单元测试用，不依赖真实清单是否已合入）。 */
const TEST_EN_MANIFEST: Record<string, string> = {
  "bingx-review-2026": "/article-images/bingx-review-2026.en.svg",
  "binance-review-2026": "/article-images/binance-review-2026.en.svg",
};

describe("resolveArticleInfographicUrl（评测文章信息图英文版，article-covers-en）", () => {
  it("非中文语种 + 清单内 slug + SVG → 英文版", () => {
    for (const locale of ["en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      expect(
        resolveArticleInfographicUrl(
          "bingx-review-2026",
          locale,
          "/article-images/bingx-review-2026.svg",
          TEST_EN_MANIFEST,
        ),
      ).toBe("/article-images/bingx-review-2026.en.svg");
    }
  });

  it("中文语种恒用原中文图（zh-CN 与 zh-TW 均不走英文版）", () => {
    for (const locale of ["zh-CN", "zh-TW"]) {
      expect(
        resolveArticleInfographicUrl(
          "bingx-review-2026",
          locale,
          "/article-images/bingx-review-2026.svg",
          TEST_EN_MANIFEST,
        ),
      ).toBe("/article-images/bingx-review-2026.svg");
    }
  });

  it("清单外 slug 回退原图（未生成英文版，如 dydx-review-2026）", () => {
    expect(
      resolveArticleInfographicUrl(
        "dydx-review-2026",
        "en",
        "/article-images/dydx-review-2026.svg",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/article-images/dydx-review-2026.svg");
  });

  it("非 SVG 图片原样返回（Top-5 封面 PNG、其他文章 R2 上传图不受影响）", () => {
    expect(
      resolveArticleInfographicUrl(
        "bingx-review-2026",
        "en",
        "/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png");
    // 其他文章的 R2 上传图（非十二月大事记 slug）原样返回
    expect(
      resolveArticleInfographicUrl(
        "some-other-article-2026",
        "en",
        "/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.png",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.png");
  });

  it("原图为 null 时返回 null，不占位", () => {
    expect(
      resolveArticleInfographicUrl("bingx-review-2026", "en", null, TEST_EN_MANIFEST),
    ).toBeNull();
  });
});

describe("resolveArticleInfographicUrl（十二月大事记时间线图英文版，december-cover-en）", () => {
  const ZH_URL =
    "/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.png";
  const EN_URL =
    "/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.en.png";

  it("非中文语种 + 十二月大事记 slug + 成对中文 URL → 英文版 URL（同 hex 加 .en）", () => {
    for (const locale of ["en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      expect(
        resolveArticleInfographicUrl(
          "december-events-article-2026",
          locale,
          ZH_URL,
          TEST_EN_MANIFEST,
        ),
      ).toBe(EN_URL);
    }
  });

  it("中文语种恒用原中文图（zh-CN 与 zh-TW 均不走英文版）", () => {
    for (const locale of ["zh-CN", "zh-TW"]) {
      expect(
        resolveArticleInfographicUrl(
          "december-events-article-2026",
          locale,
          ZH_URL,
          TEST_EN_MANIFEST,
        ),
      ).toBe(ZH_URL);
    }
  });

  it("已是英文版 URL 时原样返回（幂等，不叠加 .en）", () => {
    expect(
      resolveArticleInfographicUrl(
        "december-events-article-2026",
        "en",
        EN_URL,
        TEST_EN_MANIFEST,
      ),
    ).toBe(EN_URL);
  });

  it("非成对键形原样返回（hex 不足 32 位、非 2026/12 路径、非 .png）", () => {
    expect(
      resolveArticleInfographicUrl(
        "december-events-article-2026",
        "en",
        "/api/uploads/file/uploads/article/2026/12/abc123.png",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/api/uploads/file/uploads/article/2026/12/abc123.png");
    expect(
      resolveArticleInfographicUrl(
        "december-events-article-2026",
        "en",
        "/api/uploads/file/uploads/article/2026/11/1c7bb98de43c5fa79b1c5637d66e67c1.png",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/api/uploads/file/uploads/article/2026/11/1c7bb98de43c5fa79b1c5637d66e67c1.png");
    expect(
      resolveArticleInfographicUrl(
        "december-events-article-2026",
        "en",
        "/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.jpg",
        TEST_EN_MANIFEST,
      ),
    ).toBe("/api/uploads/file/uploads/article/2026/12/1c7bb98de43c5fa79b1c5637d66e67c1.jpg");
  });

  it("原图为 null 时返回 null，不占位", () => {
    expect(
      resolveArticleInfographicUrl("december-events-article-2026", "en", null, TEST_EN_MANIFEST),
    ).toBeNull();
  });
});

describe("ARTICLE_INFOGRAPHIC_EN_MANIFEST（真实清单完整性）", () => {
  it("91 条路径都对应磁盘上存在的 .en.svg 文件（不存在的文件绝不进清单）", () => {
    const entries = Object.entries(ARTICLE_INFOGRAPHIC_EN_MANIFEST);
    expect(entries.length).toBe(91);
    for (const [slug, enPath] of entries) {
      expect(enPath, `${slug} 清单路径应为 /article-images/{slug}.en.svg`).toBe(
        `/article-images/${slug}.en.svg`,
      );
      const diskPath = path.join(process.cwd(), "public", enPath);
      expect(fs.existsSync(diskPath), `${slug} 英文图 ${enPath} 磁盘上不存在`).toBe(true);
    }
  });

  it("跳过项 dydx-review-2026 不在清单里（数据无法核实，不编造）", () => {
    expect(ARTICLE_INFOGRAPHIC_EN_MANIFEST["dydx-review-2026"]).toBeUndefined();
  });

  it("全部英文图为有效 SVG、1200×675、无汉字残留", () => {
    const CJK = /[\u2e80-\u9fff]/;
    for (const [slug, enPath] of Object.entries(ARTICLE_INFOGRAPHIC_EN_MANIFEST)) {
      const diskPath = path.join(process.cwd(), "public", enPath);
      const svg = fs.readFileSync(diskPath, "utf8");
      expect(svg, `${slug} 英文图含汉字残留`).not.toMatch(CJK);
      expect(svg, `${slug} 英文图应为 1200×675`).toContain('width="1200"');
      expect(svg, `${slug} 英文图应为 1200×675`).toContain('height="675"');
      expect(svg.startsWith("<svg"), `${slug} 英文图应以 <svg 开头`).toBe(true);
    }
  });
});
