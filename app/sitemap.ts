import type { MetadataRoute } from "next";
import { getArticles, getPlatforms, getSites } from "@/lib/content";
import { LOCALES, SITE_URL } from "@/app/[locale]/layout";

// Sitemap：9 语言首页 + 3 分类 + 全部平台 + 趣站 + 资讯（均按语言展开），
// 每条 URL 带全语言 hreflang alternates 与 canonical（自身）。
// 平台 / 趣站 / 资讯 slug 从 D1（lib/content.ts）实时读，无 D1 绑定时
// 回退静态种子；vi 已下线，不再收录（/vi 由 proxy 301 到 /zh-CN）。

export const dynamic = "force-dynamic";

function alternatesFor(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) {
    languages[locale] = `${SITE_URL}/${locale}${path}`;
  }
  return languages;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  const [platforms, sites, articles] = await Promise.all([
    getPlatforms("zh-CN"),
    getSites("zh-CN"),
    getArticles("zh-CN"),
  ]);
  const types = ["cex", "dex", "casino"];

  for (const locale of LOCALES) {
    entries.push({
      url: `${SITE_URL}/${locale}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
      alternates: { languages: alternatesFor("") },
    });
    for (const type of types) {
      entries.push({
        url: `${SITE_URL}/${locale}/category/${type}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: alternatesFor(`/category/${type}`) },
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
    entries.push({
      url: `${SITE_URL}/${locale}/sites`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
      alternates: { languages: alternatesFor("/sites") },
    });
    for (const s of sites) {
      entries.push({
        url: `${SITE_URL}/${locale}/sites/${s.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
        alternates: { languages: alternatesFor(`/sites/${s.slug}`) },
      });
    }
    entries.push({
      url: `${SITE_URL}/${locale}/news`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
      alternates: { languages: alternatesFor("/news") },
    });
    for (const n of articles) {
      entries.push({
        url: `${SITE_URL}/${locale}/news/${n.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
        alternates: { languages: alternatesFor(`/news/${n.slug}`) },
      });
    }
  }

  return entries;
}
