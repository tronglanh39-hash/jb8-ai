import type { MetadataRoute } from "next";
import { getPlatforms } from "@/lib/content";
import { LOCALES, SITE_URL } from "@/app/[locale]/layout";
import { pageAlternates } from "@/lib/seo";

// Sitemap（V3.8）：9 语言首页 + Web3 App 总览及 4 个类目 + 趣社区 +
// 全部平台详情（均按语言展开），每条 URL 带全语言 hreflang alternates 与 canonical（自身）。
// 旧路由已下线，不再收录：/category/**（→ /apps）、/sites/**（→ /community）、
// /news/**（→ /community，由 C 组 301）。
// 平台 slug 从 D1（lib/content.ts）实时读，无 D1 绑定时回退静态种子；
// vi 已下线，不再收录。

export const dynamic = "force-dynamic";

function alternatesFor(path: string): Record<string, string> {
  // P0-1：补 x-default（/en），与 lib/seo.ts pageAlternates 同口径。
  return pageAlternates("en", path).languages;
}

const APP_CATEGORIES = ["cex", "dex", "casino", "fun-web"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  const platforms = await getPlatforms("zh-CN");

  for (const locale of LOCALES) {
    entries.push({
      url: `${SITE_URL}/${locale}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
      alternates: { languages: alternatesFor("") },
    });
    entries.push({
      url: `${SITE_URL}/${locale}/apps`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
      alternates: { languages: alternatesFor("/apps") },
    });
    for (const type of APP_CATEGORIES) {
      entries.push({
        url: `${SITE_URL}/${locale}/apps/${type}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: alternatesFor(`/apps/${type}`) },
      });
    }
    entries.push({
      url: `${SITE_URL}/${locale}/community`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
      alternates: { languages: alternatesFor("/community") },
    });
    // 区块链浏览器首页（2026-12-01 CTO 定夺）：十语言展开，带全语言 hreflang。
    // 只收首页；?chain= 与地址/交易/区块结果页（动态无限页）不进 sitemap。
    entries.push({
      url: `${SITE_URL}/${locale}/explorer`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
      alternates: { languages: alternatesFor("/explorer") },
    });
    // 专题文章（2026-11-28 专题轮；2026-11-30 加三篇新 Top-5）：十语言展开，带全语言 hreflang。
    const TOP5_ARTICLE_SLUGS = [
      "top-5-asian-online-casinos-2026",
      "top-5-crypto-casinos-2026",
      "top-5-crypto-exchanges-2026",
      "top-5-adult-video-sites-2026",
    ];
    for (const slug of TOP5_ARTICLE_SLUGS) {
      entries.push({
        url: `${SITE_URL}/${locale}/articles/${slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: alternatesFor(`/articles/${slug}`) },
      });
    }
    for (const p of platforms) {
      entries.push({
        url: `${SITE_URL}/${locale}/platform/${p.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.7,
        alternates: { languages: alternatesFor(`/platform/${p.slug}`) },
      });
    }
  }

  return entries;
}
