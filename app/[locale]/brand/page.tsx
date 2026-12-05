import Link from "next/link";
import type { Metadata } from "next";
import { getPlatforms } from "@/lib/content";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getDb } from "@/lib/d1";
import { getSiteTexts, getBrandThemeCached, resolveBrandAssetUrl } from "@/lib/site-config";
import {
  LUMINOUS_LOGO_ANIMATED_URL,
  LUMINOUS_LOGO_ICON_URL,
  LUMINOUS_LOGO_URL,
} from "@/lib/brand-assets";
import { brandTitle, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { fmt, getPlatformCardStrings } from "@/lib/apps-strings";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";
import { asLocale } from "../layout";

// 品牌总览页（Server Component，force-dynamic）：全部平台品牌牌 +
// JB8.ai 自有品牌资产；平台列表从 D1 实时读。
// 品牌牌以官方 Logo 为准（能取到官方资源时原样展示）、取不到时为 JB8.ai
// 直接二次设计（首字母标 + 文字字标 + 品牌主色点缀），不复制官方图形商标；
// 平台名称与商标归各自权利人所有（见 docs/TRADEMARK.md 与
// docs/FUN_WEB_RESEARCH_20261127.md）。
// 文案（B 组 C-02）：全部走字典 brand 组新 key（docs/i18n-patch-b.json）；
// 分类标签复用 category 组；平台品牌牌 alt 复用 platformCard.brandAlt；
// 平台数量按 D1 实际条数填充，不写死数量。
// 后台覆盖（F 组 2026-11-26，B 组 G-1）：site_texts brand:* 已发布行优先
// 于字典（后台「内容编辑 → 全站文案 → 品牌页」，键见 TEXT_CATALOG），
// 无行时走字典；改完发布前台立即生效（force-dynamic，每次请求现取）。

export const dynamic = "force-dynamic";

/** 品牌页元数据（P0-1）：标题取词典 brand.title（brand:title 覆盖优先），描述取词典 seo.brandDesc。 */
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
    "brand",
    "title",
    texts.get("brand:title") ?? brandTitle(seoDict(d, "brand", "title", "Brand overview")),
  );
  const description = pickSeoCopy(
    texts,
    "brand",
    "description",
    seoDict(d, "seo", "brandDesc", "JB8.ai platform brand overview."),
  );
  return pageSeo({ locale, path: "/brand", title, description });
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

