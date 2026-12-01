/**
 * JB8.ai — SEO 共享 helper（P0-1，2026-11-30）。
 *
 * 根因：此前只有 app/[locale]/layout.tsx 的布局级 generateMetadata 输出
 * title / description / canonical，所有子页误继承同一份首页元数据
 * （canonical 全指 /en、标题描述全站相同）。本轮起布局不再输出
 * title / description / canonical（只留 favicon），每页自有
 * generateMetadata，全部经此处统一生成：
 * - canonical 永远自引用（去查询串：只由 path 拼出，不含 searchParams）；
 * - hreflang 9 条 + x-default（x-default 定为 /en，与 app/page.tsx 的
 *   语言回退一致）；href 路径与本页一致；
 * - openGraph + twitter summary_large_image 与 title/description 同值。
 *
 * 文案口径：site_texts 后台文案优先（`seo:<page>_title` /
 * `seo:<page>_description`，见 pickSeoCopy）、词典 fallback——与布局
 * 旧有的 home:hero_title / home:hero_subtitle 口径一致；site_texts
 * 当前为空库时全部走词典。
 * `<html lang="zh-CN">` 写死是已知遗留（根布局拿不到 locale），本轮不修。
 */
import type { Metadata } from "next";
import { LOCALES, type Locale } from "./i18n";
import type { SiteTextMap } from "./site-config";

/** 站点根地址（与 app/[locale]/layout.tsx 的 SITE_URL 同源；环境变量优先）。 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai";

/**
 * 某页的 canonical + 全语言 hreflang。
 * path 不带语言前缀、不带查询串（首页传 ""，其余如 "/apps"、"/platform/bc-game"）。
 * x-default 定为 /en（与 app/page.tsx 回退一致）。
 */
export function pageAlternates(
  locale: Locale,
  path: string,
): { canonical: string; languages: Record<string, string> } {
  const clean = path.startsWith("/") || path === "" ? path : `/${path}`;
  const languages: Record<string, string> = {
    "x-default": `${SITE_URL}/en${clean}`,
  };
  for (const l of LOCALES) languages[l] = `${SITE_URL}/${l}${clean}`;
  return { canonical: `${SITE_URL}/${locale}${clean}`, languages };
}

/** site_texts 后台文案优先：`seo:<page>_title` / `seo:<page>_description`，无行时用词典值。 */
export function pickSeoCopy(
  texts: SiteTextMap | null | undefined,
  page: string,
  key: "title" | "description",
  fallback: string,
): string {
  const v = texts?.get(`seo:${page}_${key}`);
  return typeof v === "string" && v ? v : fallback;
}

export interface PageSeoInput {
  locale: Locale;
  /** 不带语言前缀、不带查询串的路径（首页 ""）。 */
  path: string;
  title: string;
  description: string;
  /** 不参与索引的页（搜索结果、登录/用户中心、发帖/我的内容等）传 false。 */
  indexable?: boolean;
  openGraphType?: "website" | "article";
}

/** 每页 generateMetadata 的统一出口：自引用 canonical + 9 hreflang + x-default + OG/Twitter。 */
export function pageSeo({
  locale,
  path,
  title,
  description,
  indexable = true,
  openGraphType = "website",
}: PageSeoInput): Metadata {
  const alt = pageAlternates(locale, path);
  return {
    title,
    description,
    alternates: alt,
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url: alt.canonical,
      type: openGraphType,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/** 词典取词：`section.key` 缺失或空时返回英文兜底，永不返回空字符串。 */
export function seoDict(
  dict: Record<string, unknown>,
  section: string,
  key: string,
  fallback: string,
): string {
  const group = dict[section];
  if (group && typeof group === "object") {
    const v = (group as Record<string, unknown>)[key];
    if (typeof v === "string" && v) return v;
  }
  return fallback;
}

/** “{名} | JB8.ai”式标题（平台/法律页等动态标题共用）。 */
export function brandTitle(name: string): string {
  return `${name} | JB8.ai`;
}
