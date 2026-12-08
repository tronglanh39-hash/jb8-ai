/**
 * Web3 App 总览页 /[locale]/apps（B 组，V3.7 §4.1 / V3.8 §6）。
 * 四个类目卡片（Crypto CEX、Chain DEX、Crypto Casino、趣应用 Fun Web）
 * + 全站搜索框 + 推荐平台；右侧点击榜单（桌面），H5 为折叠块。
 * Fun Web 目前内容为空：卡片显示“即将上线 Coming Soon”，点进空状态页，
 * 绝不显示假平台。
 *
 * 本地化（A 组，V3.8 修复）：全部文案走 locales/*.json（`apps` /
 * `category` / `categoryDesc` 组），分类名不再拼接中文后缀；分类描述
 * 不再直接用 D1 中文原文（`categoryDescription` 查字典，未知分类才
 * 回落 DB 描述）；推荐平台描述由 lib/content.ts 按语言本地化。
 * 视觉样式不动（D 组所有）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { SITE_URL, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { collectionJsonLd } from "@/lib/page-jsonld";
import { getPlatforms } from "@/lib/content";
import { applyPlatformDisplayOverrides } from "../../api/_lib/display-overrides";
import { getEffectiveRatings } from "@/lib/ratings";
import { getPublishedRewardSummaries, rewardAmountTemplatesFromDict, type RewardSummary } from "@/lib/rewards";
import { startsWithNormalizedName } from "@/lib/tags";
import { getLeaderboard, getLeaderboardConfig, getClickCounts } from "@/lib/leaderboard";
import Leaderboard from "@/components/Leaderboard";
import PlatformCard from "./PlatformCard";
import BrowseFilterLink from "./BrowseFilterLink";
import { asLocale } from "../layout";
import { getDictionary } from "@/lib/i18n";
import { searchPlatforms } from "@/lib/search";
import { parseSortParam, sortPlatformItems, type PlatformSortKey } from "@/lib/platform-sort";
import {
  fmt,
  getAppsStrings,
  getLeaderboardStrings,
  getPlatformCardStrings,
} from "@/lib/apps-strings";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";

export const dynamic = "force-dynamic";

/** Web3 App 总览元数据（P0-1）：自引用 canonical + 9 hreflang + x-default；描述复用词典 apps.subtitle。 */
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
  const title = pickSeoCopy(texts, "apps", "title", seoDict(d, "seo", "appsTitle", "Web3 App | JB8.ai"));
  const apps = (d.apps ?? {}) as Record<string, unknown>;
  const description = pickSeoCopy(
    texts,
    "apps",
    "description",
    typeof apps.subtitle === "string" && apps.subtitle
      ? apps.subtitle
      : "Discover exchanges, decentralized apps and crypto entertainment platforms.",
  );
  return pageSeo({ locale, path: "/apps", title, description });
}

const ORDER = ["cex", "dex", "casino", "fun-web"];

interface CategoryRow {
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  platform_count: number;
}

