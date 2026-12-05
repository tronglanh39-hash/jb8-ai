/**
 * articleJsonLd 作者字段（作者资料块下线，2026-12-03）：
 * author 为空或未传时 Article 不带 author 字段，不回退默认值；
 * author 非空时照常输出 Organization 作者。
 */
import { describe, expect, it } from "vitest";
import { articleJsonLd } from "@/lib/article-jsonld";

const base = {
  siteUrl: "https://jb8.ai",
  locale: "zh-CN",
  slug: "top-5-crypto-casinos-2026",
  seo: { title: "T", description: "D" },
  publishDate: "2026-11-30",
  modifiedDate: "2026-12-03",
};

describe("articleJsonLd 作者字段", () => {
  it("author 为空字符串时 Article 不带 author 字段", () => {
    const [article] = articleJsonLd({ ...base, author: "" });
    expect(article).not.toHaveProperty("author");
  });

  it("author 未传时 Article 不带 author 字段", () => {
    const [article] = articleJsonLd({ ...base });
    expect(article).not.toHaveProperty("author");
  });

  it("author 非空时 Article 带 Organization 作者", () => {
    const [article] = articleJsonLd({ ...base, author: "JB8.ai 内容运营组" });
    expect(article.author).toEqual({
      "@type": "Organization",
      name: "JB8.ai 内容运营组",
      url: "https://jb8.ai",
    });
  });
});
