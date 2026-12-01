/**
 * 趣社区首页（Server Component）。
 * - 只做 zh-CN / en / ru（2026-11-30 俄语轮：ru 加入社区语言）：其他语言进入时重定向到 /en/community 并提示一次（?fallback=1）。
 * - 分类 home 聚合（置顶到首页/官方帖），daily / bazaar / deals 可投稿；
 * - 官方置顶帖区固定在列表最上方（P1 C-3：分类/搜索/语言筛选时也不隐藏）；
 * - 置顶横幅广告位在分类导航下方，未配置直接隐藏不占位；
 * - 列表按最新/最热/分类/标签/语言筛选；签到卡片在侧栏。
 * - 文案全部走字典 community 组（P1 L-1：TEXT 双语表已删除，不再硬编码
 *   中文）；日期/数字走 lib/format.ts 的 Intl 格式化（P1 L-3）；
 *   摘要按句/词边界截断（P1 L-5）；帖子语言过滤 + 翻译按钮（P1 L-2）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getDictionary, languageLabel, type Locale } from "@/lib/i18n";
import { getSiteTexts } from "@/lib/site-config";
import { pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** 社区列表元数据（P0-1）：自引用 canonical + 9 hreflang + x-default；标题与 h1 同源（community:title 覆盖优先）。 */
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
    "community",
    "title",
    texts.get("community:title") ??
      seoDict(d, "seo", "communityTitle", "Fun Community | JB8.ai"),
  );
  const description = pickSeoCopy(
    texts,
    "community",
    "description",
    seoDict(d, "seo", "communityDesc", "Fun Community posts and discussions."),
  );
  return pageSeo({ locale, path: "/community", title, description });
}
import { applyPostDisplayOverrides } from "../../api/_lib/display-overrides";
import {
  COMMUNITY_CATEGORIES,
  getActiveCommunityCategories,
  getCommunityBanner,
  getCommunityCategorySlugs,
  isCommunityLocale,
  listOfficialPosts,
  listPublishedPosts,
  publicPostRow,
} from "@/lib/community";
import { LOCALES } from "@/lib/i18n";
import { formatDate, formatNumber, truncateSummary } from "@/lib/format";
import { asLocale } from "../layout";
import Avatar from "@/components/Avatar";
import { isSafeImageUrl } from "@/lib/uploads";
import BannerAd from "./_components/BannerAd";
import CheckinCard from "./_components/CheckinCard";
import PostTranslateButton from "./_components/PostTranslateButton";
import { buildCommunityLabels } from "./_components/errorText";

/**
 * 帖子配图条（列表/官方区共用）：1 张为 16:9 大图，多张为等比缩略图网格，
 * 点击进详情页；图片失败时由浏览器留空位，不展示破图占位。
 */
