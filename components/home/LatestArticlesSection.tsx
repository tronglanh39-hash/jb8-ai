/**
 * 首页「最新文章」区块（文章系统决策包第 3 项，推荐 B，用户定 2026-12-05）：
 * 最新 6 篇已发布文章，复用 lib/content.ts 的 getArticles（cms_articles +
 * 已发布翻译行，publish_at 倒序），不另写一套取数。
 *
 * 样式与首页其他区块一致（OfficialSection / AnnouncementsSection 同款
 * section + card）：深黑底、卡片细边框、标题行 + 右侧「查看更多」。
 * 无已发布文章时整区隐藏（不占位、不放假数据）；不足 6 篇时有几篇显几篇。
 * 每条含标题、分类、发布日期，链接至 /[locale]/articles/[slug]。
 *
 * 词典键 home.latestArticles：下架 p3 lane 仍在改 locales/*.json（本 lane
 * 不得碰），故先用 seoDict 英文兜底 "Latest Articles"（非中文页不漏中文）；
 * 待 p3 释放后补 10 语种译文（标题“最新文章”），见检查点 EXECUTION.md 第 3 项。
 */
import Link from "next/link";
import { getArticles } from "@/lib/content";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { seoDict } from "@/lib/seo";

type Dict = Record<string, unknown>;

/** 文章分类 → 词典 articleCategory 组的 key（与首页 page.tsx 同值域）。 */
const ARTICLE_CATEGORY_DICT_KEY: Record<string, string> = {
  news: "news",
  "cex-review": "cexReview",
  "dex-review": "dexReview",
  "casino-review": "casinoReview",
  "exchange-review": "exchangeReview",
  "fun-web-review": "funWebReview",
  "platform-review": "platformReview",
  tutorial: "tutorial",
  "community-feature": "communityFeature",
  announcements: "announcements",
};

/**
 * 文章分类名：优先用 DB 频道标签（channelLabels，十语种，后台可管）；
 * 频道表无该分类时回退词典 articleCategory 组；两者都没有返回 ""
 *（调用方只显示标题，不拼空前缀）。
 */
function articleCategoryLabel(
  dict: Dict,
  category: string,
  channelLabels?: Record<string, string>,
): string {
  const fromChannel = channelLabels?.[category];
  if (fromChannel) return fromChannel;
  const key = ARTICLE_CATEGORY_DICT_KEY[category];
  if (!key) return "";
  const section = (dict.articleCategory ?? {}) as Record<string, unknown>;
  const label = section[key];
  return typeof label === "string" && label ? label : "";
}

/** 首页「最新文章」区块：最新 6 篇已发布文章；无文章时整区隐藏。 */
export default async function LatestArticlesSection({
  locale,
  dict,
  channelLabels,
}: {
  locale: Locale;
  dict: Dict;
  /** DB 频道标签（首页已组装；分类眉标共用 OfficialSection 的口径）。 */
  channelLabels?: Record<string, string>;
}) {
  let articles: Awaited<ReturnType<typeof getArticles>> = [];
  try {
    articles = (await getArticles(locale)).slice(0, 6);
  } catch {
    articles = [];
  }
  if (articles.length === 0) return null;
  const title = seoDict(dict, "home", "latestArticles", "Latest Articles");
  const viewAll = seoDict(dict, "common", "viewAll", "View all");
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
        <Link
          href={`/${locale}/articles`}
          className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
        >
          {viewAll}
          <span className="dir-arrow" aria-hidden="true">
            {" "}
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>}
          </span>
        </Link>
      </div>
      <ul className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((a) => {
          const categoryLabel = articleCategoryLabel(dict, a.category, channelLabels);
          const date = a.publishedAt ? formatDate(a.publishedAt, locale) : null;
          return (
            <li
              key={a.slug}
              className="card group transition hover:border-[#7cc4ff]/40"
            >
              {categoryLabel ? (
                <p className="text-xs font-semibold text-violet-300">{categoryLabel}</p>
              ) : null}
              <h3 className="mt-1 text-base font-semibold leading-snug text-slate-100">
                <Link
                  href={`/${locale}/articles/${a.slug}`}
                  className="hover:text-[#7cc4ff]"
                >
                  {a.title}
                </Link>
              </h3>
              {a.summary ? (
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                  {a.summary}
                </p>
              ) : null}
              {date ? (
                <p className="mt-3 text-xs text-slate-400">{date}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
