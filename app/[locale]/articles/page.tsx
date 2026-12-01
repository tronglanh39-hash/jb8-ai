/**
 * 文章 CMS — 前台文章列表 /[locale]/articles（内容运营第一阶段）。
 * 只读已发布文章；分类筛选 + 分页（?category=&page=）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { getDb } from "@/lib/d1";
import { getPublishedCmsArticles } from "@/lib/cms-store";
import { CMS_PUBLIC_CATEGORIES, CMS_CATEGORY_LABELS, isRtlLocale } from "@/lib/cms-articles";
import { asLocale } from "../layout";
import { getDictionary } from "@/lib/i18n";
import { pageSeo, seoDict } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const l = asLocale(locale);
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  return pageSeo({
    locale: l,
    path: "/articles",
    title: seoDict(dict, "seo", "articlesTitle", "文章 | JB8.ai"),
    description: seoDict(dict, "seo", "articlesDesc", "JB8.ai 编辑部原创：交易所与赌场评测、教程、资讯。"),
  });
}

export default async function ArticlesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const { locale } = await params;
  const l = asLocale(locale);
  const sp = await searchParams;
  const category = sp.category && (CMS_PUBLIC_CATEGORIES as readonly string[]).includes(sp.category) ? sp.category : "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const limit = 12;
  const db = getDb();
  const { items, total } = db
    ? await getPublishedCmsArticles(db, l, { category: category || undefined, limit, offset: (page - 1) * limit })
    : { items: [], total: 0 };
  const pages = Math.max(1, Math.ceil(total / limit));
  const rtl = isRtlLocale(l);
  return (
    <main dir={rtl ? "rtl" : "ltr"} className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">文章</h1>
      <p className="mt-1 text-sm text-slate-400">JB8.ai 编辑部原创内容：评测、教程与资讯。</p>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="分类筛选">
        <Link
          href={`/${l}/articles`}
          className={`rounded-full px-3 py-1.5 text-sm ${!category ? "bg-[#6A4FE0] text-white" : "border border-white/10 text-slate-300"}`}
        >
          全部
        </Link>
        {CMS_PUBLIC_CATEGORIES.map((c) => (
          <Link
            key={c}
            href={`/${l}/articles?category=${c}`}
            className={`rounded-full px-3 py-1.5 text-sm ${category === c ? "bg-[#6A4FE0] text-white" : "border border-white/10 text-slate-300"}`}
          >
            {CMS_CATEGORY_LABELS[c]}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center text-sm text-slate-400">
          暂无文章。
        </p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ article, translation }) => (
            <li key={article.slug} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              {article.featured_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={article.featured_image} alt={article.image_alt || translation?.h1 || article.slug} className="h-40 w-full object-cover" />
              ) : null}
              <div className="p-4">
                <p className="text-xs text-[#7cc4ff]">{CMS_CATEGORY_LABELS[article.category as keyof typeof CMS_CATEGORY_LABELS] ?? article.category}</p>
                <h2 className="mt-1 text-base font-semibold text-slate-100">
                  <Link href={`/${l}/articles/${article.slug}`} className="hover:underline">
                    {translation?.h1 || translation?.seo_title || article.slug}
                  </Link>
                </h2>
                <p className="mt-2 line-clamp-2 text-sm text-slate-400">{translation?.meta_description ?? ""}</p>
                <p className="mt-3 text-xs text-slate-500">
                  {article.author || "JB8.ai 编辑部"}
                  {article.publish_at ? ` · ${article.publish_at.slice(0, 10)}` : ""}
                  {article.view_count > 0 ? ` · ${article.view_count} 次阅读` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="mt-8 flex items-center justify-center gap-2" aria-label="分页">
          {page > 1 ? (
            <Link href={`/${l}/articles${category ? `?category=${category}&` : "?"}page=${page - 1}`} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200">
              上一页
            </Link>
          ) : null}
          <span className="text-sm text-slate-400">
            {page} / {pages}
          </span>
          {page < pages ? (
            <Link href={`/${l}/articles${category ? `?category=${category}&` : "?"}page=${page + 1}`} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200">
              下一页
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}