export default async function BrandPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dictionary;
  const d = dict as unknown as Dict;
  const texts = await getSiteTexts(getDb(), locale);
  const ov = (key: string, fallback: string): string =>
    texts.get(`brand:${key}`) ?? fallback;
  const cardStrings = getPlatformCardStrings(dict);
  const categories = ["cex", "dex", "casino", "fun-web"] as const;
  const platforms = await getPlatforms(locale);
  // F1（N03）：分类标题以 D1 platform_categories 为准（本地化短名），
  // 词典只作回退；新增分类名称永不为空。
  const displayMap = await getCategoryDisplayMap(getDb(), locale, dict);
  const displayLabel = (slug: string) =>
    displayMap.get(slug)?.label ?? categoryDisplayFallback(slug, locale, dict).label;
  // 品牌页 5 项（B 组 G-5 + 2026-12-04 发光款）：主 Logo 即 brand_theme.logo_url
  //（默认发光款横版 lockup）；另三张由 logo_dark_url / logo_icon_url /
  // favicon_url 配置，未配时用内置静态文件；第 5 项为发光款动态版视频展示。
  const theme = await getBrandThemeCached(getDb());
  const logoUrl = resolveBrandAssetUrl(theme.logo_url, LUMINOUS_LOGO_URL);
  const logoDarkUrl = resolveBrandAssetUrl(theme.logo_dark_url, "/brand/logo-dark.svg");
  const logoIconUrl = resolveBrandAssetUrl(theme.logo_icon_url, LUMINOUS_LOGO_ICON_URL);
  const faviconUrl = resolveBrandAssetUrl(theme.favicon_url, "/brand/favicon.svg");

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">
        {ov("title", t(d, "brand.title", "Brand overview"))}
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
        {fmt(ov("intro", t(d, "brand.intro", "All {count} platform brand cards are secondary designs by JB8.ai.")), {
          count: platforms.length.toLocaleString(locale),
        })}
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-slate-100">{ov("ownBrand", t(d, "brand.ownBrand", "JB8.ai brand"))}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          {ov("ownBrandDesc", t(d, "brand.ownBrandDesc", "Stellar Orbit: four-point starburst + JB8 geometric structure + orbiting star trail."))}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl} alt={ov("logoDarkAlt", t(d, "brand.logoDarkAlt", "JB8.ai horizontal logo (for dark backgrounds)"))} className="h-16 w-auto rounded-xl bg-[#0B1220] px-3 py-2" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoDarkUrl} alt={ov("logoLightAlt", t(d, "brand.logoLightAlt", "JB8.ai horizontal logo (for light backgrounds)"))} className="h-16 w-auto rounded-xl bg-white px-3 py-2" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoIconUrl} alt={ov("logoIconAlt", t(d, "brand.logoIconAlt", "JB8.ai standalone icon"))} className="h-16 w-16" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={faviconUrl} alt={ov("faviconAlt", t(d, "brand.faviconAlt", "JB8.ai Favicon"))} className="h-12 w-12" />
          {/* 发光款动态版（2026-12-04）：仅品牌页展示，循环静音自动播放 */}
          <video
            src={LUMINOUS_LOGO_ANIMATED_URL}
            aria-label="JB8.ai luminous logo (animated)"
            autoPlay
            muted
            loop
            playsInline
            className="h-16 w-auto rounded-xl bg-[#0B1220] px-3 py-2"
          />
        </div>
      </section>

      {categories.map((category) => {
        const list = platforms.filter((p) => p.category === category);
        return (
          <section key={category} className="mt-10">
            <h2 className="text-xl font-semibold text-slate-100">
              {fmt(ov("categoryHeading", t(d, "brand.categoryHeading", "{label} ({count})")), {
                label: displayLabel(category),
                count: list.length.toLocaleString(locale),
              })}
            </h2>
            <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => (
                <article
                  key={p.slug}
                  className="card min-w-0 transition hover:border-[#7cc4ff]/40"
                >
                  {/* 2026-11-30 修复轮 3（白瓷砖改细条——观感版）：瓷砖改由带留白的
                      外层容器承载（span bg-white + px-3 py-1.5），img 在里面
                      小一圈（max-h-8 + max-w-40、无 bg-white），字形四周有白边。
                      h-20 定高与品牌色一行基线对齐不动；深色 Logo 样式不变。 */}
                  <Link
                    href={`/${locale}/platform/${p.slug}`}
                    aria-label={p.name}
                    className="flex h-20 items-center justify-center overflow-hidden rounded-xl"
                  >
                    <span
                      className={
                        logoNeedsTextChip(p.slug)
                          ? "inline-flex items-center justify-center"
                          : logoNeedsLightChip(p.slug, p.logoPath)
                            ? "inline-flex items-center justify-center rounded-lg bg-white px-3 py-1.5"
                            : "inline-flex items-center justify-center"
                      }
                    >
                      {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
                          不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
                      {logoNeedsTextChip(p.slug) ? (
                        <LogoTextChip slug={p.slug} name={p.name} size="md" />
                      ) : (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveLogoPath(p.slug, p.logoPath)}
                            alt={fmt(cardStrings.brandAlt, { name: p.name })}
                            className={
                              logoNeedsLightChip(p.slug, p.logoPath)
                                ? "max-h-8 w-auto max-w-40 transition hover:scale-105"
                                : "max-h-16 w-auto max-w-full transition hover:scale-105"
                            }
                          />
                        </>
                      )}
                    </span>
                  </Link>
                  <p className="mt-3 flex items-center gap-2 text-sm text-slate-400">
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: p.brandColor }}
                      aria-hidden="true"
                    />
                    {t(d, "brand.brandColor", "Brand color")}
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
