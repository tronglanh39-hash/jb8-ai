/**
 * Web3 App 类目页 /[locale]/apps/[cex|dex|casino|fun-web]（B 组，V3.7 §4.1）。
 * 平台网格（Logo、名称、简介、标签、评分、评价数），按评分 / 热度 / 最新 /
 * 名称排序，分类内搜索筛选。Fun Web 内容为空时显示空状态页，绝不显示假平台。
 *
 * 本地化（A 组，V3.8 修复）：标题、排序、搜索、空状态全部走 locales/*.json
 *（`apps` / `category` 组），不再拼接中文后缀、不再用 `zh ? 中文 : English`
 * 二元硬编码；平台描述由 lib/content.ts 按语言本地化。
 * 分类内搜索（A 组 B6）：走 lib/search.ts 模糊匹配（精确 > 前缀 > 子串 >
 * 别名 > 容错），有查询词时按匹配分优先、同分内再按所选排序。
 * 排序状态保留在 URL 查询参数 `?sort=` 里（默认 rating）；语言切换时
 * Header 保留查询串、返回时浏览器恢复 URL，排序不丢失。
 * 视觉（E 组，2026-11-27 大扩容）：桌面 3–4 列纯卡片网格（sm 2 列 /
 * lg 3 列 / xl 4 列），点击榜单移出网格、放到列表下方独立区块；
 * 卡片显示奖励摘要行（有已发布奖励时）与资料更新时间。
 * Fun Web 子类目（H 组，2026-11-27）：仅 fun-web 按子类目分组 / 筛选展示
 *（`?sub=<slug>`，可分享、可返回恢复；筛选与排序、搜索可叠加）；无筛选时
 * 按子类目 sort_order 分组，空子类目（影视）显示 Coming Soon 占位，不塞假站；
 * 卡片与详情页以独立 chip 显示所属子类目（与 C 组标签互不干扰）。
 * 标签筛选（C 组，2026-11-27，migration-016）：全分类可用，`?tag=<slug>`
 *（可分享、可返回恢复；与 sub / sort / q 可叠加）；未知标签视为未筛选，
 * 不 404、不丢列表；筛选芯片只显示本分类实际在用的标签（带站数）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { SITE_URL, brandTitle, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { collectionJsonLd } from "@/lib/page-jsonld";
import { getPlatforms } from "@/lib/content";
import { listPublishedRanking, type EvaluationRankingRow, type ModuleId } from "@/lib/evaluation";
import Top10Block from "@/components/evaluation/Top10Block";
import BrowseFilterLink from "../BrowseFilterLink";
import { buildEvaluationLabels } from "@/components/evaluation/labels";
import { applyPlatformDisplayOverrides } from "../../../api/_lib/display-overrides";
import { getEffectiveRatings } from "@/lib/ratings";
import { getClickCounts } from "@/lib/leaderboard";
import { getPublishedRewardSummaries, rewardAmountTemplatesFromDict, type RewardSummary } from "@/lib/rewards";
import Leaderboard from "@/components/Leaderboard";
import { getLeaderboard, getLeaderboardConfig } from "@/lib/leaderboard";
import PlatformCard from "../PlatformCard";
import { asLocale } from "../../layout";
import { getDictionary } from "@/lib/i18n";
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
import { searchPlatforms } from "@/lib/search";
import { MIN_RATING_OPTIONS, parseMinRatingParam, parseSortParam, sortPlatformItems } from "@/lib/platform-sort";
import {
  getFunWebSubcategories,
  getPlatformSubcategories,
  type FunWebSubcategory,
} from "@/lib/fun-web-subcategories";
import {
  filterPlatformsByTag,
  getAllTags,
  getStaticAllTags,
} from "@/lib/tags";

export const dynamic = "force-dynamic";

/** 类目页元数据（P0-1）：4 类目各自定义标题/描述（词典 category / categoryDesc 组）；非法类目回退总览文案（组件本身 notFound）。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; category: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, category: rawCategory } = await params;
  const locale = asLocale(rawLocale);
  const [dict, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDb(), locale),
  ]);
  const d = dict as unknown as Record<string, unknown>;
  const fallbackTitle = seoDict(d, "seo", "appsTitle", "Web3 App | JB8.ai");
  if (!(rawCategory in CATEGORY_NAME)) {
    return pageSeo({ locale, path: "/apps", title: fallbackTitle, description: seoDict(d, "apps", "subtitle", "") });
  }
  const category = rawCategory as CategorySlug;
  const label = seoDict(d, "category", category, CATEGORY_NAME[category]);
  const title = pickSeoCopy(texts, `apps-${category}`, "title", brandTitle(label));
  const description = pickSeoCopy(
    texts,
    `apps-${category}`,
    "description",
    seoDict(d, "categoryDesc", category, label),
  );
  return pageSeo({ locale, path: `/apps/${category}`, title, description });
}

/** 四个类目的固定展示名（英文品牌名，全语言一致；本地化短名见字典 category 组）。 */
const CATEGORY_NAME = {
  cex: "Crypto CEX",
  dex: "Chain DEX",
  casino: "Crypto Casino",
  "fun-web": "Fun Web",
} as const;

