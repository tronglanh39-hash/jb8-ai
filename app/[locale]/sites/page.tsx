import Link from "next/link";
import { getSites, SITE_CATEGORIES } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";
import { asLocale } from "../layout";

// 趣站列表页：仅 approved 趣站从 D1 实时读（force-dynamic，分类、排序、
// 上下架由后台控制，无需重新部署即可同步）；按 searchParams.category 分类筛选；
// 卡片展示浏览 / 点赞数；投稿入口链接 /{locale}/sites/submit。

export const dynamic = "force-dynamic";

type Dict = Record<string, unknown>;

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const { category } = await searchParams;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  const sites = await getSites(locale, category);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
            {t(dict, "sites.title", "趣站分享")}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {t(
              dict,
              "sites.subtitle",
              "社区精选的 Web3 趣站：投稿需经后台审核后才会公开。",
            )}
          </p>
        </div>
        <Link href={`/${locale}/sites/submit`} className="btn-primary shrink-0">
          {t(dict, "sites.submit", "投稿趣站")}
        </Link>
      </div>

      <div className="h-scroll mt-6 flex gap-2 sm:flex-wrap sm:overflow-visible" aria-label="分类筛选">
        <Link
          href={`/${locale}/sites`}
          className={`chip shrink-0 ${!category ? "border-[#7cc4ff] text-white" : ""}`}
        >
          全部
        </Link>
        {SITE_CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            href={`/${locale}/sites?category=${encodeURIComponent(c.slug)}`}
            className={`chip shrink-0 ${category === c.slug ? "border-[#7cc4ff] text-white" : ""}`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      {sites.length === 0 ? (
        <p className="mt-8 text-slate-400">该分类下暂无趣站。</p>
      ) : (
        <div className="mt-6 grid w-full grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {sites.map((s) => (
            <article
              key={s.slug}
              className="card flex min-w-0 flex-col gap-2 transition hover:border-[#7cc4ff]/40"
            >
              <p className="chip w-fit">
                {SITE_CATEGORIES.find((c) => c.slug === s.category)?.name ??
                  s.category}
              </p>
              <h2 className="truncate text-base font-semibold text-slate-100">
                <Link
                  href={`/${locale}/sites/${s.slug}`}
                  className="hover:text-[#7cc4ff]"
                >
                  {s.title}
                </Link>
              </h2>
              <p className="line-clamp-2 min-w-0 text-sm text-slate-400">
                {s.summary}
              </p>
              <p className="mt-auto text-xs text-slate-500">
                {`${s.views} 浏览 · ${s.likes} 点赞`}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
