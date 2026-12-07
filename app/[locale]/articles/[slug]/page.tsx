/**
 * 文章 CMS — 前台文章详情 /[locale]/articles/[slug]（内容运营第一阶段）。
 * SEO meta、H1/H2/H3 渲染、FAQ、相关内链、平台收录卡片位（复用 PlatformCard，
 * 如 BC.GAME 卡片链到 /[locale]/platform/bc-game）、作者与日期、风险与
 * Affiliate 披露；ar 时 RTL（外层 dir 由 [locale]/layout.tsx 承接，
 * 本文容器另加 dir 标记）。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/d1";
import { seededDisplayClicks } from "@/lib/display-views";
import { applyPlatformDisplayOverrides } from "../../../api/_lib/display-overrides";
import {
  getPublishedCmsArticleBySlug, getCmsPlatformCard, getTop5ExtraFields, faqOf, linksOf, keywordsOf,
} from "@/lib/cms-store";
import { isRtlLocale, renderMarkdownToHtml, resolveArticleDisclosureKey, resolveArticleImageAlt } from "@/lib/cms-articles";
import { channelLabel, getArticleChannels } from "@/lib/cms-categories";
import {
  TOP5_COVER_ALT_ZH,
  TOP5_COVER_IMAGE,
  TOP5_SLUG,
  getTop5MockContent,
  localizeTop5Author,
  parseBrandLinks,
  parseSponsorImages,
  parseStringArray,
  parseUpdateLog,
  resolveTop5Content,
  top5FallbackNotice,
  top5Hreflang,
  top5JsonLd,
} from "@/lib/top5-casinos";
import {
  TOP5_COVER_MANIFEST,
  TOP5_COVER_MANIFEST_BLACKGOLD,
  resolveArticleInfographicUrl,
  resolveTop5CoverImageUrl,
} from "@/lib/featured-covers";
import Top5CasinosArticle from "@/components/Top5CasinosArticle";
import { Suspense } from "react";
import AdSlot from "@/components/AdSlot";
import { articleJsonLd } from "@/lib/article-jsonld";
import { getDictionary } from "@/lib/i18n";
import { seoDict } from "@/lib/seo";
import { LOCALES, asLocale, SITE_URL } from "../../layout";
import PlatformCard from "../../apps/PlatformCard";
import CmsArticleView from "@/components/CmsArticleView";

export const dynamic = "force-dynamic";

/**
 * Mock 兜底仅限非生产环境（集成测试组 2026-11-28 修复）：
 * 旧逻辑在任何环境、只要 CMS 无已发布翻译就整页渲染 mock——生产上文章
 * 未发布/被撤回时也会返回 200 + mock 全文与 mock SEO，属于生产泄漏。
 * 生产环境（NODE_ENV=production）无 CMS 翻译时：metadata 走通用标题、
 * 页面走 notFound()（与其他 CMS 文章未发布时一致）；mock 仅在本地
 * 开发/构建期兜底。品牌视觉模块、FAQ 与比较表死数据已随 2026-11-28
 * 补漏删除；mock 仅保留正文/SEO/图片等本地兜底字段，见 lib/top5-casinos.ts。
 */