export default async function AppsPage({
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
  // 文案接线（2026-11-26）：本次渲染只查一次 site_texts（与 layout 共用
  // 请求缓存）。apps.title → h1（本页标题是写死的 "Web3 App"，词典里
  // 没有 apps.title）；apps.search_placeholder → 搜索框；apps.empty →
  // 空分类卡片行（emptyCategory）；common.loading / common.no_data →
  // 榜单的加载 / 空状态（经 boardStrings 传入，Leaderboard 本身不改）。
  // 批 1（2026-12-01 首页卡顿修复 home-lag：此前串行 await，约 10 次
  // D1 往返排队是 /apps TTFB 约 3 秒的主因）：文案、分类、分类展示名、
  // 全平台、榜单配置互不依赖，并行取。getCategoryDisplayMap 需 dict，
  // 故 dict 先单独取一次（本地词典文件，快）。
  const loadCategories = async (): Promise<CategoryRow[]> => {
    if (!db) return [];
    try {
      const { results } = await db
        .prepare(
          `SELECT c.slug, c.name, c.description, c.sort_order,
                  (SELECT COUNT(*) FROM platforms p WHERE p.category = c.slug AND p.active = 1 AND p.deleted_at IS NULL) AS platform_count
             FROM platform_categories c WHERE c.active = 1 ORDER BY c.sort_order ASC`,
        )
        .all<CategoryRow>();
      return results;
    } catch {
      return [];
    }
  };
  const [texts, loadedCategories, displayMap, all, config] = await Promise.all([
    getSiteTexts(db, locale),
    loadCategories(),
    getCategoryDisplayMap(db, locale, dict),
    getPlatforms(locale),
    db ? getLeaderboardConfig(db) : Promise.resolve(null),
  ]);
  let categories = loadedCategories;
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const baseStrings = getAppsStrings(dict);
  const s: Record<string, string> = {
    ...baseStrings,
    searchPlaceholder: ov("apps", "search_placeholder", baseStrings.searchPlaceholder),
    emptyCategory: ov("apps", "empty", baseStrings.emptyCategory),
  };
  // 浏览区筛选 / 搜索 / 排序（W-A/W-1）：状态全进 URL（?q=&category=&sort=），
  // 可分享、可返回恢复；非法 category/sort 视为未筛选/默认排序，不 404。
  const sp = await searchParams;
  const browseQ = (sp.q ?? "").trim();
  const activeCategory =
    sp.category === "cex" ||
    sp.category === "dex" ||
    sp.category === "casino" ||
    sp.category === "fun-web"
      ? sp.category
      : null;
  const browseSort: PlatformSortKey = parseSortParam(sp.sort);
  const baseHref = `/${locale}/apps`;

  if (categories.length === 0) {
    // 无 D1 或分类表为空：按 slug 回退词典/内置品牌名，永不空白。
    categories = ORDER.map((slug, i) => {
      const fb = categoryDisplayFallback(slug, locale, dict);
      return {
        slug,
        name: fb.brand,
        description: fb.description,
        sort_order: i + 1,
        platform_count: 0,
      };
    });
  }
  // F1（N03）：分类名/描述以 D1 platform_categories 为准
  // （lib/categories.ts：品牌名、本地化短名、描述三槽位一次解析），
  // 词典只作回退；新增分类无词典行时名称取 D1 名，永不为空。
  const displayOf = (slug: string) =>
    displayMap.get(slug) ?? categoryDisplayFallback(slug, locale, dict);
  categories = [...categories].sort(
    (a, b) => (ORDER.indexOf(a.slug) === -1 ? 99 : ORDER.indexOf(a.slug)) - (ORDER.indexOf(b.slug) === -1 ? 99 : ORDER.indexOf(b.slug)) || a.sort_order - b.sort_order,
  );

  // 浏览区基数：先按分类筛选（计数为各分类真实平台数，搜不到不编数）。
  const browseBase = activeCategory
    ? all.filter((p) => p.category === activeCategory)
    : all;
  // 分类计数与卡片同源：取 loadCategories 的 D1 COUNT（platform_count），
  // 不再数 getPlatforms() 数组——D1 限额故障时后者静默回退静态注册表
  // （43 行：含已下线 coinex/sportsbet，缺 8 趣站），会与卡片打架
  // （2026-12-05 apps-counts-fix）。
  const categoryCounts = new Map<string, number>(
    categories.map((c) => [c.slug, c.platform_count] as const),
  );
  const totalCategoryCount = [...categoryCounts.values()].reduce((a, b) => a + b, 0);
  const recommended = all
    .filter((p) => p.featured)
    .slice(0, 8)
    .map((p) => ({ ...p, views: 0, hotness: 0, displayClicks: 0 }));
  // 批 2（2026-12-01 首页卡顿修复 home-lag：此前串行 await）：评分、
  // 奖励摘要、点击数、更新时间、榜单依赖全平台列表、彼此独立，并行取。
  // 各路自带与原来逐个 await 时相同的守卫与 try/catch 回退，行为不变。
  const slugs = all.map((p) => p.slug);
  const loadRatings = async (): Promise<Map<string, { rating: number | null; reviewCount: number }>> => {
    if (!db || all.length === 0) return new Map();
    try {
      return await getEffectiveRatings(db, slugs);
    } catch {
      return new Map();
    }
  };
  const loadRewardSummaries = async (): Promise<Map<string, RewardSummary>> => {
    if (!db || all.length === 0) return new Map();
    try {
      return await getPublishedRewardSummaries(db, slugs, locale);
    } catch {
      return new Map();
    }
  };
  const loadBrowseClicks = async (): Promise<Map<string, number>> => {
    if (!db || all.length === 0) return new Map();
    try {
      return await getClickCounts(db, slugs, "week");
    } catch {
      return new Map();
    }
  };
  const loadBrowseUpdatedAt = async (): Promise<Map<string, string>> => {
    if (!db || all.length === 0) return new Map();
    try {
      const placeholders = slugs.map(() => "?").join(",");
      const { results } = await db
        .prepare(`SELECT slug, updated_at FROM platforms WHERE slug IN (${placeholders})`)
        .bind(...slugs)
        .all<{ slug: string; updated_at: string }>();
      return new Map(
        results.filter((r) => r?.slug).map((r) => [r.slug, r.updated_at] as const),
      );
    } catch {
      return new Map();
    }
  };
  const loadBoard = async () => {
    if (!db) return { items: [], updatedAt: new Date().toISOString(), range: "week" as const };
    return getLeaderboard(db, { range: config?.defaultRange ?? "week" }).catch(() => ({
      items: [],
      updatedAt: new Date().toISOString(),
      range: config?.defaultRange ?? ("week" as const),
      config: config ?? { enabled: true, limitCount: 10, defaultRange: "week" as const, sortRule: "clicks" as const, position: "right" as const },
    }));
  };
  // 推荐卡片奖励摘要行：批量取已发布奖励标题/徽章，无奖励不占位。
  // 评分与奖励摘要按全部平台批量取一次：推荐区与浏览区共用同一份真实数据。
  // 浏览区排序用的热度与更新时间（与分类页同一口径；无库/失败时为空，
  // 热度排序退回 0、最新排序退回 sortOrder，不阻塞列表）。
  const [ratings, rewardSummaries, browseClicks, browseUpdatedAt, board] = await Promise.all([
    loadRatings(),
    loadRewardSummaries(),
    loadBrowseClicks(),
    loadBrowseUpdatedAt(),
    loadBoard(),
  ]);
  // 浏览区：在分类筛选后的列表上做加权搜索，再按所选排序；
  // 评分口径与分类页一致（评分 → sort_order → 评价数），排序函数共用。
  // 有查询词时匹配分优先（精确 / 前缀在前），同分内保持所选排序。
  let browseScoreBySlug = new Map<string, number>();
  let browseList = browseBase;
  if (browseQ) {
    const ranked = searchPlatforms(browseBase, browseQ, {
      categoryLabel: (p) => displayOf(p.category).label,
      tagNamesBySlug: new Map(browseBase.map((p) => [p.slug, (p.tags ?? []).map((t) => t.name)])),
    });
    browseScoreBySlug = new Map(ranked.map((r) => [r.platform.slug, r.score]));
    browseList = ranked.map((r) => r.platform);
  }
  let browseItems = browseList.map((p) => ({
    ...p,
    rating: ratings.get(p.slug)?.rating ?? null,
    reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
    clicks: browseClicks.get(p.slug) ?? 0,
    views: 0,
    hotness: 0,
    displayClicks: 0,
    updatedAt: browseUpdatedAt.get(p.slug) ?? null,
  }));
  // 手动展示值优先（与推荐区同一规则）：有手动锁定则卡片显示手动值，
  // 否则浏览量、热度与展示点击数均取按 slug 生成的种子默认值；排序仍用真实 clicks。
  // 两区互不依赖，并行覆盖；覆盖失败不阻塞前台。
  if (db) {
    try {
      await Promise.all([
        recommended.length > 0
          ? applyPlatformDisplayOverrides(db, recommended)
          : Promise.resolve(),
        browseItems.length > 0
          ? applyPlatformDisplayOverrides(db, browseItems)
          : Promise.resolve(),
      ]);
    } catch {
      // 覆盖失败不阻塞前台。
    }
  }
  browseItems = sortPlatformItems(browseItems, browseSort);
  if (browseQ) {
    browseItems.sort(
      (a, b) => (browseScoreBySlug.get(b.slug) ?? 0) - (browseScoreBySlug.get(a.slug) ?? 0),
    );
  }

  // 浏览区标题计数与 pills 同口径：无搜索时取分类 COUNT（总量或当前分类），
  // 有搜索词时标题仍为搜索命中数。
  const browseTitleCount = browseQ
    ? browseItems.length
    : activeCategory
      ? (categoryCounts.get(activeCategory) ?? 0)
      : totalCategoryCount;

  const browseCatQuery = activeCategory
    ? `&category=${encodeURIComponent(activeCategory)}`
    : "";
  const browseQuery = browseQ ? `&q=${encodeURIComponent(browseQ)}` : "";
  // 排序链接：保留分类筛选与查询词；分类 pill 链接：保留排序与查询词。
  const browseSortHref = (key: PlatformSortKey) =>
    `${baseHref}?sort=${key}${browseCatQuery}${browseQuery}`;
  const browseCategoryHref = (slug: string | null) =>
    `${baseHref}?sort=${browseSort}${slug ? `&category=${encodeURIComponent(slug)}` : ""}${browseQuery}`;

  const cardStrings = getPlatformCardStrings(dict);
  const rewardTemplates = rewardAmountTemplatesFromDict(dict);
  const baseBoardStrings = getLeaderboardStrings(dict);
  const boardStrings = {
    ...baseBoardStrings,
    loading: ov("common", "loading", baseBoardStrings.loading),
    noData: ov("common", "no_data", baseBoardStrings.noData),
  };

  // P2（2026-12-01，SEO 走查）：Web3 App 总览页 CollectionPage + 面包屑 JSON-LD（标题/描述与 metadata 同源）。
  const appsJsonLd = collectionJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: "/apps",
    name: ov("apps", "title", "Web3 App"),
    description: pickSeoCopy(texts, "apps", "description", s.subtitle),
  });

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {appsJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">{ov("apps", "title", "Web3 App")}</h1>
      <p className="mt-2 text-sm text-slate-400">{s.subtitle}</p>

      <form action={`/${locale}/search`} method="get" className="mt-6 flex flex-wrap gap-2" role="search">
        {/* P1 A-2：搜索框加可见标签（之前只有 aria-label，视力用户看不到标签）。 */}
        <label htmlFor="apps-search" className="w-full text-sm text-slate-300">
          {s.searchAria}
        </label>
        <input
          id="apps-search"
          type="search"
          name="q"
          placeholder={s.searchPlaceholder}
          aria-label={s.searchAria}
          className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-brand"
        />
        <button type="submit" className="btn-primary shrink-0 max-sm:w-full">
          {s.searchButton}
        </button>
      </form>

      <div className="mt-8 grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <section aria-label={s.categoriesAria}>
            <h2 className="text-xl font-semibold text-slate-100">{s.categories}</h2>
            <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
              {categories.map((c) => {
                const display = displayOf(c.slug);
                const name = display.brand;
                const label = display.label;
                const comingSoon = c.platform_count === 0;
                return (
                  <Link
                    key={c.slug}
                    href={`/${locale}/apps/${c.slug}`}
                    className="card block transition hover:border-brand/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-100">
                        {name}
                        {label && label !== name && !startsWithNormalizedName(display.description, label) ? (
                          <span className="ml-2 text-sm font-normal text-slate-400">· {label}</span>
                        ) : null}
                      </h3>
                      {comingSoon ? (
                        <span className="chip shrink-0 border-amber-400/40 text-amber-300">
                          {s.comingSoon}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm text-slate-400">
                      {display.description}
                    </p>
                    <p className="mt-3 text-xs text-slate-400">
                      {comingSoon
                        ? s.emptyCategory
                        : fmt(s.platformsCount, { count: c.platform_count })}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>

          {recommended.length > 0 ? (
            <section aria-label={s.recommendedAria} className="mt-10">
              <h2 className="text-xl font-semibold text-slate-100">{s.recommended}</h2>
              <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                {recommended.map((p, i) => (
                  <PlatformCard
                    key={p.slug}
                    locale={locale}
                    platform={{ slug: p.slug, name: p.name, tagline: p.tagline, description: p.description, logoPath: p.logoPath, category: p.category, isAdult: p.isAdult }}
                    rating={ratings.get(p.slug)?.rating ?? null}
                    reviewCount={ratings.get(p.slug)?.reviewCount ?? 0}
                    clicks={p.displayClicks}
                    views={p.views}
                    hotness={p.hotness}
                    rewardSummary={rewardSummaries.get(p.slug)?.title ?? null}
                    rewardBadge={rewardSummaries.get(p.slug)?.badge ?? null}
                    rewardAmount={rewardSummaries.get(p.slug) ? { amount: rewardSummaries.get(p.slug)!.amount, currency: rewardSummaries.get(p.slug)!.currency, qualifier: rewardSummaries.get(p.slug)!.qualifier } : null}
                    rewardAmountTemplates={rewardTemplates}
                    strings={cardStrings}
                    categoryLabel={displayOf(p.category).label}
                    eager={i < 8}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* 浏览全部平台（W-A/W-1）：分类筛选 + 站内搜索 + 排序，状态全进 URL。 */}
          <section aria-label={s.searchAria} className="mt-10">
            <h2 className="text-xl font-semibold text-slate-100">
              {fmt(s.platformsCount, { count: browseTitleCount })}
            </h2>
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={s.categories}>
              <BrowseFilterLink
                href={browseCategoryHref(null)}
                ariaCurrent={!activeCategory ? "true" : undefined}
                className={
                  !activeCategory
                    ? "inline-flex min-h-9 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                    : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                }
              >
                {s.allTags} ({totalCategoryCount})
              </BrowseFilterLink>
              {ORDER.map((slug) => (
                <BrowseFilterLink
                  key={slug}
                  href={browseCategoryHref(slug)}
                  ariaCurrent={activeCategory === slug ? "true" : undefined}
                  className={
                    activeCategory === slug
                      ? "inline-flex min-h-9 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                  }
                >
                  {displayOf(slug).brand} ({categoryCounts.get(slug) ?? 0})
                </BrowseFilterLink>
              ))}
            </div>
            <form action={baseHref} method="get" className="mt-4 flex flex-wrap items-center gap-2" role="search">
              <label htmlFor="browse-search" className="w-full text-sm text-slate-300">
                {s.searchAria}
              </label>
              <input type="hidden" name="sort" value={browseSort} />
              {activeCategory ? <input type="hidden" name="category" value={activeCategory} /> : null}
              <input
                id="browse-search"
                type="search"
                name="q"
                defaultValue={browseQ}
                placeholder={s.searchPlaceholder}
                aria-label={s.searchAria}
                className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-brand"
              />
              <button type="submit" className="btn-primary min-h-11 shrink-0 px-4 py-2 max-sm:w-full">
                {s.searchButton}
              </button>
              <div className="flex gap-1" role="tablist" aria-label={s.sort}>
                {(
                  [
                    ["rating", s.sortRating],
                    ["clicks", s.sortPopular],
                    ["latest", s.sortLatest],
                    ["name", s.sortName],
                  ] as [PlatformSortKey, string][]
                ).map(([key, sortLabel]) => (
                  <BrowseFilterLink
                    key={key}
                    href={browseSortHref(key)}
                    ariaCurrent={browseSort === key ? "true" : undefined}
                    className={
                      browseSort === key
                        ? "inline-flex min-h-11 items-center rounded-full bg-brand/90 px-3 py-1.5 text-xs font-semibold text-brand-ink"
                        : "inline-flex min-h-11 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                    }
                  >
                    {sortLabel}
                  </BrowseFilterLink>
                ))}
              </div>
            </form>
            {browseItems.length === 0 ? (
              <div className="card mt-4 text-center">
                <p className="text-base font-semibold text-slate-100">
                  {browseQ ? fmt(s.noMatch, { q: browseQ }) : s.noPlatforms}
                </p>
                {browseQ || activeCategory ? (
                  <BrowseFilterLink href={baseHref} className="btn-primary mt-6 inline-flex">
                    {s.clearSearch}
                  </BrowseFilterLink>
                ) : null}
              </div>
            ) : (
              <div className="cv-below-fold mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                {browseItems.map((p, i) => (
                  <PlatformCard
                    key={p.slug}
                    locale={locale}
                    platform={{ slug: p.slug, name: p.name, tagline: p.tagline, description: p.description, logoPath: p.logoPath, category: p.category, isAdult: p.isAdult }}
                    rating={p.rating}
                    reviewCount={p.reviewCount}
                    clicks={p.displayClicks}
                    views={p.views}
                    hotness={p.hotness}
                    updatedAt={p.updatedAt}
                    rewardSummary={rewardSummaries.get(p.slug)?.title ?? null}
                    rewardBadge={rewardSummaries.get(p.slug)?.badge ?? null}
                    rewardAmount={rewardSummaries.get(p.slug) ? { amount: rewardSummaries.get(p.slug)!.amount, currency: rewardSummaries.get(p.slug)!.currency, qualifier: rewardSummaries.get(p.slug)!.qualifier } : null}
                    rewardAmountTemplates={rewardTemplates}
                    strings={cardStrings}
                    categoryLabel={displayOf(p.category).label}
                    tags={p.tags ?? []}
                    eager={i < 4}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="min-w-0">
          {config && !config.enabled ? null : (
            <Leaderboard
              locale={locale}
              initialItems={board.items}
              initialRange={board.range}
              defaultRange={config?.defaultRange ?? "week"}
              strings={boardStrings}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
