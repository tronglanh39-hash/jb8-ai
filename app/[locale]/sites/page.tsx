import Link from "next/link";
import { SITE_CATEGORIES, SITES, type Site } from "@/lib/data/sites";
import { getDictionary } from "@/lib/i18n";
import { LOCALES, asLocale } from "../layout";

// 趣站列表页：按 searchParams.category 分类筛选；卡片展示浏览 / 点赞数；
// 投稿入口链接 /{locale}/sites/submit。

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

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

  const sites: Site[] = SITES;
  const filtered = category
    ? sites.filter((s) => s.category === category)
    : sites;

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

      <div className="mt-6 flex flex-wrap gap-2" aria-label="分类筛选">
        <Link
          href={`/${locale}/sites`}
          className={`chip ${!category ? "border-[#7cc4ff] text-white" : ""}`}
        >
          全部
        </Link>
        {SITE_CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            href={`/${locale}/sites?category=${encodeURIComponent(c.slug)}`}
            className={`chip ${category === c.slug ? "border-[#7cc4ff] text-white" : ""}`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="mt-8 text-slate-400">该分类下暂无趣站。</p>
      ) : (
        <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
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
