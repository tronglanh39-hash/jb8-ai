/**
 * 专题 CMS 正文分段九语言回归（集成测试组 2026-11-28）。
 * 真实导入实测发现：正文首行 `# 标题` 会再产一个 <h1>（九语言全中）、
 * zh-CN 首行 `>` 渲染成孤立段落、非中文 7 语言的比较/趋势/参考/免责
 * 章节因只认中文关键词被误并入 MK 章节。本文件用九语言实稿锁定修复。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { renderMarkdownToHtml } from "@/lib/cms-articles";
import { resolveTop5Content, splitBodyByBrands, TOP5_BRAND_KEYS } from "@/lib/top5-casinos";

const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"] as const;
const loadDraft = (locale: string) => {
  const name = locale === "zh-CN" ? "top5-asian-casinos-2026.json" : `top5-asian-casinos-2026.${locale}.json`;
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/drafts", name), "utf8")) as Record<string, unknown>;
};

describe("splitBodyByBrands 九语言实稿", () => {
  it.each(LOCALES)("每语言：五家齐全，改写新稿无比较/趋势/参考/免责节，导语无 H1 与杂质", (locale) => {
    const d = loadDraft(locale);
    const split = splitBodyByBrands(String(d.body_markdown));
    expect(Object.keys(split.perBrand).sort()).toEqual([...TOP5_BRAND_KEYS].sort());
    expect(split.comparison, `${locale} comparison`).toBe("");
    expect(split.trends, `${locale} trends`).toBe("");
    expect(split.sources, `${locale} sources`).toBe("");
    expect(split.disclaimer, `${locale} disclaimer`).toBe("");
    expect(split.intro.length, `${locale} intro`).toBeGreaterThan(100);
    // 导语不再含一级标题行与空引用行
    expect(split.intro.split("\n").some((l) => /^#\s/.test(l.trim())), `${locale} intro H1`).toBe(false);
    expect(split.intro.split("\n").some((l) => l.trim() === ">"), `${locale} intro >`).toBe(false);
    // 各段渲染后均无 <h1>（页面 H1 唯一由组件保证）
    for (const part of [split.intro, ...Object.values(split.perBrand)]) {
      expect(renderMarkdownToHtml(part).includes("<h1"), `${locale} part h1`).toBe(false);
    }
    // MK 章节不再吞入比较/趋势/参考/免责（误并入的标志：含比较表头或趋势标题）
    const mk = split.perBrand.mk ?? "";
    expect(mk.includes("Five-brand comparison") || mk.includes("五家横向比较") || mk.includes("مقارنة أفقية"), `${locale} mk 吞比较`).toBe(false);
  });

  it.each(LOCALES)("resolveTop5Content 每语言：CMS 正文覆盖 mock，改写新稿比较/趋势/来源/免责/FAQ 均为空", (locale) => {
    const d = loadDraft(locale);
    const resolved = resolveTop5Content({
      locale,
      cmsSeo: { title: String(d.seo_title), description: String(d.meta_description), keywords: d.keywords as string[] },
      cmsBody: String(d.body_markdown),
      cmsFaq: d.faq as Array<{ q: string; a: string }>,
      extra: {
        // 真实官网链接；mk 为用户确认的 mkusdt.com
        brand_links: { m88: "https://m88.io", bk8: "https://bk8.io", fun88: "https://global.fun88.com", pinnacle: "https://pinnacle.com", mk: "https://mkusdt.com" },
        related_slugs: [],
        update_log: [],
        subtitle: String(d.subtitle ?? ""),
        sponsor_images: [],
      },
    });
    expect(resolved.bodyFallback, locale).toBe(false);
    expect(resolved.comparisonMarkdown, locale).toBe("");
    expect(resolved.trends, locale).toBe("");
    expect(resolved.sourcesMarkdown, locale).toBe("");
    expect(resolved.disclaimerMarkdown, locale).toBe("");
    expect(resolved.faq, locale).toHaveLength(0);
    expect(renderMarkdownToHtml(resolved.intro).includes("<h1"), `${locale} intro h1`).toBe(false);
    expect(renderMarkdownToHtml(resolved.intro).includes("<p>&gt;</p>"), `${locale} intro >`).toBe(false);
  });
});
