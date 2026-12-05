import type { MetadataRoute } from "next";
import { getArticles, getPlatforms } from "@/lib/content";
import { getDb } from "@/lib/d1";
import { edgeCacheGet, edgeCachePut } from "@/lib/edge-cache";
import { LOCALES } from "@/lib/i18n";
import { getLegalSlugs } from "@/lib/legal-content";
import { buildGameSitemapEntries } from "@/lib/games-seo";
import { SITE_URL, pageAlternates } from "@/lib/seo";

// Sitemap（V3.8）：十语言首页 + Web3 App 总览及 4 个类目 + JB8 游戏列表页 +
// 游戏详情页 + 评测 hub + 品牌总览 + 法律页 +
// 全部平台详情（均按语言展开），每条 URL 带全语言 hreflang alternates 与 canonical（自身）。
// 2026-12-05 趣社区下架阶段 2：/community 列表页条目已移除（路由随 A lane 删除），
// 社区帖子详情自阶段 1 起已不再收录；游戏条目由 lib/games-seo.ts 接线。
// 旧路由已下线，不再收录：/category/**（→ /apps）、/sites/**（→ /community）、
// /news/**（→ /community，由 C 组 301）。
// 平台 slug 从 D1（lib/content.ts）实时读，无 D1 绑定时回退静态种子；
// vi 已下线，不再收录。
// 文章（2026-12-01，SEO 走查 P3）：已发布文章从 D1 动态读（getArticles，
// 只含 status='published' 且未删除、非 legal 的行），12-03 起发布的
// Phase B 文章自动进 sitemap，不再写死 slug；草稿/已删/legal 不进。
// lastmod（2026-12-01，SEO 走查 P4）：一律用行真实时间（平台 updated_at、
// 文章 updated_at ?? publish_at），静态页（首页/总览/类目/JB8 游戏/浏览器/
// 文章索引）无行时间，不输出 lastmod，不再用请求时时间戳。

export const dynamic = "force-dynamic";

function alternatesFor(path: string): Record<string, string> {
  // P0-1：补 x-default（/en），与 lib/seo.ts pageAlternates 同口径。
  return pageAlternates("en", path).languages;
}

