import Link from "next/link";
import { getArticles } from "@/lib/content";
import { getDictionary } from "@/lib/i18n";
import { asLocale } from "../layout";

// 资讯列表页（Server Component，force-dynamic：已发布文章从 D1 实时读，
// D1 无文章时回退静态 NEWS；后台新文章无需重新部署即可同步）。
// 展示来源 / 作者 / 时间，不编造新闻（内容来自 D1 或 lib/data 种子）。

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

export function formatDate(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString();
}

export default async function NewsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dict;
  const news = await getArticles(locale);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        {t(dict, "news.title", "资讯中心")}
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        {t(dict, "news.subtitle", "行业新闻、生态动态与交易所公告，均保留来源与发布时间。")}
      </p>

      {news.length === 0 ? (
        <p className="mt-8 text-slate-400">暂无资讯。</p>
      ) : (
        <div className="mt-6 flex w-full flex-col gap-4">
          {news.map((n) => (
            <article
              key={n.slug}
              className="card transition hover:border-[#7cc4ff]/40"
            >
              <h2 className="text-lg font-semibold text-slate-100">
                <Link
                  href={`/${locale}/news/${n.slug}`}
                  className="hover:text-[#7cc4ff]"
                >
                  {n.title}
                </Link>
              </h2>
              {n.summary ? (
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                  {n.summary}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-slate-500">
                {`来源：${n.source} · 作者：${n.author} · ${formatDate(n.publishedAt)}`}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