type CategorySlug = keyof typeof CATEGORY_NAME;
type SortKey = "rating" | "clicks" | "latest" | "name" | "composite";

export default async function CategoryAppsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; category: string }>;
  searchParams: Promise<{ sort?: string; q?: string; sub?: string; tag?: string; minRating?: string; compare?: string }>;
}) {
  const { locale: rawLocale, category: rawCategory } = await params;
  const locale = asLocale(rawLocale);
  const dict = await getDictionary(locale);
  // 文案接线（2026-11-26）：本次渲染只查一次 site_texts（与 layout 共用
  // 请求缓存）。apps.title → 面包屑里的 "Web3 App"；apps.empty → 空状态
  // （noPlatforms 与 fun-web 空页标题 emptyCategory；带查询词的 noMatch
  // 是另一条“搜不到”文案，不归它管）；common.loading / common.no_data →
  // 榜单的加载 / 空状态（经 boardStrings 传入，Leaderboard 本身不改）。
  // 注意：分类内搜索框是 apps.searchInCategory，不是 catalog 的
  // apps.search_placeholder（那是总览页搜索框），此处不覆盖。
  const texts = await getSiteTexts(getDb(), locale);
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const baseStrings = getAppsStrings(dict);
  const s: Record<string, string> = {
    ...baseStrings,
    emptyCategory: ov("apps", "empty", baseStrings.emptyCategory),
    noPlatforms: ov("apps", "empty", baseStrings.noPlatforms),
  };
  const evalLabels = buildEvaluationLabels((path, fallback) => {
    const key = path.split(".")[1];
    const v = (dict as unknown as Record<string, Record<string, string>>)?.["evaluation"]?.[key];
    return typeof v === "string" && v ? v : fallback;
  });
  if (!(rawCategory in CATEGORY_NAME)) notFound();
  const category = rawCategory as CategorySlug;
  const sp = await searchParams;
  const sort: SortKey = parseSortParam(sp.sort);
  const q = (sp.q ?? "").trim();
  const subParam = (sp.sub ?? "").trim();
  // 评分筛选（W-A/W-1）：?minRating=4.5|4|3，只显示真实评分 ≥ 阈值的平台
  //（rating null 即无评分，不入选；非法值视为未筛选，不 404）。
  const minRating = parseMinRatingParam(sp.minRating);

  const db = getDb();
  const all = await getPlatforms(
    locale,
    category === "fun-web" ? undefined : (category as "cex" | "dex" | "casino"),
  );
  // fun-web 不在静态种子分类里：D1 为准时上面已按 undefined 取全部再过滤。
  let list = category === "fun-web" ? all.filter((p) => (p.category as string) === "fun-web") : all;
  // Fun Web 子类目（H 组）：仅 fun-web 读子类目与归属；其它分类不受影响。
  // 未知 / 已停用的 sub 值视为未筛选（分享链接过期时不 404、不丢列表）。
  const isFunWeb = category === "fun-web";
  const subcategories: FunWebSubcategory[] =
    isFunWeb && db ? await getFunWebSubcategories(db, locale) : [];
  const subBySlug = new Map(subcategories.map((s) => [s.slug, s]));
  const activeSub = subParam ? (subBySlug.get(subParam) ?? null) : null;
  const subOfPlatform: Map<string, FunWebSubcategory[]> =
    isFunWeb && db && list.length > 0
      ? await getPlatformSubcategories(db, list.map((p) => p.slug), locale)
      : new Map();
  const funWebAll = list;
  const subCounts = new Map<string, number>();
  for (const p of funWebAll) {
    for (const s of subOfPlatform.get(p.slug) ?? []) {
      subCounts.set(s.slug, (subCounts.get(s.slug) ?? 0) + 1);
    }
  }
  if (activeSub) {
    list = list.filter((p) =>
      (subOfPlatform.get(p.slug) ?? []).some((s) => s.slug === activeSub.slug),
    );
  }
  // 标签筛选（C 组）：未知标签视为未筛选；芯片只显示本分类实际在用的标签。
  const tagParam = (sp.tag ?? "").trim();
  const allTags = db ? await getAllTags(db, locale) : getStaticAllTags(locale);
  const activeTag = tagParam && allTags.some((t) => t.slug === tagParam) ? tagParam : null;
  const tagCounts = new Map<string, number>();
  for (const p of list) {
    for (const t of p.tags ?? []) tagCounts.set(t.slug, (tagCounts.get(t.slug) ?? 0) + 1);
  }
  const tagChips = allTags.filter((t) => tagCounts.has(t.slug));
  const totalBeforeTag = list.length;
  if (activeTag) list = filterPlatformsByTag(list, activeTag);
  // 模糊搜索（B6）：精确 / 前缀优先；记下匹配分，排序时分数优先。
  // F1（N03）：搜索用的分类名同样以 D1 为准（displayMap），与卡片一致。
  const displayMap = await getCategoryDisplayMap(db, locale, dict);
  const displayOf = (slug: string) =>
    displayMap.get(slug) ?? categoryDisplayFallback(slug, locale, dict);
  let scoreBySlug = new Map<string, number>();
  if (q) {
    const ranked = searchPlatforms(list, q, {
      categoryLabel: (p) => displayOf(p.category).label,
      // 标签词也能搜到（如 "defi" 命中带该标签的平台；与分类同级权重）。
      tagNamesBySlug: new Map(list.map((p) => [p.slug, (p.tags ?? []).map((t) => t.name)])),
    });
    scoreBySlug = new Map(ranked.map((r) => [r.platform.slug, r.score]));
    list = ranked.map((r) => r.platform);
  }
  let ratings = new Map<string, { rating: number | null; reviewCount: number }>();
  let clicks = new Map<string, number>();
  // “最新”排序用：平台资料更新时间（platforms.updated_at）；无库或查询失败时
  // 为空，最新排序退回 sortOrder，不阻塞列表。
  let updatedAtBySlug = new Map<string, string>();
  // 卡片奖励摘要行：批量取本分类各平台的已发布奖励标题/徽章。
  let rewardSummaries = new Map<string, RewardSummary>();
  if (db && list.length > 0) {
    try {
      ratings = await getEffectiveRatings(db, list.map((p) => p.slug));
      clicks = await getClickCounts(db, list.map((p) => p.slug), "week");
    } catch {
      ratings = new Map();
      clicks = new Map();
    }
    try {
      const placeholders = list.map(() => "?").join(",");
      const { results } = await db
        .prepare(`SELECT slug, updated_at FROM platforms WHERE slug IN (${placeholders})`)
        .bind(...list.map((p) => p.slug))
        .all<{ slug: string; updated_at: string }>();
      updatedAtBySlug = new Map(
        results.filter((r) => r?.slug).map((r) => [r.slug, r.updated_at] as const),
      );
    } catch {
      updatedAtBySlug = new Map();
    }
    try {
      rewardSummaries = await getPublishedRewardSummaries(
        db,
        list.map((p) => p.slug),
        locale,
      );
    } catch {
      rewardSummaries = new Map();
    }
  }
  // 六维排行（D10：评测只在 App 里展示；分类页卡片加徽章 + Top 10 块；无已发布行时
  // 不渲染任何占位——Top10Block 空行返回 null，徽章空值不渲染）。
  let evalRows: EvaluationRankingRow[] = [];
  const evalBySlug = new Map<string, { composite: number; grade: string }>();
  if (db && category !== "fun-web") {
    const evalModule: ModuleId = category === "casino" ? "betting" : category;
    try {
      evalRows = await listPublishedRanking(db, evalModule);
      for (const r of evalRows) evalBySlug.set(r.slug, { composite: r.composite, grade: r.grade });
    } catch {
      // 评测未发布时不阻塞列表。
    }
  }
  const items = list.map((p) => ({
    ...p,
    rating: ratings.get(p.slug)?.rating ?? null,
    reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
    clicks: clicks.get(p.slug) ?? 0,
    views: 0,
    hotness: 0,
    displayClicks: 0,
    updatedAt: updatedAtBySlug.get(p.slug) ?? null,
    composite: evalBySlug.get(p.slug)?.composite ?? null,
  }));
  // 手动展示值优先：有手动锁定则卡片显示手动值，否则浏览量、热度与展示点击数均取按 slug 生成的种子默认值（300–1200，固定不变；排序仍用真实 clicks）。
  if (db && items.length > 0) {
    try {
      await applyPlatformDisplayOverrides(db, items);
    } catch {
      // 覆盖失败不阻塞前台。
    }
  }
  // 排序（P1 A-2）：统一走 lib/platform-sort.ts（评分 → sort_order → 评价数，
  // 用户已定口径）；旧实现把评价数排在 sort_order 之前，已修正。
  items.splice(0, items.length, ...sortPlatformItems(items, sort));
  // 有查询词时匹配分优先（精确 / 前缀在前），同分内保持上面所选的排序。
  if (q) items.sort((a, b) => (scoreBySlug.get(b.slug) ?? 0) - (scoreBySlug.get(a.slug) ?? 0));
  // 评分筛选（W-A/W-1）：评分取自上面已算好的真实有效评分；无评分（null）
  // 的平台不入选。放在排序之后、对比之前，后续分组 / 对比 / 空态都以过滤
  // 后的列表为准，不编数。
  if (minRating !== null) {
    items.splice(
      0,
      items.length,
      ...items.filter((p) => p.rating !== null && p.rating >= minRating),
    );
  }
  // 对比（P1 A-2）：?compare=<slug1,slug2,slug3>，只取当前列表内的 slug，
  // 最多 3 个；未知 slug 直接丢弃，不 404、不丢列表。
  const compareSlugs = (sp.compare ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x && items.some((p) => p.slug === x))
    .slice(0, 3);
  const compareItems = compareSlugs
    .map((slug) => items.find((p) => p.slug === slug))
    .filter((p): p is (typeof items)[number] => Boolean(p));
  // 分组展示（H 组；无 sub 筛选时）：按子类目 sort_order 分组；空子类目（影视）
  // 在无查询词时显示 Coming Soon 占位（不塞假站）；有查询词时空组直接略过
  //（搜不到 ≠ Coming Soon）。未归属子类目的平台单独成组，排在最后。
  const groups: Array<{ sub: FunWebSubcategory | null; items: typeof items }> = [];
  if (isFunWeb && !activeSub && subcategories.length > 0) {
    for (const sub of subcategories) {
      const g = items.filter((p) =>
        (subOfPlatform.get(p.slug) ?? []).some((s) => s.slug === sub.slug),
      );
      if (g.length > 0 || !q) groups.push({ sub, items: g });
    }
    const unassigned = items.filter((p) => (subOfPlatform.get(p.slug) ?? []).length === 0);
    if (unassigned.length > 0) groups.push({ sub: null, items: unassigned });
  } else {
    groups.push({ sub: activeSub, items });
  }
  // 首屏 eager：按全列表顺序取前 4 张（分组后仍以该顺序为准，不按组重复）。
  const eagerBySlug = new Map(items.map((p, i) => [p.slug, i < 4] as const));

  const config = db ? await getLeaderboardConfig(db) : null;
  const board = db
    ? await getLeaderboard(db, { range: config?.defaultRange ?? "week" }).catch(() => ({
        items: [],
        updatedAt: new Date().toISOString(),
        range: config?.defaultRange ?? ("week" as const),
      }))
    : { items: [], updatedAt: new Date().toISOString(), range: "week" as const };

  // F1（N03）：分类标题/副标题以 D1 platform_categories 为准
  // （品牌名 + 本地化短名），词典只作回退；名称永不为空。
  const display = displayOf(category);
  const name = display.brand;
  const label = display.label;
  // P2（2026-12-01，SEO 走查）：类目页 CollectionPage + 面包屑 JSON-LD（标题/描述与 metadata 同源）。
  const categoryJsonLd = collectionJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: `/apps/${category}`,
    name,
    description: pickSeoCopy(
      texts,
      `apps-${category}`,
      "description",
      seoDict(dict as unknown as Record<string, unknown>, "categoryDesc", category, label),
    ),
    parents: [{ name: ov("apps", "title", "Web3 App"), path: "/apps" }],
  });
  const baseHref = `/${locale}/apps/${category}`;
  const subQuery = activeSub ? `&sub=${encodeURIComponent(activeSub.slug)}` : "";
  const tagQuery = activeTag ? `&tag=${encodeURIComponent(activeTag)}` : "";
  const minRatingQuery = minRating !== null ? `&minRating=${minRating}` : "";
  // 对比选择保留在排序/筛选/搜索链接里（可分享、可返回恢复）。
  const compareQuery =
    compareSlugs.length > 0 ? `&compare=${encodeURIComponent(compareSlugs.join(","))}` : "";
  const sortHref = (skey: SortKey) =>
    `${baseHref}?sort=${skey}${subQuery}${tagQuery}${minRatingQuery}${q ? `&q=${encodeURIComponent(q)}` : ""}${compareQuery}`;
  // 子类目筛选 pill 链接：保留排序与查询词，可分享、可返回恢复。
  const pillHref = (slug: string | null) =>
    `${baseHref}?sort=${sort}${slug ? `&sub=${encodeURIComponent(slug)}` : ""}${tagQuery}${minRatingQuery}${q ? `&q=${encodeURIComponent(q)}` : ""}${compareQuery}`;
  // 标签筛选 chip 链接：保留排序、子类目与查询词，可分享、可返回恢复。
  const tagHref = (slug: string | null) =>
    `${baseHref}?sort=${sort}${subQuery}${slug ? `&tag=${encodeURIComponent(slug)}` : ""}${minRatingQuery}${q ? `&q=${encodeURIComponent(q)}` : ""}${compareQuery}`;
  // 评分筛选 pill 链接：保留排序、子类目、标签与查询词，可分享、可返回恢复。
  const ratingHref = (v: number | null) =>
    `${baseHref}?sort=${sort}${subQuery}${tagQuery}${v !== null ? `&minRating=${v}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}${compareQuery}`;
  // 对比切换链接：已选则移除、未选则加入（满 3 个时不再加入）；清除对比即去掉该参数。
  const compareHref = (slug: string) => {
    const next = compareSlugs.includes(slug)
      ? compareSlugs.filter((x) => x !== slug)
      : [...compareSlugs, slug].slice(0, 3);
    const params = new URLSearchParams();
    params.set("sort", sort);
    if (activeSub) params.set("sub", activeSub.slug);
    if (activeTag) params.set("tag", activeTag);
    if (minRating !== null) params.set("minRating", String(minRating));
    if (q) params.set("q", q);
    if (next.length > 0) params.set("compare", next.join(","));
    const qs = params.toString();
    return qs ? `${baseHref}?${qs}` : baseHref;
  };
  const compareClearHref = (() => {
    const params = new URLSearchParams();
    params.set("sort", sort);
    if (activeSub) params.set("sub", activeSub.slug);
    if (activeTag) params.set("tag", activeTag);
    if (minRating !== null) params.set("minRating", String(minRating));
    if (q) params.set("q", q);
    const qs = params.toString();
    return qs ? `${baseHref}?${qs}` : baseHref;
  })();
  const cardStrings = getPlatformCardStrings(dict);
  const rewardTemplates = rewardAmountTemplatesFromDict(dict);
  const baseBoardStrings = getLeaderboardStrings(dict);
  const boardStrings = {
    ...baseBoardStrings,
    loading: ov("common", "loading", baseBoardStrings.loading),
    noData: ov("common", "no_data", baseBoardStrings.noData),
  };

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {categoryJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <nav aria-label={s.breadcrumb} className="text-sm text-slate-500">
        <Link href={`/${locale}/apps`} className="hover:text-slate-200">
          {ov("apps", "title", "Web3 App")}
        </Link>
        {" / "}
        <span className="text-slate-300">{name}</span>
      </nav>
      <h1 className="mt-4 text-2xl font-bold text-slate-100 sm:text-3xl">
        {name}
        {label && label !== name ? (
          <span className="text-lg font-normal text-slate-400"> · {label}</span>
        ) : null}
      </h1>

      {/* Fun Web 子类目筛选（H 组）：全部 + 各子类目（带站数），链接保留排序与查询词。 */}
      {isFunWeb && subcategories.length > 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label={s.subcategory}>
          <span className="text-sm text-slate-400">{s.subcategory}</span>
          <BrowseFilterLink
            href={pillHref(null)}
            ariaCurrent={!activeSub ? "true" : undefined}
            className={
              !activeSub
                ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
            }
          >
            {s.subAll} ({funWebAll.length})
          </BrowseFilterLink>
          {subcategories.map((sub) => (
            <BrowseFilterLink
              key={sub.slug}
              href={pillHref(sub.slug)}
              ariaCurrent={activeSub?.slug === sub.slug ? "true" : undefined}
              className={
                activeSub?.slug === sub.slug
                  ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                  : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
              }
            >
              {sub.name} ({subCounts.get(sub.slug) ?? 0})
            </BrowseFilterLink>
          ))}
        </div>
      ) : null}

      {/* 标签筛选（C 组）：全部 + 本分类实际在用的标签（带站数），链接保留排序、子类目与查询词。 */}
      {tagChips.length > 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label={s.filterByTag}>
          <span className="text-sm text-slate-400">{s.filterByTag}</span>
          <BrowseFilterLink
            href={tagHref(null)}
            ariaCurrent={!activeTag ? "true" : undefined}
            className={
              !activeTag
                ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
            }
          >
            {s.allTags} ({totalBeforeTag})
          </BrowseFilterLink>
          {tagChips.map((t) => (
            <BrowseFilterLink
              key={t.slug}
              href={tagHref(t.slug)}
              ariaCurrent={activeTag === t.slug ? "true" : undefined}
              title={t.fallback ? cardStrings.tagFallback : undefined}
              className={
                activeTag === t.slug
                  ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                  : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
              }
            >
              {t.name} ({tagCounts.get(t.slug) ?? 0})
            </BrowseFilterLink>
          ))}
          {activeTag ? (
            <BrowseFilterLink href={tagHref(null)} className="inline-flex min-h-9 items-center px-2 py-1.5 text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200">
              {s.clearTagFilter}
            </BrowseFilterLink>
          ) : null}
        </div>
      ) : null}

      {/* 评分筛选（W-A/W-1）：仅显示真实评分 ≥ 阈值的平台；阈值是数字，无新增文案。 */}
      <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label={s.sortRating}>
        <span className="text-sm text-slate-400">{s.sortRating}</span>
        <BrowseFilterLink
          href={ratingHref(null)}
          ariaCurrent={minRating === null ? "true" : undefined}
          className={
            minRating === null
              ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
              : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
          }
        >
          {s.allTags}
        </BrowseFilterLink>
        {MIN_RATING_OPTIONS.map((v) => (
          <BrowseFilterLink
            key={v}
            href={ratingHref(v)}
            ariaCurrent={minRating === v ? "true" : undefined}
            className={
              minRating === v
                ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
            }
          >
            {`${v.toFixed(1)}+`}
          </BrowseFilterLink>
        ))}
      </div>

      {isFunWeb && activeSub && items.length === 0 && !q && !activeTag && minRating === null ? (
        <div className="card mt-8 text-center">
          <p className="text-lg font-semibold text-slate-100">{s.comingSoon}</p>
          <p className="mt-2 text-sm text-slate-400">{s.subEmpty}</p>
          <BrowseFilterLink href={pillHref(null)} className="btn-primary mt-6">
            {s.subAll}
          </BrowseFilterLink>
        </div>
      ) : category === "fun-web" && items.length === 0 && !q && !activeTag && minRating === null ? (
        <div className="card mt-8 text-center">
          <p className="text-lg font-semibold text-slate-100">{s.emptyCategory}</p>
          <p className="mt-2 text-sm text-slate-400">{s.funWebEmptyBody}</p>
          <Link href={`/${locale}/apps`} className="btn-primary mt-6">
            {s.backToApps}
          </Link>
        </div>
      ) : (
        <>
          <form action={baseHref} method="get" className="mt-6 flex flex-wrap items-center gap-2" role="search">
            {/* P1 A-2：搜索框加可见标签（之前只有 aria-label，视力用户看不到标签）。 */}
            <label htmlFor="category-search" className="w-full text-sm text-slate-300">
              {s.searchInCategoryAria}
            </label>
            <input type="hidden" name="sort" value={sort} />
            {activeSub ? <input type="hidden" name="sub" value={activeSub.slug} /> : null}
            {activeTag ? <input type="hidden" name="tag" value={activeTag} /> : null}
            {minRating !== null ? <input type="hidden" name="minRating" value={minRating} /> : null}
            {compareSlugs.length > 0 ? <input type="hidden" name="compare" value={compareSlugs.join(",")} /> : null}
            <input
              id="category-search"
              type="search"
              name="q"
              defaultValue={q}
              placeholder={s.searchInCategory}
              aria-label={s.searchInCategoryAria}
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-400"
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
                  ["composite", evalLabels.sortComposite],
                ] as [SortKey, string][]
              ).map(([key, sortLabel]) => (
                <BrowseFilterLink
                  key={key}
                  href={sortHref(key)}
                  ariaCurrent={sort === key ? "true" : undefined}
                  className={
                    sort === key
                      ? "inline-flex min-h-11 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
                      : "inline-flex min-h-11 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30"
                  }
                >
                  {sortLabel}
                </BrowseFilterLink>
              ))}
            </div>
          </form>

          {/* 六维排行榜 Top 10（D5 腾出空间：列表页中部；无已发布行时本块不渲染）。 */}
          {category !== "fun-web" ? (
            <Top10Block
              rows={evalRows}
              locale={locale}
              module={category === "casino" ? "betting" : category}
              labels={{
                title: evalLabels.top10Title,
                viewFull: evalLabels.viewFull,
                badgeLabel: evalLabels.badgeLabel,
              }}
            />
          ) : null}

          {/* 对比（P1 A-2）：勾选 2–3 个平台并排对比关键字段；只选 1 个时提示继续选。 */}
          {compareSlugs.length === 1 ? (
            <p className="mt-4 text-sm text-slate-400">{s.compareHint}</p>
          ) : compareItems.length >= 2 ? (
            <section aria-label={s.compareTitle} className="mt-6">
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="w-28 px-3 py-2 text-left font-semibold text-slate-300">
                        {s.compareTitle}
                      </th>
                      {compareItems.map((p) => (
                        <th key={p.slug} scope="col" className="px-3 py-2 text-left font-semibold">
                          <Link href={`/${locale}/platform/${p.slug}`} className="text-slate-100 hover:text-[#7cc4ff]">
                            {p.name}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-white/5">
                      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">{s.compareRating}</th>
                      {compareItems.map((p) => (
                        <td key={p.slug} className="px-3 py-2 tabular-nums text-slate-200">
                          {p.rating !== null ? `${p.rating.toFixed(1)} / 5` : cardStrings.noRating}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-white/5">
                      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">{s.compareReviews}</th>
                      {compareItems.map((p) => (
                        <td key={p.slug} className="px-3 py-2 tabular-nums text-slate-200">
                          {p.rating !== null
                            ? fmt(cardStrings.reviews, { count: p.reviewCount })
                            : cardStrings.noRating}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-white/5">
                      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">{s.compareClicks}</th>
                      {compareItems.map((p) => (
                        <td key={p.slug} className="px-3 py-2 tabular-nums text-slate-200">
                          {p.clicks}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-white/5">
                      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">{s.compareReward}</th>
                      {compareItems.map((p) => (
                        <td key={p.slug} className="px-3 py-2 text-slate-200">
                          {rewardSummaries.get(p.slug)?.title ?? "—"}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-white/5">
                      <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">{s.compareOfficial}</th>
                      {compareItems.map((p) => (
                        <td key={p.slug} className="px-3 py-2">
                          {p.officialUrl ? (
                            <a href={p.officialUrl} target="_blank" rel="noopener noreferrer" className="text-[#7cc4ff] hover:underline">
                              {s.compareVisit}
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-right">
                <BrowseFilterLink href={compareClearHref} className="text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200">
                  {s.compareClear}
                </BrowseFilterLink>
              </p>
            </section>
          ) : null}

          {items.length === 0 ? (
            <div className="card mt-8 text-center">
              <p className="text-base font-semibold text-slate-100">
                {activeTag && !q ? s.noTagMatch : q ? fmt(s.noMatch, { q }) : s.noPlatforms}
              </p>
              {q || activeTag || activeSub || minRating !== null ? (
                <BrowseFilterLink href={baseHref} className="btn-primary mt-6 inline-flex">
                  {s.clearSearch}
                </BrowseFilterLink>
              ) : null}
            </div>
          ) : (
            <>
              {groups.map((group) => (
                <section
                  key={group.sub?.slug ?? "all"}
                  aria-label={group.sub?.name ?? name}
                  className="mt-6 first:mt-6"
                >
                  {isFunWeb && !activeSub && subcategories.length > 0 ? (
                    <h2 className="text-lg font-semibold text-slate-100">
                      {group.sub?.name ?? s.subUnassigned}
                      <span className="ml-2 text-sm font-normal text-slate-400">
                        ({group.items.length})
                      </span>
                    </h2>
                  ) : null}
                  {group.items.length === 0 ? (
                    <div className="card mt-4 text-center">
                      <p className="text-base font-semibold text-slate-100">{s.comingSoon}</p>
                      <p className="mt-1 text-sm text-slate-400">{s.subEmpty}</p>
                    </div>
                  ) : (
                    <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {group.items.map((p) => (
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
                          subcategoryName={(subOfPlatform.get(p.slug) ?? [])[0]?.name ?? null}
                          tags={p.tags ?? []}
                          eager={eagerBySlug.get(p.slug) ?? false}
                          compareHref={compareHref(p.slug)}
                          compareSelected={compareSlugs.includes(p.slug)}
                          compareDisabled={compareSlugs.length >= 3 && !compareSlugs.includes(p.slug)}
                          compareLabel={s.compare}
                          compareSelectedLabel={s.compareSelected}
                          evaluationComposite={evalBySlug.get(p.slug)?.composite ?? null}
                          evaluationGrade={evalBySlug.get(p.slug)?.grade ?? null}
                          evaluationLabel={evalLabels.badgeLabel}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
              <div className="mt-10">
                {config && !config.enabled ? null : (
                  <Leaderboard
                    locale={locale}
                    initialItems={board.items}
                    initialRange={board.range}
                    defaultRange={config?.defaultRange ?? "week"}
                    strings={boardStrings}
                  />
                )}
              </div>
            </>
          )}
        </>
      )}

    </div>
  );
}
