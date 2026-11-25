import Link from "next/link";
import { getPlatforms } from "@/lib/content";
import { asLocale } from "../layout";

// 品牌总览页（Server Component，force-dynamic）：31 家平台二次设计品牌牌 +
// JB8.ai 自有品牌资产；平台列表从 D1 实时读。
// 品牌牌为 JB8.ai 直接二次设计（首字母标 + 文字字标 + 品牌主色点缀），
// 不复制官方图形商标；平台名称与商标归各自权利人所有（见 docs/TRADEMARK.md）。

export const dynamic = "force-dynamic";

const CATEGORY_LABEL: Record<string, string> = {
  cex: "CEX · 中心化交易所",
  dex: "Chain DEX · 去中心化交易",
  casino: "Crypto Casino",
};

export default async function BrandPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const categories = ["cex", "dex", "casino"] as const;
  const platforms = await getPlatforms(locale);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        品牌总览
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
        31 家平台品牌牌均为 JB8.ai 二次设计（统一深蓝黑底、低饱和紫 + 冰蓝点缀；
        首字母标 + 文字字标 + 品牌主色点缀；统一圆角容器、统一字重、统一尺寸），
        不复制、不仿制官方图形商标。平台名称与商标归各自权利人所有。
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-slate-100">JB8.ai 自有品牌</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          星轨 Stellar Orbit：四角星芒 + JB8 几何结构 + 环绕星轨，科技紫 #7C5CFF、
          冰蓝与银白，克制国际化。深色底用 logo.svg / logo-light.svg，
          浅色底用 logo-dark.svg。
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="JB8.ai 横版 Logo（深色底）" className="h-16 w-auto rounded-xl bg-[#0B1220] px-3 py-2" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-dark.svg" alt="JB8.ai 横版 Logo（浅色底）" className="h-16 w-auto rounded-xl bg-white px-3 py-2" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-icon.svg" alt="JB8.ai 独立图标" className="h-16 w-16" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/favicon.svg" alt="JB8.ai Favicon" className="h-12 w-12" />
        </div>
      </section>

      {categories.map((category) => {
        const list = platforms.filter((p) => p.category === category);
        return (
          <section key={category} className="mt-10">
            <h2 className="text-xl font-semibold text-slate-100">
              {CATEGORY_LABEL[category]}（{list.length} 家）
            </h2>
            <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => (
                <article
                  key={p.slug}
                  className="card min-w-0 transition hover:border-[#7cc4ff]/40"
                >
                  <Link
                    href={`/${locale}/platform/${p.slug}`}
                    aria-label={p.name}
                    className="block overflow-hidden rounded-xl"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.logoPath || `/platforms/${p.slug}.svg`}
                      alt={`${p.name} 品牌牌`}
                      className="h-16 w-auto max-w-full transition hover:scale-105"
                    />
                  </Link>
                  <p className="mt-3 flex items-center gap-2 text-sm text-slate-400">
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: p.brandColor }}
                      aria-hidden="true"
                    />
                    品牌主色
                    <code className="text-xs text-slate-300">{p.brandColor}</code>
                  </p>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
