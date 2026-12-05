/**
 * 文章 CMS — 前台文章列表 /[locale]/articles（内容运营第一阶段）。
 * 只读已发布文章；分类筛选 + 分页（?category=&page=）。
 *
 * 骨架屏说明（2026-12-03 文章软 404 修复）：列表骨架原来是
 * app/[locale]/articles/loading.tsx——按 Next 规则，父级 loading.tsx
 * 会把嵌套的 [slug]/layout.tsx 也包进 Suspense 边界，导致详情页的
 * layout 先查后 notFound 只能在 200 流出后经 flight 送达（软 404）。
 * 因此删掉 loading.tsx，骨架改由本页内的 <Suspense> 提供：外壳
 * （标题/副标题）同步直出，读库部分（筛选/列表/分页）挂在 Suspense
 * 下，列表导航仍立即见骨架；[slug] 路由上不再有任何 loading 边界，
 * 其 layout 的 notFound() 在流式输出开始前生效、返回真 404。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/d1";
import { getPublishedCmsArticles } from "@/lib/cms-store";
import { isRtlLocale } from "@/lib/cms-articles";
import {
  channelLabelsBySlug,
  getArticleCategoryCounts,
  getArticleChannels,
  publicChannels,
} from "@/lib/cms-categories";
import { asLocale } from "../layout";
import { getDictionary } from "@/lib/i18n";
import { pageSeo, seoDict } from "@/lib/seo";
import { resolveArticleImageAlt } from "@/lib/cms-articles";
import { resolveArticleInfographicUrl, resolveTop5CoverImageUrl, TOP5_COVER_MANIFEST, TOP5_COVER_MANIFEST_BLACKGOLD } from "@/lib/featured-covers";
import { localizeTop5Author } from "@/lib/top5-casinos";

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

// 列表骨架（与原 loading.tsx 同款占位：筛选胶囊 + 文章卡片网格）。
function ArticlesLoadingSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mt-6 flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 w-20 rounded-full bg-white/[0.06]" />
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="h-36 rounded-xl bg-white/[0.06]" />
            <div className="mt-3 h-5 w-3/4 rounded bg-white/10" />
            <div className="mt-2 h-4 w-full rounded bg-white/[0.07]" />
            <div className="mt-2 h-4 w-1/2 rounded bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </div>
  );
}

async function ArticleList({
  locale,
  searchParams,
  dict,
}: {
  locale: ReturnType<typeof asLocale>;
  searchParams: Promise<{ category?: string; page?: string }>;
  dict: Record<string, unknown>;
}) {
  const l = locale;
  const t = (key: string, fallback: string) => seoDict(dict, "articles", key, fallback);
  const sp = await searchParams;
  const db = getDb();
  // 频道定义只读 DB（后台可管）；旧库/无库时回退种子频道（见 lib/cms-categories.ts）。
  const channels = await getArticleChannels(db);
  const visibleChannels = publicChannels(channels);
  const labels = channelLabelsBySlug(channels, l);
  const visibleSlugs = visibleChannels.map((c) => c.slug);
  const category = sp.category && visibleSlugs.includes(sp.category) ? sp.category : "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const limit = 12;
  const counts = await getArticleCategoryCounts(db);
  const { items, total } = db
    ? await getPublishedCmsArticles(db, l, { category: category || undefined, limit, offset: (page - 1) * limit })
    : { items: [], total: 0 };
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label={t("categoryFilterLabel", "分类筛选")}>
        <Link
          href={`/${l}/articles`}
          className={`rounded-full px-3 py-1.5 text-sm ${!category ? "bg-[#6A4FE0] text-white" : "border border-white/10 text-slate-300"}`}
        >
          {t("all", "全部")}
        </Link>
        {visibleChannels.map((c) => (
          <Link
            key={c.slug}
            href={`/${l}/articles?category=${c.slug}`}
            className={`rounded-full px-3 py-1.5 text-sm ${category === c.slug ? "bg-[#6A4FE0] text-white" : "border border-white/10 text-slate-300"}`}
          >
            {labels[c.slug]}
            {counts[c.slug] !== undefined ? ` (${counts[c.slug]})` : ""}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center text-sm text-slate-400">
          {t("noArticles", "暂无文章。")}
        </p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ article, translation }) => {
            // Top-5 文章卡片缩略图走黑金解析（黑金 → 紫系 → 原 featured_image）；
            // 非 Top-5 slug 回退原图，其他文章不受影响。
            // 评测信息图非中文语种再走英文版（英文版 → 原图）；中文页恒用原中文图。
            const coverUrl = resolveArticleInfographicUrl(article.slug, l, resolveTop5CoverImageUrl(article.slug, l, article.featured_image, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST));
            return (
              <li key={article.slug} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverUrl} alt={resolveArticleImageAlt(article.image_alt, translation?.h1, article.slug, l)} className="h-40 w-full object-cover" />
                ) : null}
                <div className="p-4">
                  <p className="text-xs text-[#7cc4ff]">{labels[article.category] ?? article.category}</p>
                  <h2 className="mt-1 text-base font-semibold text-slate-100">
                    <Link href={`/${l}/articles/${article.slug}`} className="hover:underline">
                      {translation?.h1 || translation?.seo_title || article.slug}
                    </Link>
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">{translation?.meta_description ?? ""}</p>
                  <p className="mt-3 text-xs text-slate-500">
                    {[
                      localizeTop5Author(article.author || "JB8.ai 编辑部", l),
                      article.publish_at ? article.publish_at.slice(0, 10) : "",
                      article.view_count > 0 ? `${article.view_count} ${t("reads", "次阅读")}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="mt-8 flex items-center justify-center gap-2" aria-label={t("paginationLabel", "分页")}>
          {page > 1 ? (
            <Link href={`/${l}/articles${category ? `?category=${category}&` : "?"}page=${page - 1}`} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200">
              {t("prevPage", "上一页")}
            </Link>
          ) : null}
          <span className="text-sm text-slate-400">
            {page} / {pages}
          </span>
          {page < pages ? (
            <Link href={`/${l}/articles${category ? `?category=${category}&` : "?"}page=${page + 1}`} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200">
              {t("nextPage", "下一页")}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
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
  const rtl = isRtlLocale(l);
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  return (
    <main dir={rtl ? "rtl" : "ltr"} className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">{seoDict(dict, "articles", "title", "文章")}</h1>
      <p className="mt-1 text-sm text-slate-400">{seoDict(dict, "articles", "subtitle", "JB8.ai 编辑部原创内容：评测、教程与资讯。")}</p>
      <Suspense fallback={<ArticlesLoadingSkeleton />}>
        <ArticleList locale={l} searchParams={searchParams} dict={dict} />
      </Suspense>
    </main>
  );
}