const ALLOW_TOP5_MOCK = process.env.NODE_ENV !== "production";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const l = asLocale(locale);
  const db = getDb();
  // 无译文时的 fallback 标题走词典 seo.articlesTitle（十语言均有），不再写死中文。
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  const fallbackTitle = seoDict(dict, "seo", "articlesTitle", "文章 | JB8.ai");
  // 专题页：CMS 优先；无 D1（本地开发/构建期）用 mock 兜底，线上 D1 存在时不用 mock。
  if (slug === TOP5_SLUG) {
    const found = db ? await getPublishedCmsArticleBySlug(db, slug, l) : null;
    if (found?.translation) {
      const extra = db ? await getTop5ExtraFields(db, found.article.id, l) : null;
      const resolved = resolveTop5Content({
        locale: l,
        cmsSeo: {
          title: found.translation.seo_title,
          description: found.translation.meta_description,
          keywords: keywordsOf(found.translation),
        },
        cmsBody: found.translation.body_markdown,
        cmsFaq: faqOf(found.translation),
        extra: extra
          ? {
              brand_links: parseBrandLinks(extra.brand_links_json),
              related_slugs: parseStringArray(extra.related_articles_json),
              update_log: parseUpdateLog(extra.update_log_json),
              subtitle: extra.subtitle ?? "",
              sponsor_images: parseSponsorImages(extra.sponsor_images_json),
            }
          : null,
        publishDate: found.article.publish_at?.slice(0, 10) ?? "2026-11-28",
        modifiedDate: found.article.updated_at?.slice(0, 10) ?? "2026-11-28",
        author: found.article.author || "JB8.ai 编辑部",
      });
      return {
        title: resolved.seo.title,
        description: resolved.seo.description,
        keywords: resolved.seo.keywords,
        alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages: top5Hreflang(SITE_URL) },
        openGraph: {
          title: resolved.seo.title,
          description: resolved.seo.description,
          type: "article",
          url: `${SITE_URL}/${l}/articles/${slug}`,
          images: [{ url: `${SITE_URL}${resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, found.article.featured_image || TOP5_COVER_IMAGE, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST))}` }],
        },
      };
    }
    if (!ALLOW_TOP5_MOCK) {
      return {
        title: fallbackTitle,
        alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages: top5Hreflang(SITE_URL) },
      };
    }
    const mock = getTop5MockContent(l);
    return {
      title: mock.seo.title,
      description: mock.seo.description,
      keywords: mock.seo.keywords,
      alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages: top5Hreflang(SITE_URL) },
      openGraph: {
        title: mock.seo.title,
        description: mock.seo.description,
        type: "article",
        url: `${SITE_URL}/${l}/articles/${slug}`,
        images: [{ url: `${SITE_URL}${resolveTop5CoverImageUrl(slug, l, TOP5_COVER_IMAGE, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST)}` }],
      },
    };
  }
  const found = db ? await getPublishedCmsArticleBySlug(db, slug, l) : null;
  // P0-1：手写语言数组改为 LOCALES，并补 x-default（其余不动，本页已是范本）。
  const languages: Record<string, string> = { "x-default": `${SITE_URL}/en/articles/${slug}` };
  for (const lang of LOCALES) {
    languages[lang] = `${SITE_URL}/${lang}/articles/${slug}`;
  }
  if (!found?.translation) {
    return { title: fallbackTitle, alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages } };
  }
  // B2（2026-11-30）：通用分支补 openGraph.url/images + twitter（照抄亚洲分支写法，
  // 数据源换成本文；featured_image 为空时不输出 images，避免拼出坏链接）。
  // 首图黑金接线：Top-5 文章按 slug+locale 取黑金版，非 Top-5 回退原封面。
  // 评测信息图非中文语种再走英文版（英文版 → 原图）；中文页恒用原中文图。
  const resolvedCover = resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, found.article.featured_image || null, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST));
  const coverUrl = resolvedCover ? `${SITE_URL}${resolvedCover}` : null;
  return {
    title: found.translation.seo_title || found.translation.h1,
    description: found.translation.meta_description,
    keywords: keywordsOf(found.translation),
    alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages },
    openGraph: {
      title: found.translation.seo_title || found.translation.h1,
      description: found.translation.meta_description,
      type: "article",
      url: `${SITE_URL}/${l}/articles/${slug}`,
      ...(coverUrl ? { images: [{ url: coverUrl }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: found.translation.seo_title || found.translation.h1,
      description: found.translation.meta_description,
      ...(coverUrl ? { images: [coverUrl] } : {}),
    },
  };
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const l = asLocale(locale);
  const db = getDb();
  const rtl = isRtlLocale(l);
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  const t = (key: string, fallback: string) => seoDict(dict, "articles", key, fallback);
  // 专题页：CMS 优先；无 D1（本地开发/构建期）用 mock 兜底渲染，不 404。
  if (slug === TOP5_SLUG) {
    const found = db ? await getPublishedCmsArticleBySlug(db, slug, l) : null;
    let resolved;
    let h1: string;
    let coverImage = TOP5_COVER_IMAGE;
    let coverAlt = "";
    let fallbackNotice: string | null = null;
    if (found?.translation) {
      const extra = db ? await getTop5ExtraFields(db, found.article.id, l) : null;
      resolved = resolveTop5Content({
        locale: l,
        cmsSeo: {
          title: found.translation.seo_title,
          description: found.translation.meta_description,
          keywords: keywordsOf(found.translation),
        },
        cmsBody: found.translation.body_markdown,
        cmsFaq: faqOf(found.translation),
        extra: extra
          ? {
              brand_links: parseBrandLinks(extra.brand_links_json),
              related_slugs: parseStringArray(extra.related_articles_json),
              update_log: parseUpdateLog(extra.update_log_json),
              subtitle: extra.subtitle ?? "",
              sponsor_images: parseSponsorImages(extra.sponsor_images_json),
            }
          : null,
        publishDate: found.article.publish_at?.slice(0, 10) ?? "2026-11-28",
        modifiedDate: found.article.updated_at?.slice(0, 10) ?? "2026-11-28",
        author: found.article.author || "JB8.ai 编辑部",
      });
      h1 = found.translation.h1 || resolved.seo.title;
      // 首图黑金接线：按 slug+locale 取黑金版（紫系回退、原封面兜底）。
      // 评测信息图非中文语种再走英文版（英文版 → 原图）；中文页恒用原中文图。
      coverImage = resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, found.article.featured_image || TOP5_COVER_IMAGE, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST)) || TOP5_COVER_IMAGE;
      // alt 回退：非中文页优先用当语言标题（库内 image_alt 为单值中文）。
      coverAlt = resolveArticleImageAlt(found.article.image_alt, h1, slug, l);
      if (found.fallbackLocale) {
        fallbackNotice = top5FallbackNotice(l, found.fallbackLocale);
      }
    } else if (ALLOW_TOP5_MOCK) {
      resolved = getTop5MockContent(l);
      h1 = resolved.seo.title;
      coverAlt = TOP5_COVER_ALT_ZH;
      if (resolved.bodyFallback) {
        fallbackNotice = top5FallbackNotice(l, "en");
      }
    } else {
      // 生产环境且 CMS 无已发布翻译：不渲染 mock，直接 404（与其它 CMS 文章一致）。
      notFound();
    }
    const related: { slug: string; title: string; summary: string }[] = [];
    if (db) {
      for (const relSlug of resolved.relatedSlugs) {
        const rel = await getPublishedCmsArticleBySlug(db, relSlug, l);
        if (rel?.translation) {
          related.push({
            slug: relSlug,
            title: rel.translation.h1 || rel.translation.seo_title || relSlug,
            summary: rel.translation.meta_description ?? "",
          });
        }
      }
    }
    const jsonLd = top5JsonLd({
      siteUrl: SITE_URL,
      locale: l,
      seo: resolved.seo,
      publishDate: resolved.publishDate,
      modifiedDate: resolved.modifiedDate,
      author: resolved.author,
      faq: resolved.faq,
    });
    // Top-5 专题为赌场文章：披露正文走词典 disclosureGambling（10 语种），
    // 替代原先仅 zh/en 双语分支的硬编码免责声明。
    const disclaimer = t("disclosureGambling", "18+。赌博可能成瘾并导致财产损失，请理性参与、量力而行；未成年人与禁赌地区居民不得参与。本文不构成任何参与建议，具体优惠信息以官方网站为准。");
    return (
      <div dir={rtl ? "rtl" : "ltr"}>
        {jsonLd.map((node, i) => (
          <script
            key={i}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
          />
        ))}
        {found ? <CmsArticleView slug={found.article.slug} /> : null}
        <Top5CasinosArticle
          content={resolved}
          locale={l}
          h1={h1}
          coverImage={coverImage}
          coverAlt={coverAlt}
          related={related}
          fallbackNotice={fallbackNotice}
          disclaimer={disclaimer}
        />
      </div>
    );
  }
  const found = db ? await getPublishedCmsArticleBySlug(db, slug, l) : null;
  if (!found) notFound();
  const { article, translation, fallbackLocale } = found;
  // 眉标：频道标签（先读 DB 频道，再同步取标签；无库时回退种子）。
  const categoryLabel = channelLabel(await getArticleChannels(db), article.category, l);
  const faq = faqOf(translation);
  const internalLinks = linksOf(translation, "internal_links_json");
  const externalSources = linksOf(translation, "external_sources_json");
  const platform = article.platform_card_slug && db ? await getCmsPlatformCard(db, article.platform_card_slug, l) : null;
  // 收录卡片展示点击数：手动锁定值优先，否则按 slug 生成的展示点击种子默认值（300–1200）；
  // 与分类页/总览页同口径。无库或覆盖失败时退回种子值；真实点击（platform_clicks）不在此显示。
  let platformDisplayClicks = platform ? seededDisplayClicks(platform.slug) : 0;
  if (platform && db) {
    try {
      await applyPlatformDisplayOverrides(db, [platform]);
      platformDisplayClicks = (platform as { displayClicks?: number }).displayClicks ?? seededDisplayClicks(platform.slug);
    } catch {
      // 覆盖失败不阻塞前台，展示点击数保持种子值。
    }
  }
  // B2（2026-11-30）：通用分支 JSON-LD（lib/article-jsonld.ts，不复用写死亚洲篇的 top5JsonLd）。
  // 首图黑金接线：Top-5 文章按 slug+locale 取黑金版，非 Top-5 回退原封面。
  // 评测信息图非中文语种再走英文版（英文版 → 原图）；中文页恒用原中文图。
  const heroImage = resolveArticleInfographicUrl(slug, l, resolveTop5CoverImageUrl(slug, l, article.featured_image || null, TOP5_COVER_MANIFEST_BLACKGOLD, TOP5_COVER_MANIFEST));
  const genericJsonLd = articleJsonLd({
    siteUrl: SITE_URL,
    locale: l,
    slug,
    seo: {
      title: translation?.seo_title || translation?.h1 || article.slug,
      description: translation?.meta_description ?? "",
    },
    publishDate: article.publish_at?.slice(0, 10) ?? "2026-11-30",
    modifiedDate: article.updated_at?.slice(0, 10) ?? "2026-11-30",
    author: article.author || undefined,
    ...(heroImage ? { imageUrl: `${SITE_URL}${heroImage}` } : {}),
  });
  return (
    <main dir={rtl ? "rtl" : "ltr"} className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8 sm:px-6">
      {genericJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <CmsArticleView slug={article.slug} />
      <p className="text-xs text-[#7cc4ff]">
        <Link href={`/${l}/articles`} className="hover:underline">{t("backToArticles", "文章")}</Link>
        {" / "}
        {categoryLabel}
      </p>
      <h1 className="mt-3 text-3xl font-bold text-slate-100">{translation?.h1 || translation?.seo_title || article.slug}</h1>
      <p className="mt-3 text-sm text-slate-400">
        {[
          localizeTop5Author(article.author || "JB8.ai 编辑部", l),
          article.publish_at ? article.publish_at.slice(0, 10) : "",
          article.view_count > 0 ? `${article.view_count} ${t("reads", "次阅读")}` : "",
          fallbackLocale ? t("fallbackNotice", "该语言版本尚未发布，显示{locale}版本").replace("{locale}", fallbackLocale) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {heroImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={heroImage} alt={resolveArticleImageAlt(article.image_alt, translation?.h1, article.slug, l)} className="mt-6 w-full rounded-2xl object-cover" />
      ) : null}
      {translation?.body_markdown ? (
        <article
          className="prose-invert mt-6 space-y-4 text-[15px] leading-7 text-slate-200 [&_a]:text-[#7cc4ff] [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-100 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-100 [&_ul]:list-disc [&_ul]:ps-5"
          dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(translation.body_markdown) }}
        />
      ) : (
        <p className="mt-6 text-sm text-slate-400">{t("pendingNotice", "该语言版本内容待发布。")}</p>
      )}
      {/* B3（2026-11-30）：广告位 D：资讯详情页（无投放时 AdSlot 自身隐藏，不留空白） */}
      {/* E1 同款（2026-12-03）：AdSlot 的广告取数（getAdForSlot，D1 读）包进
          Suspense，文章内容先流出、广告随后补位；不包时广告读数阻塞整页流式输出。
          本页 dynamic = "force-dynamic"（CMS 内容须实时读库）保持不变——本次只隔离
          广告读数，不改缓存语义；广告在正文之下，fallback=null 无可见占位。
          注：2026-12-03 前 getAdForSlot 经 requestDevice() 读 headers()；
          detail-headers-root-fix lane 已删 requestDevice()，
          lib/content.ts 不再引入 next/headers，渲染期不再读请求头。 */}
      <div className="mt-10">
        <Suspense fallback={null}>
          <AdSlot slot="D" locale={l} />
        </Suspense>
      </div>
      {platform ? (
        <section className="mt-10" aria-label={t("platformsSection", "收录平台")}>
          <h2 className="text-lg font-bold text-slate-100">{t("platformsSection", "收录平台")}</h2>
          <div className="mt-4">
            <PlatformCard
              locale={l}
              platform={platform}
              rating={null}
              reviewCount={0}
              clicks={platformDisplayClicks}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            <Link href={`/${l}/platform/${platform.slug}`} className="text-[#7cc4ff] hover:underline">
              {t("viewPlatformDetails", "查看 {name} 平台详情").replace("{name}", platform.name)}{" "}<span className="dir-arrow" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
            </Link>
          </p>
        </section>
      ) : null}
      {faq.length > 0 ? (
        <section className="mt-10" aria-label={t("faqSection", "常见问题")}>
          <h2 className="text-lg font-bold text-slate-100">{t("faqSection", "常见问题")}</h2>
          <dl className="mt-4 space-y-4">
            {faq.map((item, i) => (
              <div key={i} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <dt className="text-sm font-semibold text-slate-100">{item.q}</dt>
                <dd className="mt-1 text-sm leading-6 text-slate-300">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {internalLinks.length > 0 || externalSources.length > 0 ? (
        <section className="mt-10" aria-label={t("linksSection", "相关链接")}>
          <h2 className="text-lg font-bold text-slate-100">{t("linksSection", "相关链接")}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {internalLinks.map((link, i) => (
              <li key={`in-${i}`}>
                <Link href={link.url ?? "#"} className="text-[#7cc4ff] hover:underline">
                  {link.text ?? link.url}
                </Link>
              </li>
            ))}
            {externalSources.map((link, i) => (
              <li key={`ex-${i}`}>
                <a href={link.url ?? "#"} target="_blank" rel="noreferrer" className="text-[#7cc4ff] hover:underline">
                  {link.title ?? link.url}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {article.risk_disclosure || article.affiliate_disclosure ? (
        <section className="mt-10 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-amber-200/90" aria-label={t("disclosureLabel", "披露")}>
          {article.risk_disclosure ? <p>{t("riskLabel", "风险提示：")}{t(resolveArticleDisclosureKey(article.category), "本文仅为资讯梳理，不构成投资建议。加密货币价格波动剧烈，请自行核实最新行情与来源。")}</p> : null}
          {article.affiliate_disclosure ? <p className="mt-1">{t("affiliateDisclosure", "本文品牌官网链接现为公开官方链接；后续可能更换为推广链接，通过链接访问品牌，JB8.ai 可能获得佣金，不影响你的费用与本文结论。具体优惠信息以官方网站为准。")}</p> : null}
        </section>
      ) : null}
    </main>
  );
}
