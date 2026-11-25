import Link from "next/link";
import AdSlot from "@/components/AdSlot";
import CommunityBar from "@/components/CommunityBar";
import LogoTrack from "@/components/LogoTrack";
import SearchBox from "@/components/SearchBox";
import {
  getArticles,
  getCommunities,
  getPlatforms,
  getSites,
  SITE_CATEGORIES,
} from "@/lib/content";
import { getDictionary } from "@/lib/i18n";
import { asLocale } from "./layout";

// 首页（Server Component，force-dynamic：每请求实时读 D1，
// 后台改动平台/趣站/社区/资讯/广告无需重新部署即可同步）。
// 结构按正式文件：顶部导航与品牌区（layout 的 Header）→ 主视觉 →
// 区块链搜索入口 → CEX → Chain DEX → Crypto Casino → 趣站展示 →
// 广告 → 资讯/公告 → 八个社区入口 → 页脚及风险披露（layout 的 Footer）。
// 平台/趣站/社区/资讯/广告全部从 D1（lib/content.ts）读，
// 31 家平台名单不硬编码在前端展示组件里（种子只留在 lib/data/*）。

export const dynamic = "force-dynamic";

type Dict = Record<string, unknown>;

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

const CATEGORY_NAMES: Map<string, string> = new Map(
  SITE_CATEGORIES.map((c) => [c.slug, c.name]),
);

function formatDate(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString();
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  // 全部内容一次取数：平台按分类、趣站（仅 approved，精选优先）、
  // 资讯/公告（已发布，最新优先）、社区（后台配置的启用状态与链接）。
  const [cex, dex, casino, sites, articles, communities] = await Promise.all([
    getPlatforms(locale, "cex"),
    getPlatforms(locale, "dex"),
    getPlatforms(locale, "casino"),
    getSites(locale),
    getArticles(locale),
    getCommunities(),
  ]);
  const featuredSites = sites.filter((s) => s.featured).slice(0, 8);
  const showcaseSites = (featuredSites.length > 0 ? featuredSites : sites).slice(0, 8);
  const latestArticles = articles.slice(0, 4);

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
        {/* 区块链搜索入口 */}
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

      {/* 三条 Logo 轨道：方向交错（CEX / Chain DEX / Crypto Casino） */}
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

      {/* 趣站展示：仅 approved 趣站，分类、排序、上下架由后台控制；
          移动端两列，桌面端四列。 */}
      <section className="mt-12">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "home.funSites", "趣站展示")}
          </h2>
          <Link
            href={`/${locale}/sites`}
            className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
          >
            {t(dict, "common.viewAll", "查看全部")}
            <span className="dir-arrow" aria-hidden="true"> →</span>
          </Link>
        </div>
        {showcaseSites.length === 0 ? (
          <p className="text-sm text-slate-400">暂无趣站。</p>
        ) : (
          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {showcaseSites.map((s) => (
              <article
                key={s.slug}
                className="card flex min-w-0 flex-col gap-2 transition hover:border-[#7cc4ff]/40"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: s.coverColor || "#7C5CFF" }}
                />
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
        )}
      </section>

      {/* 广告位 B */}
      <section className="mt-10" aria-label="合作广告">
        <AdSlot slot="B" locale={locale} />
      </section>

      {/* 资讯 / 公告：已发布文章，最新优先 */}
      <section className="mt-12">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "home.news", "资讯 / 公告")}
          </h2>
          <Link
            href={`/${locale}/news`}
            className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
          >
            {t(dict, "common.viewAll", "查看全部")}
            <span className="dir-arrow" aria-hidden="true"> →</span>
          </Link>
        </div>
        {latestArticles.length === 0 ? (
          <p className="text-sm text-slate-400">暂无资讯。</p>
        ) : (
          <div className="flex w-full flex-col gap-4">
            {latestArticles.map((n) => (
              <article
                key={n.slug}
                className="card transition hover:border-[#7cc4ff]/40"
              >
                <h3 className="text-lg font-semibold text-slate-100">
                  <Link
                    href={`/${locale}/news/${n.slug}`}
                    className="hover:text-[#7cc4ff]"
                  >
                    {n.title}
                  </Link>
                </h3>
                {n.summary ? (
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                    {n.summary}
                  </p>
                ) : null}
                <p className="mt-3 text-xs text-slate-500">
                  {`来源：${n.source} · 作者：${n.author} · ${formatDate(n.publishedAt)}`}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 八个社区入口：链接与启用状态由后台控制，未开通不伪装成已开通 */}
      <section className="mt-12">
        <h2 className="mb-4 text-xl font-semibold text-slate-100">
          {t(dict, "home.community", "社区生态")}
        </h2>
        <CommunityBar locale={locale} communities={communities} />
      </section>
    </div>
  );
}
