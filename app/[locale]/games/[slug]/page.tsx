/**
 * JB8 游戏详情页 /[locale]/games/[slug]（fun-removal 阶段 3，迁移 089）。
 *
 * 只展示真实已发布游戏：未发布、不存在、已删除的 slug 一律 notFound()。
 * 试玩入口只在 play_url 为真实 http(s) 链接时渲染；留空时显示“试玩入口即将开放”，
 * 绝不编造试玩链接。规则区只在 rules 有真实内容时渲染。评分不展示
 * （游戏评分无真实数据来源，不编造）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { SITE_URL, pageSeo, pickSeoCopy } from "@/lib/seo";
import { webPageJsonLd } from "@/lib/page-jsonld";
import { getPublishedGameBySlug, isGamePlayable } from "@/lib/games";
import { getGameStrings } from "@/lib/game-strings";
import { asLocale } from "../../layout";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  const [dict, game] = await Promise.all([
    getDictionary(locale),
    getPublishedGameBySlug(db, slug),
  ]);
  if (!game) return pageSeo({ locale, path: "/games", title: "JB8 Games | JB8.ai", description: "" });
  const s = getGameStrings(dict);
  const title = `${game.title} | ${s.title}`;
  const description = game.summary || game.description.slice(0, 160) || s.subtitle;
  return pageSeo({ locale, path: `/games/${game.slug}`, title, description });
}

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  const [dict, texts, game] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(db, locale),
    getPublishedGameBySlug(db, slug),
  ]);
  if (!game) notFound();
  const s = getGameStrings(dict);
  const playable = isGamePlayable(game);

  const detailJsonLd = webPageJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: `/games/${game.slug}`,
    name: game.title,
    description: pickSeoCopy(texts, "games", "description", game.summary || s.subtitle),
  });

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {detailJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <nav aria-label={s.details} className="text-sm text-slate-400">
        <Link href={`/${locale}/games`} className="hover:text-slate-200">
          {s.title}
        </Link>
        <span aria-hidden> / </span>
        <span className="text-slate-200">{game.title}</span>
      </nav>

      <h1 className="mt-4 text-2xl font-bold text-slate-100 sm:text-3xl">{game.title}</h1>
      {game.summary ? <p className="mt-2 text-sm text-slate-400">{game.summary}</p> : null}
      <p className="mt-3 text-xs text-slate-400">
        {game.category_name ? `${s.category}：${game.category_name}` : ""}
        {game.provider_name
          ? `${game.category_name ? " · " : ""}${s.provider}：${game.provider_name}`
          : ""}
      </p>

      {playable ? (
        <a
          href={game.play_url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary mt-6 inline-flex"
        >
          {s.playNow}
        </a>
      ) : (
        <p className="mt-6 inline-flex rounded-full border border-white/15 px-4 py-2 text-sm text-slate-300">
          {s.noPlayUrl}
        </p>
      )}

      {game.description ? (
        <section className="card mt-8">
          <h2 className="text-xl font-semibold text-slate-100">{s.details}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{game.description}</p>
        </section>
      ) : null}

      {game.rules ? (
        <section className="card mt-6">
          <h2 className="text-xl font-semibold text-slate-100">{s.rules}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{game.rules}</p>
        </section>
      ) : null}

      <p className="mt-8">
        <Link href={`/${locale}/games`} className="text-sm text-brand hover:underline">
          {s.backToGames}
        </Link>
      </p>
    </div>
  );
}
