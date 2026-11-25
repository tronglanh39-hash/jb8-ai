import Link from "next/link";
import AdSlot from "@/components/AdSlot";
import CommunityBar from "@/components/CommunityBar";
import LogoTrack from "@/components/LogoTrack";
import SearchBox from "@/components/SearchBox";
import { COMMUNITIES, type CommunityLink } from "@/lib/data/communities";
import {
  getFeaturedPlatforms,
  getPlatformsByCategory,
  type Platform,
} from "@/lib/data/platforms";
import { SITE_CATEGORIES, getFeaturedSites } from "@/lib/data/sites";
import { getDictionary } from "@/lib/i18n";
import { LOCALES, asLocale } from "./layout";

// 首页（Server Component）：品牌主视觉 + 搜索 + 三条 Logo 轨道 +
// 精选平台 + 广告位 B + 精选趣站 + 社区生态。Footer 在 [locale]/layout。
// 登录表单不在首页，只在独立登录页（Header 仅有登录入口链接）。

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

type Dict = Record<string, unknown>;

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

const CATEGORY_NAMES = new Map(
  SITE_CATEGORIES.map((c) => [c.slug, c.name]),
);

function PlatformCard({
  platform,
  locale,
}: {
  platform: Platform;
  locale: string;
}) {
  return (
    <article className="card flex min-w-0 flex-col gap-2 transition hover:border-[#7cc4ff]/40">
      <h3 className="truncate text-base font-semibold text-slate-100">
        <Link
          href={`/${locale}/platform/${platform.slug}`}
          className="hover:text-[#7cc4ff]"
        >
          {platform.name}
        </Link>
      </h3>
      {platform.description ? (
        <p className="line-clamp-2 min-w-0 text-sm leading-relaxed text-slate-400">
          {platform.description}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        <Link
          href={`/${locale}/platform/${platform.slug}`}
          className="btn-ghost px-4 py-1.5 text-xs"
        >
          查看详情
        </Link>
        {platform.officialUrl ? (
          <a
            href={platform.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost px-4 py-1.5 text-xs"
          >
            官网
          </a>
        ) : null}
      </div>
    </article>
  );
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  const cex = getPlatformsByCategory("cex");
  const dex = getPlatformsByCategory("dex");
  const casino = getPlatformsByCategory("casino");
  const featured = getFeaturedPlatforms().slice(0, 6);
  const featuredSites = getFeaturedSites().slice(0, 4);
  const communities: CommunityLink[] = COMMUNITIES;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {/* 品牌主视觉 */}
      <section className="py-10 text-center sm:py-14">
        <p className="text-5xl font-bold tracking-tight text-slate-100 sm:text-6xl">
          JB8.ai{" "}
          <span className="text-[#7cc4ff]" aria-hidden="true">
            ✦
          </span>
        </p>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
          {t(
            dict,
            "hero.subtitle",
            "全球 Web3 综合门户：汇聚 CEX、DEX 与 Crypto Casino 平台导航，多链浏览器、趣站分享与资讯，一站直达。",
          )}
        </p>
        <div className="mx-auto mt-8 max-w-xl">
          <SearchBox
            locale={locale}
            placeholder={t(
              dict,
              "search.placeholder",
              "搜索地址 / 交易哈希 / 区块 / Token…",
            )}
          />
        </div>
      </section>

      {/* 三条 Logo 轨道：方向交错 */}
      <section className="flex flex-col gap-8">
        <LogoTrack
          title={t(dict, "home.cexTrack", "CEX · 中心化交易所")}
          platforms={cex}
          locale={locale}
        />
        <LogoTrack
          title={t(dict, "home.dexTrack", "Chain DEX · 去中心化交易")}
          platforms={dex}
          locale={locale}
          reverse
        />
        <LogoTrack
          title={t(dict, "home.casinoTrack", "Crypto Casino")}
          platforms={casino}
          locale={locale}
        />
      </section>

      {/* 精选平台 */}
      <section className="mt-12">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "home.featured", "精选平台")}
          </h2>
          <Link
            href={`/${locale}/category/cex`}
            className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
          >
            {t(dict, "common.viewAll", "查看全部 →")}
          </Link>
        </div>
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((p) => (
            <PlatformCard key={p.slug} platform={p} locale={locale} />
          ))}
        </div>
      </section>

      {/* 广告位 B */}
      <section className="mt-10" aria-label="合作广告">
        <AdSlot slot="B" locale={locale} />
      </section>

      {/* 精选趣站 */}
      <section className="mt-12">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "home.featuredSites", "精选趣站")}
          </h2>
          <Link
            href={`/${locale}/sites`}
            className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
          >
            {t(dict, "common.viewAll", "查看全部 →")}
          </Link>
        </div>
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredSites.map((s) => (
            <article
              key={s.slug}
              className="card flex min-w-0 flex-col gap-2 transition hover:border-[#7cc4ff]/40"
            >
              <h3 className="truncate text-base font-semibold text-slate-100">
                <Link
                  href={`/${locale}/sites/${s.slug}`}
                  className="hover:text-[#7cc4ff]"
                >
                  {s.title}
                </Link>
              </h3>
              <p className="line-clamp-2 min-w-0 text-sm text-slate-400">
                {s.summary}
              </p>
              <p className="mt-auto text-xs text-slate-500">
                {CATEGORY_NAMES.get(s.category) ?? s.category}
                {` · ${s.views} 浏览 · ${s.likes} 点赞`}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 社区生态 */}
      <section className="mt-12">
        <h2 className="mb-4 text-xl font-semibold text-slate-100">
          {t(dict, "home.community", "社区生态")}
        </h2>
        <CommunityBar locale={locale} communities={communities} />
      </section>
    </div>
  );
}
