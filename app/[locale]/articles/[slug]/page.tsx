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
import { CMS_CATEGORY_LABELS, isRtlLocale, renderMarkdownToHtml } from "@/lib/cms-articles";
import {
  TOP5_COVER_ALT_ZH,
  TOP5_COVER_IMAGE,
  TOP5_SLUG,
  getTop5MockContent,
  parseBrandLinks,
  parseSponsorImages,
  parseStringArray,
  parseUpdateLog,
  resolveTop5Content,
  top5FallbackNotice,
  top5Hreflang,
  top5JsonLd,
} from "@/lib/top5-casinos";
import Top5CasinosArticle from "@/components/Top5CasinosArticle";
import AdSlot from "@/components/AdSlot";
import { articleJsonLd } from "@/lib/article-jsonld";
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
          images: [{ url: `${SITE_URL}${found.article.featured_image || TOP5_COVER_IMAGE}` }],
        },
      };
    }
    if (!ALLOW_TOP5_MOCK) {
      return {
        title: "文章 | JB8.ai",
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
        images: [{ url: `${SITE_URL}${TOP5_COVER_IMAGE}` }],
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
    return { title: "文章 | JB8.ai", alternates: { canonical: `${SITE_URL}/${l}/articles/${slug}`, languages } };
  }
  // B2（2026-11-30）：通用分支补 openGraph.url/images + twitter（照抄亚洲分支写法，
  // 数据源换成本文；featured_image 为空时不输出 images，避免拼出坏链接）。
  const coverUrl = found.article.featured_image ? `${SITE_URL}${found.article.featured_image}` : null;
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
      coverImage = found.article.featured_image || TOP5_COVER_IMAGE;
      coverAlt = found.article.image_alt || resolved.seo.title;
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
    const disclaimer =
      l === "zh-CN" || l === "zh-TW"
        ? "本文内容基于公开资料；品牌信息与优惠可能随时变更，请以官网条款为准。涉及博彩内容仅面向 18 岁以上成年人。"
        : "This article is based on public sources; brand information and offers may change — always check the official terms. Gambling content is for adults aged 18+ only.";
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
    author: article.author || "JB8.ai 编辑部",
    ...(article.featured_image ? { imageUrl: `${SITE_URL}${article.featured_image}` } : {}),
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
        <Link href={`/${l}/articles`} className="hover:underline">文章</Link>
        {" / "}
        {CMS_CATEGORY_LABELS[article.category as keyof typeof CMS_CATEGORY_LABELS] ?? article.category}
      </p>
      <h1 className="mt-3 text-3xl font-bold text-slate-100">{translation?.h1 || translation?.seo_title || article.slug}</h1>
      <p className="mt-3 text-sm text-slate-400">
        {article.author || "JB8.ai 编辑部"}
        {article.publish_at ? ` · ${article.publish_at.slice(0, 10)}` : ""}
        {article.view_count > 0 ? ` · ${article.view_count} 次阅读` : ""}
        {fallbackLocale ? ` · 该语言版本尚未发布，显示${fallbackLocale}版本` : ""}
      </p>
      {article.featured_image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={article.featured_image} alt={article.image_alt || translation?.h1 || article.slug} className="mt-6 w-full rounded-2xl object-cover" />
      ) : null}
      {translation?.body_markdown ? (
        <article
          className="prose-invert mt-6 space-y-4 text-[15px] leading-7 text-slate-200 [&_a]:text-[#7cc4ff] [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-100 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-100 [&_ul]:list-disc [&_ul]:ps-5"
          dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(translation.body_markdown) }}
        />
      ) : (
        <p className="mt-6 text-sm text-slate-400">该语言版本内容待发布。</p>
      )}
      {/* B3（2026-11-30）：广告位 D：资讯详情页（无投放时 AdSlot 自身隐藏，不留空白） */}
      <div className="mt-10">
        <AdSlot slot="D" locale={l} />
      </div>
      {platform ? (
        <section className="mt-10" aria-label="收录平台">
          <h2 className="text-lg font-bold text-slate-100">收录平台</h2>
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
              查看 {platform.name} 平台详情 →
            </Link>
          </p>
        </section>
      ) : null}
      {faq.length > 0 ? (
        <section className="mt-10" aria-label="常见问题">
          <h2 className="text-lg font-bold text-slate-100">常见问题</h2>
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
        <section className="mt-10" aria-label="相关链接">
          <h2 className="text-lg font-bold text-slate-100">相关链接</h2>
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
                  {link.title ?? link.url} ↗
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {article.risk_disclosure || article.affiliate_disclosure ? (
        <section className="mt-10 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-amber-200/90" aria-label="披露">
          {article.risk_disclosure ? <p>风险提示：{article.risk_disclosure}</p> : null}
          {article.affiliate_disclosure ? <p className="mt-1">{article.affiliate_disclosure}</p> : null}
        </section>
      ) : null}
    </main>
  );
}
