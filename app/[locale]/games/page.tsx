/**
 * JB8 游戏大厅 /[locale]/games（fun-removal 阶段 3，迁移 089）。
 *
 * 分类、热门、最新、搜索筛选、详情入口；状态全进 URL（?q=&category=&sort=）。
 * 铁律：没有真实游戏数据就不上架空列表。库为空（或迁移 089 未应用）时，
 * 本页只渲染“暂无游戏”空态，不生成任何假游戏名、假供应商、假评分或假试玩链接。
 * 文案走 locales/*.json 的 `game` 组；SEO：pageSeo + collectionJsonLd。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { SITE_URL, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { collectionJsonLd } from "@/lib/page-jsonld";
import {
  filterAndSortGames,
  isGamePlayable,
  listGameCategories,
  listPublishedGames,
  parseGameSortParam,
  type GameSort,
} from "@/lib/games";
import { fmt, getGameStrings } from "@/lib/game-strings";
import { asLocale } from "../layout";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const [dict, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDb(), locale),
  ]);
  const d = dict as unknown as Record<string, unknown>;
  const title = pickSeoCopy(texts, "games", "title", seoDict(d, "seo", "gamesTitle", "JB8 Games | JB8.ai"));
  const game = (d.game ?? {}) as Record<string, unknown>;
  const description = pickSeoCopy(
    texts,
    "games",
    "description",
    typeof game.subtitle === "string" && game.subtitle
      ? game.subtitle
      : "JB8 Games lobby: browse by category, popular and latest games, search and play.",
  );
  return pageSeo({ locale, path: "/games", title, description });
}

export default async function GamesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; category?: string; sort?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  const dict = await getDictionary(locale);
  const [texts, categories, allGames] = await Promise.all([
    getSiteTexts(db, locale),
    listGameCategories(db),
    listPublishedGames(db),
  ]);
  const s = getGameStrings(dict);
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;

  const sp = await searchParams;
  const browseQ = (sp.q ?? "").trim();
  const activeCategory = categories.some((c) => c.slug === sp.category)
    ? (sp.category as string)
    : null;
  const browseSort: GameSort = parseGameSortParam(sp.sort);
  const baseHref = `/${locale}/games`;

  const browseItems = filterAndSortGames(allGames, {
    category: activeCategory,
    q: browseQ,
    sort: browseSort,
  });
  const hotGames = filterAndSortGames(allGames, { sort: "hot" })
    .filter((g) => g.featured === 1)
    .slice(0, 8);
  const latestGames = filterAndSortGames(allGames, { sort: "latest" }).slice(0, 8);
  const categoryCounts = new Map<string, number>();
  for (const g of allGames) {
    categoryCounts.set(g.category_slug, (categoryCounts.get(g.category_slug) ?? 0) + 1);
  }

  const browseCatQuery = activeCategory ? `&category=${encodeURIComponent(activeCategory)}` : "";
  const browseQuery = browseQ ? `&q=${encodeURIComponent(browseQ)}` : "";
  const browseSortHref = (key: GameSort) =>
    `${baseHref}?sort=${key}${browseCatQuery}${browseQuery}`;
  const browseCategoryHref = (slug: string | null) =>
    `${baseHref}?sort=${browseSort}${slug ? `&category=${encodeURIComponent(slug)}` : ""}${browseQuery}`;

  const gamesJsonLd = collectionJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: "/games",
    name: ov("games", "title", s.title),
    description: pickSeoCopy(texts, "games", "description", s.subtitle),
  });

  const gameCard = (g: (typeof allGames)[number]) => (
    <Link
      key={g.slug}
      href={`/${locale}/games/${g.slug}`}
      className="card block transition hover:border-brand/40"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-semibold text-slate-100">{g.title}</h3>
        {g.featured === 1 ? (
          <span className="chip shrink-0 border-amber-400/40 text-amber-300">{s.hot}</span>
        ) : null}
      </div>
      {g.summary ? <p className="mt-2 text-sm text-slate-400">{g.summary}</p> : null}
      <p className="mt-3 text-xs text-slate-400">
        {g.category_name ? `${s.category}：${g.category_name}` : s.category}
        {g.provider_name ? ` · ${g.provider_name}` : ""}
      </p>
      <p className="mt-3 text-sm font-medium text-brand">
        {isGamePlayable(g) ? s.playNow : s.noPlayUrl}
      </p>
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {gamesJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        {ov("games", "title", s.title)}
      </h1>
      <p className="mt-2 text-sm text-slate-400">{s.subtitle}</p>

      <form action={baseHref} method="get" className="mt-6 flex flex-wrap gap-2" role="search">
        <label htmlFor="games-search" className="w-full text-sm text-slate-300">
          {s.searchAria}
        </label>
        <input
          id="games-search"
          type="search"
          name="q"
          defaultValue={browseQ}
          placeholder={s.searchPlaceholder}
          aria-label={s.searchAria}
          className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-brand"
        />
        <button type="submit" className="btn-primary shrink-0 max-sm:w-full">
          {s.searchButton}
        </button>
      </form>

      {allGames.length === 0 ? (
        <div className="card mt-8 text-center">
          <p className="text-base font-semibold text-slate-100">{s.empty}</p>
          <p className="mt-2 text-sm text-slate-400">{s.emptyBody}</p>
        </div>
      ) : (
        <>
          <section aria-label={s.categoriesAria} className="mt-8">
            <h2 className="text-xl font-semibold text-slate-100">{s.categories}</h2>
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={s.categories}>
              <Link
                href={browseCategoryHref(null)}
                aria-current={!activeCategory ? "true" : undefined}
                className={
                  !activeCategory
                    ? "inline-flex min-h-9 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                    : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                }
              >
                {s.all} ({allGames.length})
              </Link>
              {categories.map((c) => (
                <Link
                  key={c.slug}
                  href={browseCategoryHref(c.slug)}
                  aria-current={activeCategory === c.slug ? "true" : undefined}
                  className={
                    activeCategory === c.slug
                      ? "inline-flex min-h-9 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                  }
                >
                  {c.name} ({categoryCounts.get(c.slug) ?? 0})
                </Link>
              ))}
            </div>
          </section>

          {hotGames.length > 0 ? (
            <section aria-label={s.hotAria} className="mt-10">
              <h2 className="text-xl font-semibold text-slate-100">{s.hot}</h2>
              <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {hotGames.map(gameCard)}
              </div>
            </section>
          ) : null}

          {latestGames.length > 0 ? (
            <section aria-label={s.latestAria} className="mt-10">
              <h2 className="text-xl font-semibold text-slate-100">{s.latest}</h2>
              <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {latestGames.map(gameCard)}
              </div>
            </section>
          ) : null}

          <section aria-label={s.searchAria} className="mt-10">
            <h2 className="text-xl font-semibold text-slate-100">
              {fmt(s.gamesCount, { count: browseItems.length })}
            </h2>
            <div className="mt-4 flex gap-1" role="tablist" aria-label={s.sort}>
              {(
                [
                  ["hot", s.sortHot],
                  ["latest", s.sortLatest],
                  ["name", s.sortName],
                ] as [GameSort, string][]
              ).map(([key, sortLabel]) => (
                <Link
                  key={key}
                  href={browseSortHref(key)}
                  aria-current={browseSort === key ? "true" : undefined}
                  className={
                    browseSort === key
                      ? "inline-flex min-h-11 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                      : "inline-flex min-h-11 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                  }
                >
                  {sortLabel}
                </Link>
              ))}
            </div>
            {browseItems.length === 0 ? (
              <div className="card mt-4 text-center">
                <p className="text-base font-semibold text-slate-100">
                  {browseQ ? fmt(s.noMatch, { q: browseQ }) : s.emptyCategory}
                </p>
                {browseQ || activeCategory ? (
                  <Link href={baseHref} className="btn-primary mt-6 inline-flex">
                    {s.clearSearch}
                  </Link>
                ) : null}
              </div>
            ) : (
              <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {browseItems.map(gameCard)}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