function PostImages({ images, href, viewLabel }: { images: string[]; href: string; viewLabel: string }) {
  // 渲染前过滤：只放 http(s) 外链与本站上传图，历史脏数据中的危险 URL 不渲染。
  const safe = images.filter(isSafeImageUrl);
  if (safe.length === 0) return null;
  const shown = safe.slice(0, 3);
  const single = shown.length === 1;
  return (
    <Link href={href} aria-label={viewLabel} className="mt-3 block">
      <span className={`grid gap-2 ${single ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
        {shown.map((src) => (
          // 用户粘贴的任意外链图片，无法用 next/image 优化，沿用 img。
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            className={`w-full rounded-lg bg-slate-900 object-cover ${single ? "aspect-[16/9] max-h-64" : "aspect-[4/3]"}`}
          />
        ))}
      </span>
    </Link>
  );
}

export default async function CommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; sort?: string; tag?: string; q?: string; fallback?: string; page?: string; lang?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  // 趣社区只做中英文：其他语言回退到 en 并提示一次。
  if (!isCommunityLocale(locale)) redirect(`/en/community?fallback=1`);
  const sp = await searchParams;
  // 文案接线（P1 L-1）：全部走字典 community 组（buildCommunityLabels），
  // 本次渲染只查一次 site_texts（与 layout 共用请求缓存）。
  // community.title → h1；community.empty → 无帖子空状态；
  // common.loading → 侧栏签到卡片的加载文案（经 props 传入）。
  const texts = await getSiteTexts(getDb(), locale);
  const dictionary = await getDictionary(locale);
  const labels = buildCommunityLabels(dictionary, locale);
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const communityTitle = ov("community", "title", labels.pageTitle);
  const noPostsText = ov("community", "empty", labels.noPosts);
  // 2026-11-30 俄语轮：common.loading 已入词典（十语言，值取各语言已审定的
  // leaderboard.loading）；旧的 en/中文二元兜底会让 ru/ja/ko 等全部非英文页
  // 在签到卡片加载态显示中文，已删。
  const checkinLoadingText = ov(
    "common",
    "loading",
    dictionary.common?.loading ?? "Loading…",
  );
  const sort = sp.sort === "hot" ? "hot" : "latest";
  const tag = sp.tag ?? "";
  const q = sp.q ?? "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  // 语言过滤（P1 L-2）：默认只看界面语言的帖子；lang=all 看全部语言；
  // 显式 ?lang=<locale> 只看该语言（非法值回退默认）。
  const langParam = (sp.lang ?? "").trim();
  const lang: string =
    langParam === "all"
      ? "all"
      : (LOCALES as readonly string[]).includes(langParam)
        ? langParam
        : locale;
  const db = getDb();
  // 分类按后台 community_categories 表渲染（G7）：仅启用的分类进导航；
  // 筛选校验用全部已知 slug（含已隐藏），已有帖子不受显隐影响。
  const allSlugs = db ? await getCommunityCategorySlugs(db) : COMMUNITY_CATEGORIES.map((c) => c.slug);
  const category = sp.category && allSlugs.includes(sp.category) ? sp.category : "";
  const navCategories = db
    ? await getActiveCommunityCategories(db)
    : COMMUNITY_CATEGORIES.map((c, i) => ({ slug: c.slug, nameZh: c.nameZh, nameEn: c.nameEn, nameRu: c.nameRu, sortOrder: i, active: true }));
  const banner = db ? await getCommunityBanner(db, locale) : null;
  // 官方帖按语言取（E-01/D-02）：当前语言无合适官方帖时该区隐藏，绝不在
  // 英文页显示中文官方帖。
  const official = db ? await listOfficialPosts(db, 5, locale) : [];
  let posts = db ? await listPublishedPosts(db, { category: category || undefined, sort, tag: tag || undefined, lang, limit: 20, offset: (page - 1) * 20 }) : [];
  // 站内搜索（q）：D1 LIKE 即时可查新帖；同样受语言过滤约束。
  if (db && q) {
    const like = `%${q}%`;
    const langCond = lang === "all" ? "" : " AND locale = ?";
    const langArgs = lang === "all" ? [] : [lang];
    const { results } = await db
      .prepare(
        `SELECT * FROM community_posts WHERE status = 'published' AND deleted_at IS NULL${langCond}
          AND (title LIKE ? OR body LIKE ? OR tags LIKE ?) ORDER BY created_at DESC LIMIT 20`,
      )
      .bind(...langArgs, like, like, like)
      .all<Record<string, unknown>>();
    posts = results.map(publicPostRow);
  }

  // 手动展示值优先：有手动锁定则列表显示手动值，否则显示自动统计（与公开 API 同口径）。
  if (db) {
    try {
      await applyPostDisplayOverrides(db, official);
      await applyPostDisplayOverrides(db, posts);
    } catch {
      // 覆盖失败不阻塞前台。
    }
  }

  // 导航链接：分类/排序/语言/标签/搜索各组互相保留对方参数（P1 C-2 分组后
  // 仍可叠加筛选；语言切换时 Header 另行保留查询串）。
  const baseParams = () => {
    const p = new URLSearchParams();
    if (category) p.set("category", category);
    if (sort === "hot") p.set("sort", "hot");
    if (tag) p.set("tag", tag);
    if (q) p.set("q", q);
    if (lang !== locale) p.set("lang", lang);
    return p;
  };
  const hrefWith = (patch: Record<string, string | null>) => {
    const p = baseParams();
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    const qs = p.toString();
    return `/${locale}/community${qs ? `?${qs}` : ""}`;
  };
  const counts = (p: { viewsCount: number; likesCount: number; commentsCount: number; favoritesCount?: number; sharesCount?: number }) => (
    <>
      <span className="whitespace-nowrap">{labels.views} {formatNumber(p.viewsCount, locale)}</span>
      {" · "}
      <span className="whitespace-nowrap">{labels.likes} {formatNumber(p.likesCount, locale)}</span>
      {" · "}
      <span className="whitespace-nowrap">{labels.comments} {formatNumber(p.commentsCount, locale)}</span>
      {" · "}
      <span className="whitespace-nowrap">{labels.favorites} {formatNumber(p.favoritesCount ?? 0, locale)}</span>
      {" · "}
      <span className="whitespace-nowrap">{labels.shares} {formatNumber(p.sharesCount ?? 0, locale)}</span>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {sp.fallback === "1" && (
        <p className="mb-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">{labels.fallback}</p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">{communityTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">{labels.pageSubtitle}</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Link href={`/${locale}/community/mine`} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:border-[#7cc4ff]/60 sm:flex-none">
            {labels.mine}
          </Link>
          <Link href={`/${locale}/community/new`} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#6A4FE0] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff] sm:flex-none">
            {labels.newPost}
          </Link>
        </div>
      </div>

      {/* 站内搜索（Google 为辅，未启用时只用站内搜索，前台不作任何提示） */}
      <form action={`/${locale}/community`} method="get" className="mt-6 flex gap-2">
        <input name="q" defaultValue={q} placeholder={labels.searchPh} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-[#7cc4ff]/60 focus:outline-none" />
        {category && <input type="hidden" name="category" value={category} />}
        {lang !== locale && <input type="hidden" name="lang" value={lang} />}
        <button type="submit" className="min-h-11 shrink-0 rounded-lg bg-[#6A4FE0] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">{labels.search}</button>
      </form>

      {/* 分类导航（P1 C-2）：分类一组、排序一组；home 分类已改名 Web3，
          不再与主导航 Home 重名。语言过滤独立一行。 */}
      <div className="mt-6 flex flex-col gap-3">
        <nav className="flex flex-wrap gap-2" aria-label={labels.categories}>
          <Link href={hrefWith({ category: null })} className={`rounded-full border px-3 py-2 text-sm ${!category ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>
            {labels.all}
          </Link>
          {navCategories.map((c) => (
            <Link key={c.slug} href={hrefWith({ category: c.slug })} className={`rounded-full border px-3 py-2 text-sm ${category === c.slug ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>
              {locale === "ru" ? (c.nameRu || c.nameEn) : locale === "en" ? c.nameEn : c.nameZh}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-400" id="community-sort-label">{labels.sortGroup}</span>
          <div className="flex gap-2" role="group" aria-labelledby="community-sort-label">
            <Link href={hrefWith({ sort: "latest" })} className={`rounded-full border px-3 py-2 text-sm ${sort === "latest" ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>{labels.latest}</Link>
            <Link href={hrefWith({ sort: "hot" })} className={`rounded-full border px-3 py-2 text-sm ${sort === "hot" ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>{labels.hot}</Link>
          </div>
          <span className="ms-0 text-sm text-slate-400 sm:ms-4" id="community-lang-label">{labels.langFilter}</span>
          <div className="flex gap-2" role="group" aria-labelledby="community-lang-label">
            <Link href={hrefWith({ lang: null })} aria-current={lang !== "all" ? "true" : undefined} className={`rounded-full border px-3 py-2 text-sm ${lang !== "all" ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>
              {labels.langCurrent}（{languageLabel(locale)}）
            </Link>
            <Link href={hrefWith({ lang: "all" })} aria-current={lang === "all" ? "true" : undefined} className={`rounded-full border px-3 py-2 text-sm ${lang === "all" ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}>
              {labels.langAll}
            </Link>
          </div>
        </div>
      </div>

      {/* 置顶横幅广告位：分类导航下方，未配置直接隐藏不占位 */}
      {banner && (
        <div className="mt-4">
          <BannerAd banner={banner} labels={labels} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="cv-below-fold min-w-0">
          {/* 官方置顶帖区：固定在列表最上方（P1 C-3：分类/排序/语言筛选时也不隐藏）。 */}
          {official.length > 0 && (
            <section aria-label={labels.official} className="mb-6">
              <h2 className="mb-3 text-base font-semibold text-slate-100">{labels.official}</h2>
              <div className="flex flex-col gap-3">
                {official.map((p) => (
                  <article key={p.id} className="card border-amber-400/30">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-300">{labels.official}</span>
                      <h3 className="min-w-0 truncate text-base font-semibold text-slate-100">
                        <Link href={`/${locale}/community/${p.id}`} className="hover:text-[#7cc4ff]">{p.title}</Link>
                      </h3>
                      <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400" lang={p.locale}>{languageLabel(p.locale)}</span>
                    </div>
                    <PostImages images={p.images} href={`/${locale}/community/${p.id}`} viewLabel={labels.viewImages} />
                    <p className="mt-2 line-clamp-2 text-sm text-slate-400">{truncateSummary(p.body, 200)}</p>
                    <PostTranslateButton postId={p.id} sourceLocale={p.locale} locale={locale as Locale} labels={labels} />
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                      <Avatar name={p.authorLabel} size={24} />
                      <span>
                        {p.authorLabel} · {formatDate(p.createdAt, locale) ?? ""} · {counts(p)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {category === "bazaar" && <p className="mb-4 rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-400">{labels.bazaarNote}</p>}

          {posts.length === 0 ? (
            <div className="card mt-8 text-center">
              <p className="text-base font-semibold text-slate-100">{noPostsText}</p>
              <p className="mt-2 text-sm text-slate-400">{labels.emptyPostsGuide}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link href={`/${locale}/community/new`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#6A4FE0] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">
                  {labels.emptyPostsCta}
                </Link>
                {lang !== "all" && (
                  <Link href={hrefWith({ lang: "all" })} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:border-[#7cc4ff]/60">
                    {labels.langAll}
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {posts.map((p) => (
                <article key={p.id} className="card transition hover:border-[#7cc4ff]/40">
                  <div className="flex items-start gap-2">
                    <h2 className="min-w-0 flex-1 break-words text-lg font-semibold leading-snug text-slate-100">
                      <Link href={`/${locale}/community/${p.id}`} className="hover:text-[#7cc4ff]">{p.title}</Link>
                    </h2>
                    <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400" lang={p.locale}>{languageLabel(p.locale)}</span>
                  </div>
                  <PostImages images={p.images} href={`/${locale}/community/${p.id}`} viewLabel={labels.viewImages} />
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">{truncateSummary(p.body, 200)}</p>
                  <PostTranslateButton postId={p.id} sourceLocale={p.locale} locale={locale as Locale} labels={labels} />
                  {p.tags.length > 0 && (
                    <p className="mt-2 flex flex-wrap gap-1">
                      {p.tags.map((tagName) => (
                        // hrefWith 经 URLSearchParams 编码一次，URL 里不出现中文原文
                        //（P1 L-2；手写 href 时用 lib/community.ts encodeCommunityTag）。
                        <Link key={tagName} href={hrefWith({ tag: tagName })} className="break-all rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300 hover:text-white">
                          #{tagName}
                        </Link>
                      ))}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs leading-relaxed text-slate-400">
                    <Avatar name={p.authorLabel} size={24} />
                    <span>
                      {p.authorLabel} · {formatDate(p.createdAt, locale) ?? ""} · {counts(p)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <aside className="min-w-0">
          <CheckinCard locale={locale} loadingText={checkinLoadingText} labels={labels} />
        </aside>
      </div>
    </div>
  );
}
