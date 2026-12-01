/**
 * 全站搜索页 /[locale]/search（B 组，V3.7 §4.1；A 组本地化与模糊搜索重做）。
 * 搜平台名 / 分类 / 标签 + 趣社区帖子（调 C 组的 /api/community/search）；
 * 结果按类型分组，空结果有引导。C 组接口未就绪（404/超时/异常）时社区组
 * 显示“社区搜索暂不可用”，不编造帖子、不阻塞平台结果。
 *
 * 本地化（A 组）：全部文案走 locales/*.json 的 `siteSearch` 组（`t` 取词，
 * 缺 key 用英文兜底），不再用 `zh ? 中文 : English` 二元硬编码——旧实现
 * 下 /ko、/ja、/ar 等页面只能拿到英文。
 * 模糊搜索（A 组 B6）：平台匹配走 lib/search.ts（精确 > 前缀 > 子串 >
 * 别名 > 子序列 > 容错，大小写不敏感，多词 AND），不再是单字段 includes。
 * 视觉：空状态居中分层、结果卡片与 Web3 App 卡片同比例（chip + 简介 +
 * 查看详情），搜索按钮在手机上满宽，避免输入框被挤扁。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getPlatforms } from "@/lib/content";
import { getDb } from "@/lib/d1";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getSiteTexts } from "@/lib/site-config";
import { brandTitle, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";
import { searchPlatforms, getSearchConfig, getSearchWeights } from "@/lib/search";
import { asLocale } from "../layout";

export const dynamic = "force-dynamic";

/** 全站搜索元数据（P0-1）：搜索页不参与索引（robots index:false）；canonical 自引用且去查询串。 */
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
  const title = pickSeoCopy(
    texts,
    "search",
    "title",
    brandTitle(seoDict(d, "siteSearch", "title", "Site search")),
  );
  const description = pickSeoCopy(
    texts,
    "search",
    "description",
    seoDict(d, "siteSearch", "hint", "Search platforms and community posts."),
  );
  return pageSeo({ locale, path: "/search", title, description, indexable: false });
}

/** 字典取词：缺失或空值时返回英文兜底，永不返回中文。 */
function t(dict: Dictionary, key: string, fallback: string): string {
  const value = dict.siteSearch?.[key];
  return typeof value === "string" && value ? value : fallback;
}

function fmt(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value));
  }
  return out;
}

interface CommunityHit {
  id: string;
  title: string;
  body?: string;
  category?: string;
}

