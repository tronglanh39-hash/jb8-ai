/**
 * 专题《2026年亚洲五大在线赌场顶级品牌测评》前端实测（2026-11-28 专题轮）。
 * 覆盖：zh-CN SEO 给定准确值、九语言 hreflang、品牌链接走 brand_links_json
 * （BK8 已下线：品牌链接绝无 bk8 与 /platform/bk8）、结构化数据（Article +
 * BreadcrumbList；FAQPage 只在 FAQ 非空时输出）、赞助图片位（品牌节内
 * 大图 + 访问官网按钮，收尾段之前）、无资料卡/比较表/趋势/FAQ/参考资料节。
 * 五家章节无视觉模块/资料卡、CMS 字段解析与缺列回退、首页资讯精选含本文章。
 * 纯逻辑测试不碰线上 D1、不部署；getTop5ExtraFields 用内存 SQLite 替身验证。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import { DatabaseSync } from "node:sqlite";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

import { makeD1 } from "./fake-d1";
import {
  TOP5_COVER_IMAGE,
  TOP5_SEO_ZH_CN,
  TOP5_UI,
  getTop5MockContent,
  localizeTop5Author,
  parseBrandLinks,
  parseSponsorImages,
  parseStringArray,
  parseUpdateLog,
  resolveTop5Content,
  splitBodyByBrands,
  top5FallbackNotice,
  top5Hreflang,
  top5HomeCard,
  top5JsonLd,
  top5Seo,
  top5Ui,
} from "@/lib/top5-casinos";
import { getTop5ExtraFields } from "@/lib/cms-store";
import { LOCALES } from "@/lib/i18n";

describe("专题 SEO：zh-CN 给定准确值", () => {
  it("标题/描述/关键词与任务书给定值一字不差", () => {
    expect(TOP5_SEO_ZH_CN.title).toBe("2026年亚洲五大在线赌场评测：M88、FUN88、平博与MK体育");
    expect(TOP5_SEO_ZH_CN.description).toBe(
      "深入评测2026年亚洲五大在线娱乐品牌，分析M88、FUN88、平博与MK体育的品牌发展、体育赞助、支持地区、货币及市场趋势。",
    );
    expect([...TOP5_SEO_ZH_CN.keywords].join("、")).toBe(
      "2026年亚洲在线赌场、亚洲在线赌场评测、M88、FUN88、平博、Pinnacle、MK体育、阿拉维斯赞助、亚洲体育博彩",
    );
    const seo = top5Seo("zh-CN");
    expect(seo.title).toBe(TOP5_SEO_ZH_CN.title);
    expect(seo.description).toBe(TOP5_SEO_ZH_CN.description);
  });

  it("十语言 SEO 均有标题与描述，且不含 /platform/bk8", () => {
    for (const l of LOCALES) {
      const seo = top5Seo(l);
      expect(seo.title.length, l).toBeGreaterThan(10);
      expect(seo.description.length, l).toBeGreaterThan(20);
      expect(seo.keywords.length, l).toBeGreaterThanOrEqual(5);
      expect(JSON.stringify(seo), l).not.toContain("/platform/bk8");
    }
  });
});

describe("专题 hreflang 与首页卡片", () => {
  it("hreflang 覆盖十语言 + x-default（指向 /en），全部指向同一 slug", () => {
    const map = top5Hreflang("https://jb8.ai");
    expect(Object.keys(map).sort()).toEqual([...LOCALES, "x-default"].sort());
    for (const l of LOCALES) {
      expect(map[l]).toBe(`https://jb8.ai/${l}/articles/top-5-asian-online-casinos-2026`);
    }
    expect(map["x-default"]).toBe("https://jb8.ai/en/articles/top-5-asian-online-casinos-2026");
  });

  it("首页资讯精选卡片指向专题 slug，标题即 SEO 标题", () => {
    const card = top5HomeCard("zh-CN");
    expect(card.slug).toBe("top-5-asian-online-casinos-2026");
    expect(card.title).toBe(TOP5_SEO_ZH_CN.title);
    expect(card.summary.length).toBeGreaterThan(10);
    expect(top5HomeCard("en").title).toBe(top5Seo("en").title);
  });
});

describe("品牌链接：走 brand_links_json，BK8 已下线", () => {
  it("默认值：四家均为官网公开链接，无站内 /platform/ 链接，无 bk8 键", () => {
    const links = parseBrandLinks(null);
    expect(links).not.toHaveProperty("bk8");
    expect(links.m88).toBe("https://www.m88.io/");
    expect(links.fun88).toBe("https://global.fun88.com/");
    expect(links.pinnacle).toBe("https://www.pinnacle.com/");
    expect(links.mk).toBe("https://mkusdt.com/");
    for (const v of Object.values(links)) expect(v).not.toContain("/platform/");
  });

  it("拒绝 /platform/bk8：含 bk8 键的输入被忽略，/platform/bk8 值一律丢弃", () => {
    const links = parseBrandLinks(
      JSON.stringify({
        m88: "https://www.m88.io/",
        bk8: "https://bk8.io/",
        fun88: "https://global.fun88.com/",
        pinnacle: "https://www.pinnacle.com/",
        // mk 官网为用户确认的 mkusdt.com
        mk: "https://mkusdt.com/",
      }),
    );
    expect(links).not.toHaveProperty("bk8");
    expect(links.mk).toBe("https://mkusdt.com/");
    const internal = parseBrandLinks(JSON.stringify({ m88: "https://jb8.ai/zh-CN/platform/bk8" }));
    expect(internal.m88).toBe("https://www.m88.io/");
    expect(JSON.stringify(parseBrandLinks("not-json"))).not.toContain("/platform/bk8");
  });
});

describe("结构化数据", () => {
  it("新稿 FAQ 为空：JSON-LD 只有 Article + BreadcrumbList 两段，无 FAQPage", () => {
    const locale = "zh-CN";
    const mock = getTop5MockContent(locale);
    expect(mock.faq).toHaveLength(0);
    const ld = top5JsonLd({
      siteUrl: "https://jb8.ai",
      locale,
      seo: mock.seo,
      publishDate: mock.publishDate,
      modifiedDate: mock.modifiedDate,
      author: mock.author,
      faq: mock.faq,
    });
    expect(ld).toHaveLength(2);
    const [article, breadcrumb] = ld as Array<Record<string, unknown>>;
    expect(article["@type"]).toBe("Article");
    expect(article.headline).toBe(TOP5_SEO_ZH_CN.title);
    expect(article.datePublished).toBe("2026-11-28");
    expect(article.inLanguage).toBe("zh-CN");
    expect(JSON.stringify(article.image)).toContain(TOP5_COVER_IMAGE);
    expect(breadcrumb["@type"]).toBe("BreadcrumbList");
    const items = breadcrumb.itemListElement as Array<Record<string, unknown>>;
    expect(items).toHaveLength(3);
    expect(items[2].item).toBe("https://jb8.ai/zh-CN/articles/top-5-asian-online-casinos-2026");
    expect(JSON.stringify(ld)).not.toContain("FAQPage");
  });

  it("FAQ 非空时才输出 FAQPage 第三段，条数与传入 FAQ 一致", () => {
    const locale = "zh-CN";
    const mock = getTop5MockContent(locale);
    // 旧 TOP5_FAQ 死数据已删：此处用内联 FAQ 只测“FAQ 非空时输出 FAQPage”这一分支逻辑。
    const faq = [
      { q: "测试问题一", a: "测试答案一。" },
      { q: "测试问题二", a: "测试答案二。" },
      { q: "测试问题三", a: "测试答案三。" },
      { q: "测试问题四", a: "测试答案四。" },
      { q: "测试问题五", a: "测试答案五。" },
    ];
    const ld = top5JsonLd({
      siteUrl: "https://jb8.ai",
      locale,
      seo: mock.seo,
      publishDate: mock.publishDate,
      modifiedDate: mock.modifiedDate,
      author: mock.author,
      faq,
    });
    expect(ld).toHaveLength(3);
    const faqPage = ld[2] as Record<string, unknown>;
    expect(faqPage["@type"]).toBe("FAQPage");
    const questions = faqPage.mainEntity as Array<Record<string, unknown>>;
    expect(questions).toHaveLength(5);
    for (const q of questions) {
      expect(q["@type"]).toBe("Question");
      expect(typeof q.name).toBe("string");
      expect((q.acceptedAnswer as Record<string, unknown>)["@type"]).toBe("Answer");
    }
  });
});

describe("专题内容结构", () => {
  it("四家章节无视觉模块：无 visual/tagline/highlight 字段，每家只剩正文", () => {
    const mock = getTop5MockContent("zh-CN");
    expect(mock.brands.map((b) => b.key)).toEqual(["m88", "fun88", "pinnacle", "mk"]);
    for (const b of mock.brands) {
      expect(b, b.key).not.toHaveProperty("visual");
      expect(b, b.key).not.toHaveProperty("tagline");
      expect(b, b.key).not.toHaveProperty("highlight");
      expect(b.facts.length).toBeGreaterThanOrEqual(5);
      expect(b.bodyMarkdown.length).toBeGreaterThan(100);
      expect(b.caution, b.key).toBe(""); // 新稿无资料卡口径提示：caution 不再渲染，留空
      expect(b.sources.length, b.key).toBeGreaterThanOrEqual(2);
    }
  });

  it("九语言界面文案齐全；回退提示九语言齐全（FAQ 死数据已删，不再断言九语言 FAQ）", () => {
    for (const l of LOCALES) {
      const ui = top5Ui(l);
      for (const v of Object.values(ui)) expect(v.trim().length, l).toBeGreaterThan(0);
      expect(top5FallbackNotice(l, "en").length, l).toBeGreaterThan(5);
    }
  });

  it("面包屑与作者行九语言齐全：键齐全、非空、品牌名 JB8.ai 不变", () => {
    for (const l of LOCALES) {
      const ui = top5Ui(l);
      for (const k of ["breadcrumbArticles", "breadcrumbCasinoReview", "authorContentTeam", "authorEditorial", "updatedOn"] as const) {
        expect(ui[k].trim().length, `${l}.${k}`).toBeGreaterThan(0);
      }
      expect(ui.authorContentTeam, l).toContain("JB8.ai");
      expect(ui.authorEditorial, l).toContain("JB8.ai");
    }
    expect(top5Ui("en").breadcrumbArticles).toBe("Articles");
    expect(top5Ui("en").breadcrumbCasinoReview).toBe("Casino Reviews");
    expect(top5Ui("ar").breadcrumbArticles).toBe("المقالات");
    expect(top5Ui("ar").breadcrumbCasinoReview).toBe("مراجعات الكازينو");
    expect(top5Ui("zh-TW").authorContentTeam).toBe("JB8.ai 內容營運組");
    expect(top5Ui("ja").updatedOn).toBe("更新日");
  });

  it("作者本地化：两个已知中文作者值按语言映射，未知作者原样输出", () => {
    expect(localizeTop5Author("JB8.ai 内容运营组", "en")).toBe("JB8.ai Content Team");
    expect(localizeTop5Author("JB8.ai 内容运营组", "ar")).toBe("فريق محتوى JB8.ai");
    expect(localizeTop5Author("JB8.ai 编辑部", "en")).toBe("JB8.ai Editorial Team");
    expect(localizeTop5Author("JB8.ai 编辑部", "ar")).toBe("فريق تحرير JB8.ai");
    expect(localizeTop5Author("JB8.ai 编辑部", "zh-TW")).toBe("JB8.ai 編輯部");
    expect(localizeTop5Author("JB8.ai 内容运营组", "zh-CN")).toBe("JB8.ai 内容运营组");
    // 未知作者值不乱改；未知语言回退 en
    expect(localizeTop5Author("Tester", "en")).toBe("Tester");
    expect(localizeTop5Author("张三", "fr")).toBe("张三");
    expect(localizeTop5Author("JB8.ai 编辑部", "xx")).toBe("JB8.ai Editorial Team");
  });

  it("resolveTop5Content：CMS 作者“内容运营组”按语言本地化，mock 作者同样本地化", () => {
    const cms = resolveTop5Content({ locale: "en", author: "JB8.ai 内容运营组" });
    expect(cms.author).toBe("JB8.ai Content Team");
    const ar = resolveTop5Content({ locale: "ar", author: "JB8.ai 内容运营组" });
    expect(ar.author).toBe("فريق محتوى JB8.ai");
    const mockEn = getTop5MockContent("en");
    expect(mockEn.author).toBe("JB8.ai Editorial Team");
    const mockAr = resolveTop5Content({ locale: "ar" });
    expect(mockAr.author).toBe("فريق تحرير JB8.ai");
    // 未知作者经 resolve 仍原样
    expect(resolveTop5Content({ locale: "en", author: "Tester" }).author).toBe("Tester");
  });

  it("赞助图片：4 项齐全，站内路径、官方来源、license official，图注诚实（M88 合作已结束、Pinnacle 为公告横幅）", () => {
    const mock = getTop5MockContent("zh-CN");
    expect(mock.sponsorImages).toHaveLength(4);
    expect(mock.sponsorImages.map((s) => s.brand)).toEqual(["m88", "fun88", "pinnacle", "mk"]);
    for (const s of mock.sponsorImages) {
      expect(s.license_status).toBe("official");
      expect(s.image_url).toMatch(/^\/articles\/top5-casinos-2026\/\w+-sponsorship\.(png|jpg)$/);
      expect(s.source_url).toMatch(/^https:\/\//);
      expect(s.caption.length).toBeGreaterThan(5);
    }
    expect(mock.sponsorImages.find((s) => s.brand === "m88")?.caption).toContain("合作已结束");
    expect(mock.sponsorImages.find((s) => s.brand === "pinnacle")?.caption).toContain("非比赛实况照片");
    expect(mock.sponsorImages.find((s) => s.brand === "mk")?.caption).toContain("俱乐部级赞助");
    // 后台 license_status 口径 official/licensed/cc0/pending 与 lib/cms-articles 一致
    const parsed = parseSponsorImages(
      JSON.stringify([
        { brand: "m88", image_url: "/x.jpg", caption: "c", source_url: "https://example.com/", license_status: "official" },
      ]),
    );
    expect(parsed.find((p) => p.brand === "m88")?.license_status).toBe("official");
    expect(parsed.find((p) => p.brand === "fun88")?.license_status).toBe("official"); // 未提供的品牌回退 mock，mock 现为 official
  });
});

describe("CMS 正文分段与字段解析", () => {
  it("splitBodyByBrands 按 ## 品牌标题切分正文；已下线品牌章节整段丢弃、不并入上一品牌", () => {
    const md = "导语段落。\n\n## M88\n\nM88 正文。\n\n## BK8\n\nBK8 正文。\n\n## 平博\n\nPinnacle 正文。";
    const split = splitBodyByBrands(md);
    expect(split.perBrand.m88).toContain("M88 正文");
    expect(split.perBrand.m88).not.toContain("BK8 正文");
    expect(split.perBrand).not.toHaveProperty("bk8");
    expect(split.perBrand.pinnacle).toContain("Pinnacle 正文");
    expect(split.intro).toContain("导语段落");
  });

  it("splitBodyByBrands 适配正式主稿结构：### 资料卡为续写，横评/趋势/来源/免责另行捕获，FAQ 不并入导语", () => {
    const md = [
      "## 导语",
      "",
      "导语段落。",
      "",
      "## 五、MK体育：最年轻的面孔",
      "",
      "MK 正文第一段。",
      "",
      "### MK体育资料卡",
      "",
      "| 字段 | 内容 |",
      "|---|---|",
      "| 官方网站 | 官方资料待核实 |",
      "",
      "### 优势与不足",
      "",
      "优势段落。",
      "",
      "## 五家横向比较",
      "",
      "| 品牌 | 合作 |",
      "|---|---|",
      "| M88 | LaLiga |",
      "",
      "## 2026 年行业趋势分析",
      "",
      "趋势段落。",
      "",
      "## 常见问题（FAQ）",
      "",
      "### 问题？",
      "",
      "答案。",
      "",
      "## 参考资料",
      "",
      "- [来源](https://example.com/)",
      "",
      "## 免责声明",
      "",
      "免责段落。",
    ].join("\n");
    const split = splitBodyByBrands(md);
    expect(split.perBrand.mk).toContain("MK 正文第一段");
    expect(split.perBrand.mk).toContain("MK体育资料卡");
    expect(split.perBrand.mk).toContain("| 官方网站 | 官方资料待核实 |");
    expect(split.perBrand.mk).toContain("优势段落");
    expect(split.intro).toContain("导语段落");
    expect(split.intro).not.toContain("五家横向比较");
    expect(split.intro).not.toContain("常见问题");
    expect(split.comparison).toContain("| M88 | LaLiga |");
    expect(split.trends).toContain("趋势段落");
    expect(split.sources).toContain("https://example.com/");
    expect(split.disclaimer).toContain("免责段落");
  });

  it("renderMarkdownToHtml 支持表格与分隔线（主稿资料卡与横评表）", async () => {
    const { renderMarkdownToHtml } = await import("@/lib/cms-articles");
    const html = renderMarkdownToHtml("| 字段 | 内容 |\n|---|---|\n| 官方网站 | [官网](https://www.m88.io/) |\n\n---\n\n段落。");
    expect(html).toContain("<table");
    expect(html).toContain("<th>字段</th>");
    expect(html).toContain("<td>官方网站</td>");
    expect(html).toContain('<a href="https://www.m88.io/">官网</a>');
    expect(html).toContain("<hr>");
    expect(html).not.toContain("| 字段 |");
  });

  it("相关文章去重由解析层容错；更新记录空值返回空数组（不补首发记录）", () => {
    expect(parseStringArray(JSON.stringify(["a", "b"]))).toEqual(["a", "b"]);
    expect(parseStringArray("bad")).toEqual([]);
    expect(parseUpdateLog(null)).toEqual([]);
    expect(parseUpdateLog("")).toEqual([]);
    expect(parseUpdateLog("bad")).toEqual([]);
    expect(parseUpdateLog("[]")).toEqual([]);
    expect(parseUpdateLog("{}")).toEqual([]);
    const custom = parseUpdateLog(JSON.stringify([{ date: "2026-11-29", note: "更新" }]));
    expect(custom[0]).toEqual({ date: "2026-11-29", note: "更新" });
  });

  it("CMS 覆盖 mock：SEO 与正文分段优先用 CMS，缺失项回退 mock", () => {
    const resolved = resolveTop5Content({
      locale: "zh-CN",
      cmsSeo: { title: "CMS 标题", description: "CMS 描述", keywords: ["CMS"] },
      cmsBody: "## M88\n\nCMS 的 M88 正文。",
      cmsFaq: [{ q: "CMS 问", a: "CMS 答" }],
      extra: {
        brand_links: parseBrandLinks(JSON.stringify({ m88: "https://www.m88.io/" })),
        related_slugs: [],
        update_log: parseUpdateLog(null),
        subtitle: "CMS 副标题",
        sponsor_images: parseSponsorImages(null),
      },
    });
    expect(resolved.seo.title).toBe("CMS 标题");
    expect(resolved.subtitle).toBe("CMS 副标题");
    expect(resolved.brands.find((b) => b.key === "m88")?.bodyMarkdown).toContain("CMS 的 M88 正文");
    expect(resolved.brands).toHaveLength(4);
    expect(resolved.brands.map((b) => b.key)).not.toContain("bk8");
    expect(resolved.faq).toEqual([{ q: "CMS 问", a: "CMS 答" }]);
  });
});

describe("真实主稿集成（docs/drafts/top5-asian-casinos-2026*.json）", () => {
  it("zh-CN 主稿（下线前旧稿）：四家正文可分段，BK8 章节被丢弃，无横评/趋势/来源/免责/FAQ", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const draft = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "docs/drafts/top5-asian-casinos-2026.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(draft.slug).toBe("top-5-asian-online-casinos-2026");
    // 旧稿为 BK8 下线前版本：稿内 SEO 仍含 BK8，代码 SEO 已去掉 BK8（2026-12-02 下线）。
    expect(String(draft.seo_title)).toContain("BK8");
    expect(TOP5_SEO_ZH_CN.title).not.toContain("BK8");
    const resolved = resolveTop5Content({
      locale: "zh-CN",
      cmsSeo: {
        title: String(draft.seo_title),
        description: String(draft.meta_description),
        keywords: draft.keywords as string[],
      },
      cmsBody: String(draft.body_markdown),
      cmsFaq: draft.faq as Array<{ q: string; a: string }>,
      extra: {
        brand_links: parseBrandLinks(JSON.stringify((draft as { brand_links?: unknown }).brand_links ?? null)),
        related_slugs: [],
        update_log: parseUpdateLog(null),
        subtitle: String((draft as { subtitle?: unknown }).subtitle ?? ""),
        sponsor_images: parseSponsorImages(null),
      },
    });
    expect(resolved.faq).toHaveLength(0);
    expect(resolved.brands).toHaveLength(4);
    expect(resolved.brands.map((b) => b.key)).not.toContain("bk8");
    for (const key of ["m88", "fun88", "pinnacle", "mk"] as const) {
      const body = resolved.brands.find((b) => b.key === key)?.bodyMarkdown ?? "";
      expect(body.length, key).toBeGreaterThan(500);
      expect(body, key).not.toContain("资料卡");
    }
    expect(resolved.brands.find((b) => b.key === "mk")?.bodyMarkdown).toContain("阿拉维斯");
    expect(resolved.brands.find((b) => b.key === "mk")?.bodyMarkdown).toContain("MK TIYU NEWS");
    expect(resolved.comparisonMarkdown).toBe("");
    expect(resolved.trends).toBe("");
    expect(resolved.sourcesMarkdown).toBe("");
    expect(resolved.disclaimerMarkdown).toBe("");
    expect(resolved.intro).not.toContain("五家横向比较");
    expect(resolved.intro).not.toContain("常见问题");
  });

  it("zh-TW 译稿：品牌链接缺 mk 时回退用户确认的 MKusdt.com，BK8 键已移除", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const draft = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "docs/drafts/top5-asian-casinos-2026.zh-TW.json"), "utf8"),
    ) as Record<string, unknown>;
    const links = parseBrandLinks(JSON.stringify(draft.brand_links ?? null));
    expect(links).not.toHaveProperty("bk8");
    expect(links.m88).toBe("https://www.m88.io/");
    expect(links.mk).toBe("https://mkusdt.com/"); // mk 缺失时回退用户确认的官网
    expect(JSON.stringify(links)).not.toContain("sportsmk");
    expect(JSON.stringify(links)).not.toContain("/platform/");
    const resolved = resolveTop5Content({
      locale: "zh-TW",
      cmsSeo: {
        title: String(draft.seo_title),
        description: String(draft.meta_description),
        keywords: draft.keywords as string[],
      },
      cmsBody: String(draft.body_markdown),
      cmsFaq: draft.faq as Array<{ q: string; a: string }>,
      extra: {
        brand_links: links,
        related_slugs: [],
        update_log: parseUpdateLog(null),
        subtitle: String(draft.subtitle ?? ""),
        sponsor_images: parseSponsorImages(null),
      },
    });
    expect(resolved.faq).toHaveLength(0);
    expect(resolved.brands.every((b) => b.bodyMarkdown.length > 100)).toBe(true);
  });
});

describe("getTop5ExtraFields 缺列回退", () => {
  let testDb: DatabaseSync;
  beforeAll(() => {
    testDb = new DatabaseSync(":memory:");
  });

  it("旧库（未应用 migration-038）返回 null，不抛错", async () => {
    testDb.exec("DROP TABLE IF EXISTS cms_articles; DROP TABLE IF EXISTS cms_article_translations;");
    testDb.exec(
      "CREATE TABLE cms_articles (id TEXT PRIMARY KEY, slug TEXT, category TEXT, status TEXT);" +
        "CREATE TABLE cms_article_translations (article_id TEXT, locale TEXT, seo_title TEXT);",
    );
    testDb.exec("INSERT INTO cms_articles (id, slug, category, status) VALUES ('a1', 'top-5-asian-online-casinos-2026', 'casino-review', 'published');");
    const d1 = makeD1(testDb);
    await expect(getTop5ExtraFields(d1 as never, "a1", "zh-CN")).resolves.toBeNull();
  });

  it("新库（已应用 migration-038 列）读回品牌链接与副标题", async () => {
    testDb.exec("DROP TABLE IF EXISTS cms_articles; DROP TABLE IF EXISTS cms_article_translations;");
    testDb.exec(
      "CREATE TABLE cms_articles (id TEXT PRIMARY KEY, slug TEXT, brand_links_json TEXT, related_articles_json TEXT, update_log_json TEXT);" +
        "CREATE TABLE cms_article_translations (article_id TEXT, locale TEXT, subtitle TEXT, sponsor_images_json TEXT);",
    );
    testDb.exec(
      "INSERT INTO cms_articles (id, slug, brand_links_json, related_articles_json, update_log_json) VALUES ('a1', 'top-5-asian-online-casinos-2026', '{\"m88\":\"https://www.m88.io/\"}', '[]', '[]');",
    );
    testDb.exec(
      "INSERT INTO cms_article_translations (article_id, locale, subtitle, sponsor_images_json) VALUES ('a1', 'zh-CN', '副标题', '[]');",
    );
    const d1 = makeD1(testDb);
    const extra = await getTop5ExtraFields(d1 as never, "a1", "zh-CN");
    expect(extra?.brand_links_json).toContain("m88.io");
    expect(extra?.subtitle).toBe("副标题");
  });
});

describe("不可靠内部备注清理（2026-11-30）", () => {
  const BANNED = [
    "自称", "已失效", "说法不一", "待核实", "未核实", "即将更新", "请勿使用",
    "域名出售", "首发：五家", "五家赞助图片已于",
    "unverified", "defunct", "Conflicting sources", "Pending verification",
    "self-described official site",
  ];

  it("九语言 UI 字典不含内部备注词，且已删 status/imagePending/unverified 死 key", () => {
    for (const [locale, ui] of Object.entries(TOP5_UI)) {
      for (const key of ["statusVerified", "statusConflict", "statusPending", "imagePending", "imagePendingNote", "unverifiedLinkNote"]) {
        expect(ui, `${locale}.${key}`).not.toHaveProperty(key);
      }
      for (const [key, value] of Object.entries(ui)) {
        for (const word of BANNED) {
          expect(value, `${locale}.${key} 含 ${word}`).not.toContain(word);
        }
      }
    }
  });

  it("mock 九语言：更新记录为空、MK 官网链接为 MKusdt.com", () => {
    for (const locale of LOCALES) {
      const mock = getTop5MockContent(locale);
      expect(mock.updateLog, locale).toEqual([]);
      expect(mock.brandLinks.mk, locale).toBe("https://mkusdt.com/");
      for (const key of ["m88", "fun88", "pinnacle"] as const) {
        expect(mock.brandLinks[key], `${locale}.${key}`).toMatch(/^https:\/\//);
      }
    }
  });

  it("组件源码守卫：无官网备注、无死按钮、无图片备注文字", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const src = fs.readFileSync(path.join(process.cwd(), "components/Top5CasinosArticle.tsx"), "utf8");
    for (const word of ["unverifiedLinkNote", "imagePendingNote", "TOP5_MK_LINK_UNVERIFIED", "cursor-not-allowed", "自称", "已失效"]) {
      expect(src, `组件含 ${word}`).not.toContain(word);
    }
    expect(src).toContain("content.brandLinks[brand.key]");
    const lib = fs.readFileSync(path.join(process.cwd(), "lib/top5-casinos.ts"), "utf8");
    for (const word of ["首发：五家赞助图片", "sportsmk", "域名出售", "TOP5_MK_LINK_UNVERIFIED"]) {
      expect(lib, `lib 含 ${word}`).not.toContain(word);
    }
  });
});
