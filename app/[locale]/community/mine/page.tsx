/**
 * 我的内容页（Server Component）：我的帖子 / 我的收藏 / 我的评论 + 我的积分与等级。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getDictionary } from "@/lib/i18n";
import { isCommunityLocale, publicPostRow } from "@/lib/community";
import { getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";
import { asLocale } from "../../layout";
import { buildCommunityLabels } from "../_components/errorText";
import { formatDate, formatDateTime, formatNumber, truncateSummary } from "@/lib/format";
import { pageSeo, seoDict } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** 我的内容页元数据（P0-1）：不参与索引；趣社区仅中英文，标题取双语（与页内一致）。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  return pageSeo({
    locale,
    path: "/community/mine",
    title: `${(dict.community as Record<string, string>).myContent ?? "My content"} | JB8.ai`,
    description: seoDict(dict, "seo", "communityDesc", "Fun Community posts and discussions."),
    indexable: false,
  });
}

export default async function MinePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; fallback?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  if (!isCommunityLocale(locale)) redirect("/en/community/mine?fallback=1");
  const sp = await searchParams;
  const labels = buildCommunityLabels(await getDictionary(locale), locale);
  const type = sp.type === "favorites" || sp.type === "comments" ? sp.type : "posts";
  const db = getDb();
  const user = db ? await getSessionUser(db) : null;
  // C-1：访客点「我的内容」直接跳登录，并带回跳（登录后回到本页，含 type 参数）。
  // 先判访客、后判库：无 D1 时访客同样跳登录（与 new 页同口径），避免 dev
  // 与线上行为不一致；已登录用户遇库未接通才看 dbUnavailable。
  if (!user) {
    const back = `/${locale}/community/mine${type !== "posts" ? `?type=${type}` : ""}`;
    redirect(`/${locale}/login?next=${encodeURIComponent(back)}`);
  }
  if (!db) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <p className="text-sm text-slate-400">{labels.dbUnavailable}</p>
      </div>
    );
  }
  const level = await getUserLevel(db, user.id);
  let items: Array<Record<string, unknown>> = [];
  if (type === "posts") {
    const { results } = await db
      .prepare("SELECT * FROM community_posts WHERE author_user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 20")
      .bind(user.id)
      .all<Record<string, unknown>>();
    items = results.map((r) => ({ ...(publicPostRow(r) as unknown as Record<string, unknown>), status: String(r.status) }));
  } else if (type === "favorites") {
    const { results } = await db
      .prepare("SELECT p.* FROM community_posts p JOIN community_favorites f ON f.post_id = p.id WHERE f.user_id = ? AND p.deleted_at IS NULL ORDER BY f.created_at DESC LIMIT 20")
      .bind(user.id)
      .all<Record<string, unknown>>();
    items = results.map((r) => publicPostRow(r) as unknown as Record<string, unknown>);
  } else {
    const { results } = await db
      .prepare("SELECT c.*, p.title AS post_title FROM community_comments c LEFT JOIN community_posts p ON p.id = c.post_id WHERE c.author_user_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 20")
      .bind(user.id)
      .all<Record<string, unknown>>();
    items = results;
  }
  const tabs = [
    { slug: "posts", label: labels.myPosts },
    { slug: "favorites", label: labels.myFavorites },
    { slug: "comments", label: labels.myComments },
  ] as const;
  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-8 sm:px-6">
      {sp.fallback === "1" && (
        <p className="mb-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">{labels.fallback}</p>
      )}
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">{labels.myContent}</h1>
      <section className="card mt-4">
        <p className="text-sm text-slate-200">
          {user.displayName} · V{level.level} {level.name} {level.badge}
        </p>
        <p className="mt-1 text-sm text-slate-400">
          {labels.points}: {formatNumber(level.pointsAvailable, locale)}（{labels.totalEarned} {formatNumber(level.pointsTotal, locale)}）
          {level.nextMinPoints !== null ? ` · ${labels.nextLevel} V${level.level + 1}（${formatNumber(level.nextMinPoints, locale)}）` : ` · ${labels.maxLevel}`}
        </p>
        <div className="mt-2 h-2 w-full overflow-hidden rounded bg-slate-800">
          <div className="h-full bg-amber-400" style={{ width: `${Math.round(level.progress * 100)}%` }} />
        </div>
      </section>
      <nav className="mt-6 flex gap-2" aria-label={labels.myContent}>
        {tabs.map((t) => (
          <Link
            key={t.slug}
            href={`/${locale}/community/mine?type=${t.slug}`}
            className={`rounded-full border px-3 py-2 text-sm ${type === t.slug ? "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white" : "border-slate-700 text-slate-300"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-6 text-slate-400">{labels.nothingHere}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {items.map((it) => (
            <article key={String(it.id)} className="card">
              {type === "comments" ? (
                <>
                  <p className="break-words text-sm leading-relaxed text-slate-200">{String(it.body ?? "")}</p>
                  <p className="mt-2 break-words text-xs text-slate-500">
                    {String(it.post_title ?? "")} · {String(it.status ?? "")} · {formatDateTime(String(it.created_at ?? ""), locale) ?? ""}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="break-words font-semibold leading-snug text-slate-100">
                    <Link href={`/${locale}/community/${String(it.id)}`} className="hover:text-[#7cc4ff]">{String(it.title ?? "")}</Link>
                  </h2>
                  {Array.isArray(it.images) && (it.images as string[]).length > 0 && (
                    <Link href={`/${locale}/community/${String(it.id)}`} aria-label={labels.viewImages} className="mt-2 block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={(it.images as string[])[0]} alt="" loading="lazy" className="aspect-[16/9] max-h-44 w-full rounded-lg bg-slate-900 object-cover" />
                    </Link>
                  )}
                  {typeof it.body === "string" && it.body && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">{truncateSummary(it.body, 200)}</p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    {String(it.status ?? "") === "pending"
                      ? labels.pendingReview
                      : String(it.status ?? "") === "published"
                        ? labels.published
                        : String(it.status ?? "")}
                    {" · "}
                    {formatDate(String(it.createdAt ?? it.created_at ?? ""), locale) ?? ""}
                  </p>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