async function searchCommunity(q: string, limit: number): Promise<{ posts: CommunityHit[]; available: boolean }> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    if (!host) return { posts: [], available: false };
    const proto = h.get("x-forwarded-proto") ?? "https";
    const res = await fetch(`${proto}://${host}/api/community/search?q=${encodeURIComponent(q)}&limit=${limit}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { posts: [], available: false };
    const json = (await res.json()) as unknown;
    const data =
      json && typeof json === "object" && "data" in json
        ? (json as { data: unknown }).data
        : json;
    const arr = Array.isArray(data)
      ? data
      : data && typeof data === "object" && Array.isArray((data as { items?: unknown[] }).items)
        ? (data as { items: unknown[] }).items
        : data && typeof data === "object" && Array.isArray((data as { posts?: unknown[] }).posts)
          ? (data as { posts: unknown[] }).posts
          : [];
    const posts: CommunityHit[] = arr
      .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
      .map((p) => ({
        id: String(p.id ?? ""),
        title: String(p.title ?? ""),
        body: typeof p.body === "string" ? p.body : typeof p.summary === "string" ? p.summary : "",
        category: typeof p.category === "string" ? p.category : "",
      }))
      .filter((p) => p.id && p.title);
    return { posts, available: true };
  } catch {
    return { posts: [], available: false };
  }
}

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
  const dict = await getDictionary(locale);
  const query = (q ?? "").trim();
  // 搜索框提示（F 组 2026-11-26，G6）：site_texts search:placeholder 已发布行
  // 优先于字典（后台「内容编辑 → 全站文案 → 站内搜索」），无行时走字典。
  const texts = await getSiteTexts(getDb(), locale);
  const searchPlaceholder =
    texts.get("search:placeholder") ?? t(dict, "placeholder", "Search platforms, categories, tags, community posts…");

  const allPlatforms = await getPlatforms(locale);
  // F1（N03）：搜索用的分类名以 D1 platform_categories 为准
  // （本地化短名），词典只作回退；新增分类名称永不为空。
  const db = getDb();
  const displayMap = await getCategoryDisplayMap(db, locale, dict);
  const displayLabel = (slug: string) =>
    displayMap.get(slug)?.label ?? categoryDisplayFallback(slug, locale, dict).label;
  // 搜索范围与结果上限（G8）：后台 /admin/settings「站内搜索」区可配
  //（search_scope_*/search_limit_*）；未配时平台与帖子都搜、各 20 条。
  const searchConfig = await getSearchConfig(getDb());
  // F3（N12）：匹配权重以后台 system_settings 为准，未配/非法回默认。
  const searchWeights = await getSearchWeights(getDb());
  const platforms = query && searchConfig.platformsEnabled
    ? searchPlatforms(allPlatforms, query, {
        categoryLabel: (p) => displayLabel(p.category),
        weights: searchWeights,
      }).map((r) => r.platform).slice(0, searchConfig.limitPlatforms)
    : [];
  const community = query && searchConfig.communityEnabled
    ? await searchCommunity(query, searchConfig.limitCommunity)
    : { posts: [], available: true };
  const total = platforms.length + community.posts.length;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        {t(dict, "title", "Site search")}
      </h1>
      <form action={`/${locale}/search`} method="get" className="mt-6 flex flex-wrap gap-2" role="search">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder={searchPlaceholder}
          aria-label={t(dict, "title", "Site search")}
          className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-brand"
        />
        <button type="submit" className="btn-primary shrink-0 max-sm:w-full">
          {t(dict, "searchButton", "Search")}
        </button>
      </form>

      {!query ? (
        <p className="mt-4 text-slate-400">
          {t(dict, "hint", "Enter a keyword to search platforms and community posts, e.g. Binance, Uniswap.")}
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm text-slate-400">
            {fmt(t(dict, "resultsFor", "{count} results for “{q}”"), { q: query, count: total })}
          </p>

          {total === 0 ? (
            <div className="card mx-auto mt-8 max-w-2xl text-center">
              <p className="text-lg font-semibold text-slate-100">
                {t(dict, "noResultsTitle", "No results found")}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {t(dict, "noResultsBody", "Try another keyword, or browse these sections.")}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <Link href={`/${locale}/apps`} className="btn-ghost px-4 py-2 text-xs">
                  {t(dict, "browseApps", "Browse all Web3 App platforms")}
                </Link>
                <Link href={`/${locale}/community`} className="btn-ghost px-4 py-2 text-xs">
                  {t(dict, "browseCommunity", "Check trending posts in Fun Community")}
                </Link>
                <Link
                  href={`/${locale}/explorer/result?q=${encodeURIComponent(query)}`}
                  className="btn-ghost px-4 py-2 text-xs"
                >
                  {t(dict, "goExplorer", "Look up an address / transaction in the explorer")}
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-col gap-10">
              {platforms.length > 0 ? (
                <section>
                  <h2 className="mb-4 text-lg font-semibold text-slate-100">
                    {fmt(t(dict, "platformsHeading", "Platforms ({count})"), { count: platforms.length })}
                  </h2>
                  <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {platforms.map((p) => (
                      <article key={p.slug} className="card flex min-w-0 flex-col gap-2">
                        <h3 className="truncate text-base font-semibold text-slate-100">
                          <Link href={`/${locale}/platform/${p.slug}`} className="hover:text-brand">
                            {p.name}
                          </Link>
                        </h3>
                        <p className="text-xs text-slate-500">
                          {displayLabel(p.category)}
                        </p>
                        {p.description ? (
                          <p className="line-clamp-2 min-w-0 text-sm leading-relaxed text-slate-400">{p.description}</p>
                        ) : null}
                        <div className="mt-auto pt-2">
                          <Link
                            href={`/${locale}/platform/${p.slug}`}
                            className="text-sm font-medium text-brand hover:underline"
                          >
                            {t(dict, "viewDetails", "View details")} <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}

              {searchConfig.communityEnabled ? (
              <section>
                <h2 className="mb-4 text-lg font-semibold text-slate-100">
                  {fmt(t(dict, "postsHeading", "Fun Community posts ({count})"), { count: community.posts.length })}
                </h2>
                {!community.available ? (
                  <p className="text-sm text-slate-400">
                    {t(dict, "communityUnavailable", "Community search is temporarily unavailable.")}
                  </p>
                ) : community.posts.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    {t(dict, "noPosts", "No matching posts in Fun Community.")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {community.posts.map((post) => (
                      <li key={post.id} className="card">
                        <Link
                          href={`/${locale}/community/posts/${post.id}`}
                          className="font-semibold text-slate-100 hover:text-brand"
                        >
                          {post.title}
                        </Link>
                        {post.body ? (
                          <p className="mt-1 line-clamp-2 text-sm text-slate-400">{post.body}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
