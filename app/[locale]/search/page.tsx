import Link from "next/link";
import { getArticles, getPlatforms, getSites } from "@/lib/content";
import { asLocale } from "../layout";

// 全站搜索页（Server Component，force-dynamic）：q 匹配平台名 / 趣站标题 /
// 资讯标题，列出三组结果；数据全部从 D1 实时读（无 D1 绑定时回退静态种子）。

export const dynamic = "force-dynamic";

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const { q } = await searchParams;
  const locale = asLocale(rawLocale);
  const query = (q ?? "").trim();
  const needle = query.toLowerCase();

  const [allPlatforms, allSites, allNews] = await Promise.all([
    getPlatforms(locale),
    getSites(locale),
    getArticles(locale),
  ]);
  const platforms = allPlatforms.filter(
    (p) => needle && p.name.toLowerCase().includes(needle),
  );
  const sites = allSites.filter(
    (s) => needle && s.title.toLowerCase().includes(needle),
  );
  const news = allNews.filter(
    (n) => needle && n.title.toLowerCase().includes(needle),
  );
  const total = platforms.length + sites.length + news.length;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">全站搜索</h1>
      {!query ? (
        <p className="mt-4 text-slate-400">
          请输入关键词搜索平台、趣站或资讯，例如 Binance、Uniswap。
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-400">
            “{query}” 共找到 {total} 条结果
          </p>

          {total === 0 ? (
            <p className="mt-8 text-slate-400">
              未找到相关结果，换个关键词试试，或去
              <Link
                href={`/${locale}/explorer/result?q=${encodeURIComponent(query)}`}
                className="text-[#7cc4ff] hover:underline"
              >
                区块链浏览器
              </Link>
              查询地址 / 交易哈希。
            </p>
          ) : (
            <div className="mt-6 flex flex-col gap-8">
              {platforms.length > 0 ? (
                <section>
                  <h2 className="mb-3 text-lg font-semibold text-slate-100">
                    平台（{platforms.length}）
                  </h2>
                  <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {platforms.map((p) => (
                      <article key={p.slug} className="card">
                        <h3 className="font-semibold">
                          <Link
                            href={`/${locale}/platform/${p.slug}`}
                            className="text-slate-100 hover:text-[#7cc4ff]"
                          >
                            {p.name}
                          </Link>
                        </h3>
                        {p.description ? (
                          <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                            {p.description}
                          </p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}

              {sites.length > 0 ? (
                <section>
                  <h2 className="mb-3 text-lg font-semibold text-slate-100">
                    趣站（{sites.length}）
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {sites.map((s) => (
                      <li key={s.slug} className="card">
                        <Link
                          href={`/${locale}/sites/${s.slug}`}
                          className="font-semibold text-slate-100 hover:text-[#7cc4ff]"
                        >
                          {s.title}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-400">
                          {s.summary}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {news.length > 0 ? (
                <section>
                  <h2 className="mb-3 text-lg font-semibold text-slate-100">
                    资讯（{news.length}）
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {news.map((n) => (
                      <li key={n.slug} className="card">
                        <Link
                          href={`/${locale}/news/${n.slug}`}
                          className="font-semibold text-slate-100 hover:text-[#7cc4ff]"
                        >
                          {n.title}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-400">
                          {n.summary}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
