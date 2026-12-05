/**
 * 帖子详情页（Server Component）：正文、作者等级、互动按钮、评论区。
 * 浏览量去重统计（同一浏览者同一天只计一次）；详情页横幅按后台配置显示。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getDictionary } from "@/lib/i18n";
import { pageSeo, seoDict, brandTitle } from "@/lib/seo";
import { applyPostDisplayOverrides } from "../../../api/_lib/display-overrides";
import {
  clientIpFromHeaders,
  getCommunityBanner,
  getCommunityCategories,
  getCommunitySettings,
  getPostById,
  getUserPostFlags,
  isCommunityLocale,
  listComments,
  recordPostView,
  viewerHash,
} from "@/lib/community";
import { getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";
import { asLocale } from "../../layout";
import { formatDateTime, formatNumber, truncateSummary } from "@/lib/format";
import { languageLabel } from "@/lib/i18n";
import { encodeCommunityTag } from "@/lib/community";
import Avatar from "@/components/Avatar";
import { isSafeImageUrl } from "@/lib/uploads";
import BannerAd from "../_components/BannerAd";
import CommentSection from "../_components/CommentSection";
import PostActions from "../_components/PostActions";
import PostTranslateButton from "../_components/PostTranslateButton";
import { buildCommunityLabels } from "../_components/errorText";

export const dynamic = "force-dynamic";

/** 帖子详情元数据（P0-1）：动态标题取帖子标题，取不到（无库/未发布）回退通用社区标题；canonical 自引用。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, id } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  const fallbackTitle = seoDict(dict, "seo", "communityTitle", "Fun Community | JB8.ai");
  const fallbackDesc = seoDict(dict, "seo", "communityDesc", "Fun Community posts and discussions.");
  const db = getDb();
  if (!db) return pageSeo({ locale, path: `/community/${id}`, title: fallbackTitle, description: fallbackDesc });
  try {
    const post = await getPostById(db, id);
    if (!post || post.status !== "published") {
      return pageSeo({ locale, path: `/community/${id}`, title: fallbackTitle, description: fallbackDesc });
    }
    const body = typeof post.body === "string" ? truncateSummary(post.body, 160) : "";
    return pageSeo({
      locale,
      path: `/community/${id}`,
      title: brandTitle(post.title || fallbackTitle),
      description: body || fallbackDesc,
    });
  } catch {
    return pageSeo({ locale, path: `/community/${id}`, title: fallbackTitle, description: fallbackDesc });
  }
}

export default async function CommunityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ fallback?: string }>;
}) {
  const { locale: rawLocale, id } = await params;
  const locale = asLocale(rawLocale);
  if (!isCommunityLocale(locale)) redirect(`/en/community/${encodeURIComponent(id)}?fallback=1`);
  const sp = await searchParams;
  // 社区新增文案走字典 community 组（见 _components/errorText.ts）。
  const dict = await getDictionary(locale);
  const labels = buildCommunityLabels(dict, locale);
  // 面包屑首页文案走字典 nav 组（缺 key 时英文兜底，永不写死中文）。
  const homeLabel =
    (dict as unknown as Record<string, Record<string, string>>).nav?.home ?? "Home";
  const db = getDb();
  if (!db) notFound();
  const post = await getPostById(db, id);
  if (!post || post.status !== "published") notFound();
  const en = locale === "en";
  const h = await headers();
  const reqLike = { headers: h } as unknown as Request;
  const ip = clientIpFromHeaders(reqLike);
  const viewer = await viewerHash(ip, h.get("user-agent") ?? "");
  await recordPostView(db, id, viewer);
  const fresh = (await getPostById(db, id)) ?? post;
  // 手动展示值优先：有手动锁定则显示手动值（与列表页、公开 API 同口径）。
  try {
    await applyPostDisplayOverrides(db, [fresh]);
  } catch {
    // 覆盖失败不阻塞前台。
  }
  const user = await getSessionUser(db);
  const flags = user ? await getUserPostFlags(db, id, user.id) : { liked: false, favorited: false, followed: false };
  const comments = await listComments(db, id);
  const authorLevel = post.authorUserId ? await getUserLevel(db, post.authorUserId) : null;
  const settings = await getCommunitySettings(db);
  const banner = settings.bannerShowDetail ? await getCommunityBanner(db, locale) : null;
  // 分类名按后台 community_categories 表显示（G7）；查不到时回退显示 slug。
  const catRow = (await getCommunityCategories(db)).find((c) => c.slug === post.category);
  const categoryLabel = catRow ? (en ? catRow.nameEn : catRow.nameZh) : post.category;

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-8 sm:px-6">
      {sp.fallback === "1" && (
        <p className="mb-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">{labels.fallback}</p>
      )}
      <nav aria-label={labels.breadcrumb} className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="hover:text-slate-200">{homeLabel}</Link>
        {" / "}
        <Link href={`/${locale}/community`} className="hover:text-slate-200">{labels.pageTitle}</Link>
      </nav>
      <article className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          {post.official && <span className="rounded bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-300">{labels.official}</span>}
          {post.pinnedHome && <span className="rounded bg-[#7C5CFF]/20 px-2 py-0.5 text-xs font-semibold text-violet-300">{labels.featured}</span>}
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400" lang={post.locale}>{languageLabel(post.locale)}</span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">{categoryLabel}</span>
        </div>
        <h1 className="mt-3 break-words text-2xl font-bold leading-snug text-slate-100 sm:text-3xl">{post.title}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
          <Avatar name={post.authorLabel} size={28} />
          <span>{post.authorLabel}</span>
          {authorLevel && <span>· V{authorLevel.level} {authorLevel.name} {authorLevel.badge}</span>}
          <span>· {formatDateTime(post.createdAt, locale) ?? ""}</span>
          <span>· {labels.views} {formatNumber(fresh.viewsCount, locale)}</span>
          <span>· {labels.likes} {formatNumber(fresh.likesCount, locale)}</span>
          <span>· {labels.comments} {formatNumber(fresh.commentsCount, locale)}</span>
          <span>· {labels.favorites} {formatNumber(fresh.favoritesCount ?? 0, locale)}</span>
          <span>· {labels.shares} {formatNumber(fresh.sharesCount ?? 0, locale)}</span>
        </p>
        {post.images.filter(isSafeImageUrl).length > 0 && (
          <div className={`mt-4 grid gap-2 ${post.images.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
            {post.images.filter(isSafeImageUrl).map((src) => (
              // 用户上传的任意外链图片，无法用 next/image 优化，沿用 img。
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                loading="lazy"
                className={`w-full rounded-xl bg-slate-900 ${post.images.length === 1 ? "max-h-[32rem] object-contain" : "aspect-[16/9] object-cover"}`}
              />
            ))}
          </div>
        )}
        <p className="mt-6 break-words whitespace-pre-line leading-relaxed text-slate-300">{post.body}</p>
        <PostTranslateButton postId={id} sourceLocale={post.locale} locale={locale} labels={labels} />
        {post.tags.length > 0 && (
          <p className="mt-4 flex flex-wrap gap-1">
            {post.tags.map((tag) => (
              <Link key={tag} href={`/${locale}/community?tag=${encodeCommunityTag(tag)}`} className="break-all rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300 hover:text-white">
                #{tag}
              </Link>
            ))}
          </p>
        )}
      </article>

      {banner && (
        <div className="mt-8">
          <BannerAd banner={banner} labels={labels} />
        </div>
      )}

      <div className="mt-8">
        <PostActions postId={id} locale={locale} labels={labels} initial={{ liked: flags.liked, favorited: flags.favorited, followed: flags.followed, likesCount: fresh.likesCount }} />
      </div>

      <CommentSection postId={id} initialComments={comments} locale={locale} labels={labels} />

      <p className="mt-8">
        <Link href={`/${locale}/community`} className="inline-flex items-center py-2 text-sm text-[#7cc4ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">
          <span className="dir-arrow" aria-hidden="true">←</span> {labels.backToCommunity}
        </Link>
      </p>
    </div>
  );
}
