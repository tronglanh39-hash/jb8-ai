import type { MetadataRoute } from "next";
import { PLATFORMS } from "@/lib/data/platforms";
import { NEWS, SITES } from "@/lib/data/sites";
import { LOCALES, SITE_URL } from "@/app/[locale]/layout";

// Sitemap：8 语言首页 + 3 分类 + 全部平台 + 趣站 + 资讯（均按语言展开）。
// 平台数量以 lib/data/platforms 的 PLATFORMS 为准（需求文档列出 30 个具名平台，
// 第 31 个 Chain DEX 名额由后台配置确认，不在此擅自补入）。

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  const platforms = PLATFORMS as unknown as { slug: string }[];
  const sites = SITES as unknown as { slug: string }[];
  const news = NEWS as unknown as { slug: string }[];
  const types = ["cex", "dex", "casino"];

  for (const locale of LOCALES) {
    entries.push({
      url: `${SITE_URL}/${locale}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    });
    for (const type of types) {
      entries.push({
        url: `${SITE_URL}/${locale}/category/${type}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
    for (const p of platforms) {
      entries.push({
        url: `${SITE_URL}/${locale}/platform/${p.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
    entries.push({
      url: `${SITE_URL}/${locale}/sites`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    });
    for (const s of sites) {
      entries.push({
        url: `${SITE_URL}/${locale}/sites/${s.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
    entries.push({
      url: `${SITE_URL}/${locale}/news`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    });
    for (const n of news) {
      entries.push({
        url: `${SITE_URL}/${locale}/news/${n.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  return entries;
}
