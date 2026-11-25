import Link from "next/link";
import { notFound } from "next/navigation";
import AdSlot from "@/components/AdSlot";
import { getPlatformsByCategory } from "@/lib/data/platforms";
import { getDictionary } from "@/lib/i18n";
import { LOCALES, asLocale } from "../../layout";

// 分类页：type=cex|dex|casino。平台卡片含简介、官方链接与推广链接按钮
//（推广链接走 /api/affiliate/click，带 data-affiliate 标记）；广告位 C。
// generateStaticParams：8 语言 × 3 分类 = 24 项。

export async function generateStaticParams() {
  const types = ["cex", "dex", "casino"];
  return LOCALES.flatMap((locale) => types.map((type) => ({ locale, type })));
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

const CATEGORY_META = {
  cex: { title: "CEX · 中心化交易所", fallback: "CEX · 中心化交易所" },
  dex: { title: "Chain DEX · 去中心化交易", fallback: "Chain DEX" },
  casino: { title: "Crypto Casino", fallback: "Crypto Casino" },
} as const;

type CategoryType = keyof typeof CATEGORY_META;

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ locale: string; type: string }>;
}) {
  const { locale: rawLocale, type } = await params;
  const locale = asLocale(rawLocale);
  if (!(type in CATEGORY_META)) notFound();
  const category = type as CategoryType;
  const dict = (await getDictionary(locale)) as unknown as Dict;

  const platforms = getPlatformsByCategory(category);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        {t(dict, `category.${category}`, CATEGORY_META[category].title)}
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        {t(
          dict,
          "category.count",
          `共 ${platforms.length} 个平台，点击卡片查看详情；推广链接含合作标识。`,
        )}
      </p>

      {platforms.length === 0 ? (
        <p className="mt-8 text-slate-400">该分类下暂无平台。</p>
      ) : (
        <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {platforms.map((p) => (
            <article
              key={p.slug}
              className="card flex min-w-0 flex-col gap-2 transition hover:border-[#7cc4ff]/40"
            >
              <Link
                href={`/${locale}/platform/${p.slug}`}
                aria-label={p.name}
                className="block overflow-hidden rounded-xl transition hover:opacity-90"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/platforms/${p.slug}.svg`}
                  alt={`${p.name} 品牌牌`}
                  className="h-16 w-auto max-w-full"
                  loading="lazy"
                />
              </Link>
              <h2 className="truncate text-base font-semibold text-slate-100">
                <Link
                  href={`/${locale}/platform/${p.slug}`}
                  className="hover:text-[#7cc4ff]"
                >
                  {p.name}
                </Link>
              </h2>
              {p.description ? (
                <p className="line-clamp-3 min-w-0 text-sm leading-relaxed text-slate-400">
                  {p.description}
                </p>
              ) : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Link
                  href={`/${locale}/platform/${p.slug}`}
                  className="btn-ghost px-4 py-1.5 text-xs"
                >
                  查看详情
                </Link>
                {p.officialUrl ? (
                  <a
                    href={p.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost px-4 py-1.5 text-xs"
                  >
                    官网
                  </a>
                ) : null}
                {p.affiliateUrl ? (
                  <a
                    href={`/api/affiliate/click?slug=${encodeURIComponent(p.slug)}&source=organic`}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    data-affiliate="true"
                    className="btn-primary px-4 py-1.5 text-xs"
                  >
                    前往平台
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="mt-10" aria-label="合作广告">
        <AdSlot slot="C" locale={locale} />
      </section>
    </div>
  );
}
