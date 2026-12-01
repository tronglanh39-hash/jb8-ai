import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCALES, asLocale } from "../../layout";
import { getDb } from "@/lib/d1";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getSiteTexts } from "@/lib/site-config";
import { brandTitle, pageSeo, seoDict } from "@/lib/seo";
import {
  LEGAL_OTHER_PAGES, LEGAL_PAGE_SLUGS, getLegalContent, getLegalTitles,
} from "@/lib/legal-content";

// 法律页：内置 7 页（about / terms / privacy / risk / cookies /
// affiliate-disclosure / disclaimer）+ 后台新增的 `legal` 分类文章。
// 取文优先级（B 组 C-01）：`cms_article_translations` 已发布行（后台「文章 CMS」
// 可建 slug 相同的文章并发布各语言翻译）优先，无行时用 lib/legal-content.ts
// 的九语言全文兜底。force-dynamic：后台改完发布立即生效，不依赖缓存失效
//（文章接口本身不调 revalidatePath）。
// F2 N13（2026-11-28）：新增法律页无需改代码——后台新建分类为 `legal` 的
// 文章（任意 slug）并发布翻译后，/legal/<slug> 即渲染；generateStaticParams
// 尽量包含已发布动态 slug（构建时读库失败则只预生成内置 7 页，动态页
// 仍可按请求渲染）。
// generateStaticParams：9 语言 ×（7 + 动态）页。

export const dynamic = "force-dynamic";

/** 法律页元数据（P0-1）：标题取本页法律标题（D1 已发布文章优先，无行时九语言内置文案），描述取词典 seo.legalDesc。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, page } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  const fallbackDesc = seoDict(dict, "seo", "legalDesc", "JB8.ai legal documents.");
  const db = getDb();
  const entry = await getLegalContent(db, page, locale).catch(() => null);
  if (!entry) {
    return pageSeo({ locale, path: `/legal/${page}`, title: "JB8.ai", description: fallbackDesc });
  }
  return pageSeo({ locale, path: `/legal/${page}`, title: brandTitle(entry.title), description: fallbackDesc });
}

export async function generateStaticParams() {
  let slugs: string[] = [...LEGAL_PAGE_SLUGS];
  try {
    const { getLegalSlugs } = await import("@/lib/legal-content");
    slugs = await getLegalSlugs(getDb());
  } catch {
    // 构建时读库失败：只预生成内置页，动态页仍可按请求渲染。
  }
  return LOCALES.flatMap((locale) => slugs.map((page) => ({ locale, page })));
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}) {
  const { locale: rawLocale, page } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  const entry = await getLegalContent(db, page, locale);
  // 无内置文案且无已发布文章的 slug → 404。
  if (!entry) notFound();
  const titles = await getLegalTitles(db, locale);
  const dict = (await getDictionary(locale)) as unknown as Dictionary;
  const breadcrumb = dict.apps?.breadcrumb ?? "Breadcrumb";
  const home = dict.nav?.home ?? "Home";
  // 「其他法律页面」标题：site_texts legal:other_pages 已发布行优先
  // （后台「内容编辑 → 全站文案 → 法律页」，B 组 G-4），无行时用
  // lib/legal-content.ts 的九语言常量；改完发布立即生效（force-dynamic）。
  const texts = await getSiteTexts(db, locale);
  const otherPages =
    texts.get("legal:other_pages") ?? LEGAL_OTHER_PAGES[locale] ?? LEGAL_OTHER_PAGES.en;

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8 sm:px-6">
      <nav aria-label={breadcrumb} className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="inline-block py-1 hover:text-slate-200">
          {home}
        </Link>
        {" / "}
        <span className="text-slate-300">{entry.title}</span>
      </nav>
      <h1 className="mt-6 text-2xl font-bold text-slate-100 sm:text-3xl">
        {entry.title}
      </h1>
      <div className="mt-6 break-words space-y-4 leading-relaxed text-slate-300">
        {entry.body.map((p, i) => (
          <p key={`${page}-${i}`}>{p}</p>
        ))}
      </div>
      <div className="mt-10 border-t border-white/10 pt-6">
        <p className="text-sm font-semibold text-slate-200">{otherPages}</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {Object.entries(titles).map(([slug, title]) => (
            <li key={slug}>
              <Link
                href={`/${locale}/legal/${slug}`}
                className="inline-block py-1 text-[#7cc4ff] hover:underline"
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