/** sqlite 'YYYY-MM-DD HH:MM:SS'（UTC）或 ISO 串 → Date；无效/空 → undefined（不输出 lastmod）。 */
function toLastMod(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const iso = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

const APP_CATEGORIES = ["cex", "dex", "casino", "fun-web"] as const;

/** sitemap 边缘缓存（2026-12-02 后端审计 P1）：原 force-dynamic 每次请求
 * 全量重建（2 次 D1 查询 + 约 620 条 ×10 语言 alternates），爬虫反复抓
 * 持续烧 CPU。TTL 3600 秒：新平台/文章最迟 1 小时进 sitemap（sitemap
 * 本就按天级更新）。条目 JSON 可序列化，lastModified 读回时恢复为 Date。
 * 不用 unstable_cache：vitest 里无 Next 增量缓存会抛错（部署阻塞 1 号
 * 同款问题），而 caches.default 在测试环境未定义时守卫直接回落直算。
 * 仍保留 force-dynamic：部署后首次请求读实时 D1，不吃构建期种子快照。 */
const SITEMAP_EDGE_KEY = "sitemap:v1";
const SITEMAP_EDGE_TTL_S = 3600;

type SitemapEntryJson = Omit<MetadataRoute.Sitemap[number], "lastModified"> & {
  lastModified?: string;
};

function toJson(entries: MetadataRoute.Sitemap): SitemapEntryJson[] {
  return entries.map((e) => ({
    ...e,
    lastModified:
      e.lastModified instanceof Date ? e.lastModified.toISOString() : e.lastModified,
  }));
}

function fromJson(entries: SitemapEntryJson[]): MetadataRoute.Sitemap {
  return entries.map((e) => ({
    ...e,
    lastModified:
      typeof e.lastModified === "string" ? new Date(e.lastModified) : e.lastModified,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cached = await edgeCacheGet<SitemapEntryJson[]>(SITEMAP_EDGE_KEY);
  if (cached) return fromJson(cached);
  const entries = await buildSitemapEntries();
  await edgeCachePut(SITEMAP_EDGE_KEY, toJson(entries), SITEMAP_EDGE_TTL_S);
  return entries;
}

async function buildSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  const db = getDb();
  // 2026-12-05 趣社区下架阶段 2：/community 列表页条目随路由删除一并移除；
  // 游戏条目（列表页 + 已发布游戏详情页，全语种）由 lib/games-seo.ts 接线。
  const [platforms, articles, legalSlugs, gameEntries] = await Promise.all([
    getPlatforms("zh-CN"),
    getArticles("zh-CN"),
    getLegalSlugs(db),
    buildGameSitemapEntries(db),
  ]);

  for (const locale of LOCALES) {
    entries.push({
      url: `${SITE_URL}/${locale}`,
      changeFrequency: "daily",
      priority: 1,
      alternates: { languages: alternatesFor("") },
    });
    entries.push({
      url: `${SITE_URL}/${locale}/apps`,
      changeFrequency: "daily",
      priority: 0.9,
      alternates: { languages: alternatesFor("/apps") },
    });
    for (const type of APP_CATEGORIES) {
      entries.push({
        url: `${SITE_URL}/${locale}/apps/${type}`,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: alternatesFor(`/apps/${type}`) },
      });
    }
    // 区块链浏览器首页（2026-12-01 CTO 定夺）：十语言展开，带全语言 hreflang。
    // 只收首页；?chain= 与地址/交易/区块结果页（动态无限页）不进 sitemap。
    entries.push({
      url: `${SITE_URL}/${locale}/explorer`,
      changeFrequency: "daily",
      priority: 0.8,
      alternates: { languages: alternatesFor("/explorer") },
    });
    // 文章索引页（真实路由 app/[locale]/articles/page.tsx；文章 JSON-LD
    // 面包屑即指此处）：十语言展开，带全语言 hreflang。
    entries.push({
      url: `${SITE_URL}/${locale}/articles`,
      changeFrequency: "daily",
      priority: 0.8,
      alternates: { languages: alternatesFor("/articles") },
    });
    // 评测 hub（SEO 走查 P1-3）：六维评测核心页，十语言展开，带全语言 hreflang。
    entries.push({
      url: `${SITE_URL}/${locale}/evaluation`,
      changeFrequency: "daily",
      priority: 0.9,
      alternates: { languages: alternatesFor("/evaluation") },
    });
    // 品牌总览页（/brand）：可索引，十语言展开，带全语言 hreflang。
    entries.push({
      url: `${SITE_URL}/${locale}/brand`,
      changeFrequency: "weekly",
      priority: 0.7,
      alternates: { languages: alternatesFor("/brand") },
    });
    // 法律页（/legal/[page]）：内置 7 个 slug + 库内已发布 legal 文章，十语言展开。
    for (const slug of legalSlugs) {
      entries.push({
        url: `${SITE_URL}/${locale}/legal/${slug}`,
        changeFrequency: "monthly",
        priority: 0.5,
        alternates: { languages: alternatesFor(`/legal/${slug}`) },
      });
    }
    // 已发布文章（动态读库，见文件头 P3）：十语言展开，带全语言 hreflang。
    for (const a of articles) {
      entries.push({
        url: `${SITE_URL}/${locale}/articles/${a.slug}`,
        lastModified: toLastMod(a.updatedAt || a.publishedAt),
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: alternatesFor(`/articles/${a.slug}`) },
      });
    }
    for (const p of platforms) {
      entries.push({
        url: `${SITE_URL}/${locale}/platform/${p.slug}`,
        lastModified: toLastMod(p.updatedAt),
        changeFrequency: "weekly",
        priority: 0.7,
        alternates: { languages: alternatesFor(`/platform/${p.slug}`) },
      });
    }
  }

  // JB8 游戏（2026-12-05 趣社区下架阶段 2 + 阶段 3 整合）：
  // 列表页 /games（10 语种，daily/0.8）+ 已发布游戏详情页（weekly/0.7）；
  // 空库时只出 10 条列表页条目，绝不编造游戏 URL。
  for (const g of gameEntries) {
    const isList = g.path === "/games";
    entries.push({
      url: `${SITE_URL}/${g.locale}${g.path}`,
      changeFrequency: isList ? "daily" : "weekly",
      priority: isList ? 0.8 : 0.7,
      alternates: { languages: alternatesFor(g.path) },
    });
  }

  return entries;
}
