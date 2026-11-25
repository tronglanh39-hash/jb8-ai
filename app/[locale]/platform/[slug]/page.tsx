import Link from "next/link";
import { notFound } from "next/navigation";
import AdSlot from "@/components/AdSlot";
import {
  PLATFORMS,
  getPlatform,
  getPlatformsByCategory,
} from "@/lib/data/platforms";
import { getDictionary } from "@/lib/i18n";
import { LOCALES, asLocale } from "../../layout";

// 平台详情页：getPlatform(slug)，不存在则 notFound()；
// 官方链接直达，推广链接走 /api/affiliate/click?slug=...&source=organic；
// 广告位 D；同分类相关平台。
// generateStaticParams：8 语言 × 全部平台 slug。

export async function generateStaticParams() {
  return LOCALES.flatMap((locale) =>
    PLATFORMS.map((p) => ({ locale, slug: p.slug })),
  );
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

const CATEGORY_LABEL: Record<string, string> = {
  cex: "CEX · 中心化交易所",
  dex: "Chain DEX · 去中心化交易",
  casino: "Crypto Casino",
};

export default async function PlatformPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  const platform = getPlatform(slug) ?? PLATFORMS.find((p) => p.slug === slug);
  if (!platform) notFound();

  const related = getPlatformsByCategory(platform.category)
    .filter((p) => p.slug !== platform.slug)
    .slice(0, 4);

  const affiliateHref = `/api/affiliate/click?slug=${encodeURIComponent(platform.slug)}&source=organic`;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <nav aria-label="面包屑" className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="hover:text-slate-200">
          首页
        </Link>
        {" / "}
        <Link
          href={`/${locale}/category/${platform.category}`}
          className="hover:text-slate-200"
        >
          {CATEGORY_LABEL[platform.category] ?? platform.category}
        </Link>
        {" / "}
        <span className="text-slate-300">{platform.name}</span>
      </nav>

      <div className="mt-6 grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        <article className="card min-w-0 lg:col-span-2">
          <p className="chip">
            {CATEGORY_LABEL[platform.category] ?? platform.category}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/platforms/${platform.slug}.svg`}
            alt={`${platform.name} 品牌牌`}
            className="mt-4 h-20 w-auto max-w-full rounded-2xl"
          />
          <h1 className="mt-3 text-3xl font-bold text-slate-100">
            {platform.name}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            品牌牌为 JB8.ai 二次设计（首字母标 + 文字字标 + 品牌主色点缀），不复制官方图形商标；
            平台名称与商标归各自权利人所有。
          </p>
          {platform.description ? (
            <p className="mt-4 leading-relaxed text-slate-300">
              {platform.description}
            </p>
          ) : (
            <p className="mt-4 leading-relaxed text-slate-400">
              {platform.name} 相关介绍由后台配置。
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {platform.affiliateUrl ? (
              <a
                href={affiliateHref}
                target="_blank"
                rel="noopener noreferrer sponsored"
                data-affiliate="true"
                className="btn-primary"
              >
                {t(dict, "platform.visit", "前往平台")}
              </a>
            ) : null}
            {platform.officialUrl ? (
              <a
                href={platform.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost"
              >
                {t(dict, "platform.official", "官方网站")}
              </a>
            ) : null}
          </div>
          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            推广链接含 Affiliate 合作标识，点击将通过本站合作链接跳转；本站不承诺任何收益，参与前请自行核实平台资质与所在地区合规要求。
          </p>
        </article>

        <div className="min-w-0">
          <AdSlot slot="D" locale={locale} />
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-semibold text-slate-100">
            {t(dict, "platform.related", "相关平台")}
          </h2>
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p) => (
              <article
                key={p.slug}
                className="card transition hover:border-[#7cc4ff]/40"
              >
                <h3 className="truncate text-base font-semibold">
                  <Link
                    href={`/${locale}/platform/${p.slug}`}
                    className="text-slate-100 hover:text-[#7cc4ff]"
                  >
                    {p.name}
                  </Link>
                </h3>
                {p.description ? (
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                    {p.description}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
