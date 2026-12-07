import { Suspense } from "react";
import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import LogoTrack from "@/components/LogoTrack";
import HeroVisual from "@/components/HeroVisual";
import SearchBox from "@/components/SearchBox";
import { getHomeData, type ContentOfficialPost } from "@/lib/content";
import FeaturedLive from "@/components/home/FeaturedLive";
import LatestArticlesSection from "@/components/home/LatestArticlesSection";
import AnnouncementsSection from "@/components/home/AnnouncementsSection";
import FeaturedArticleImage from "@/components/home/FeaturedArticleImage";
import SolarSystemSection from "@/components/home/SolarSystemSection";
import GlobeHomeMount from "@/components/globe/GlobeHomeMount";
import { buildUpdatesLabels } from "@/components/evaluation/updates-labels";
import {
  getLiveFeaturedItems,
  STATIC_FEATURED_ARTICLE_SLUGS,
  type FeaturedFeedItem,
} from "@/lib/featured-feed";
import {
  dedupeBySlug,
  excludePostsMatchingArticles,
  getFeaturedArticleCards,
  getFeaturedArticleCardsBySlugs,
  type FeaturedArticleCard,
} from "@/lib/cms-store";
import { channelLabelsBySlug, getArticleChannels } from "@/lib/cms-categories";
import { top5HomeCard } from "@/lib/top5-casinos";
import { getDb } from "@/lib/d1";
import { getDictionary, type Dictionary, type Locale } from "@/lib/i18n";
import { getMarketSnapshot, getMarketConfig, DEFAULT_REFRESH_SECONDS } from "@/lib/market";
import { getHomeLayout, getSiteTexts, getHomeCarouselCategories, getHomeFeaturedRewardCategories, type HomeModule } from "@/lib/site-config";
import { SITE_URL, pageSeo } from "@/lib/seo";
import { websiteJsonLd } from "@/lib/page-jsonld";
import { getFeaturedRewards, type FeaturedReward } from "@/lib/rewards";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import {
  fmt,
  getHomeRewardsStrings,
  getPlatformCardStrings,
} from "@/lib/apps-strings";
import { asLocale, LOCALES } from "../layout";

// 首页（V3.8 P0-1 重构，Server Component，短缓存 revalidate = 60：
// D1 内容每 60 秒刷新一次；后台改动由各写接口成功后调 revalidateHome()
//（app/api/admin/_lib.ts）主动失效各语言首页 page + layout 缓存，
// 保存后下一请求即见新内容，不等 60 秒（F 组 2026-11-26 接入）。
// 自上而下（顺序由后台 page_layouts.home 控制，默认）：
//   链上搜索区 → JB8 Web3 Partners 轮播 → 实时价格 →
//   奖励精选 → 资讯精选（CMS 站内公告）→ 社区生态（只显示已配置链接的社区）→ 页脚。
//   （A 组 2026-11-27：实时价格移到奖励精选之上，见 migration-020；
//    用户 2026-11-28 02:00 决定：首页「分类」四卡片区块（categories，
//    Crypto CEX / Chain DEX / Crypto Casino / Fun Web）从首页移除，
//    见 migration-024；分类页 /[locale]/apps 与 /[locale]/apps/[category]
//    及 Web3 App 总览不受影响。）
// 趣站前台入口已全部移除（V3.8：Fun Sites 分享取消）；旧资讯路由 /news/** 由阶段 2 301 到 /articles。
// 奖励精选（E 组，2026-11-27 大扩容）：奖励精选只取 platform_rewards 已发布行，
// 无有效奖励时整区隐藏；该区为 page_layouts.home 的模块，后台可调顺序/显隐。
//
// 性能：首屏只等词典 + 一次 getHomeData（一次种子检查、一次并行查询取齐
// 平台/社区/官方帖，见 lib/content.ts）；价格由下方 PricesSection 在服务端
// 取一次真实快照直出（与 /api/market 共用 lib/market.ts 的 30 秒缓存，
// 不走 /api/content——content 接口不含行情快照），4 秒内取不到则退回客户端
// 拉取 + 骨架屏，不阻塞首屏其余模块（外层 Suspense 隔离）；客户端 30 秒刷新。

export const revalidate = 60;

// E1 跟进（2026-12-03）：[locale] 无 generateStaticParams 时路由为 ƒ Dynamic，
// 客户端预取只取到 loading.tsx 边界，前进导航每次现算 1–2 秒（部署 #5 后实测
// 骨架屏仍在；RSC 载荷连续两次请求均重渲染，未命中增量缓存）。
// 10 语言全部预生成后路由为静态，全量预取、导航即时；revalidate=60 保留，
// 后台改动仍由 revalidateHome() 主动失效。构建时无 D1，用种子数据预渲染，
// 上线后 60 秒内以后台/生产数据重验证为准。
export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

/**
 * 首页元数据（P0-1：原布局级 generateMetadata 下放至此；布局不再输出
 * title/description/canonical，避免子页误继承）。
 * 文案接线（2026-11-26）：后台文字编辑器 home.hero_title / home.hero_subtitle
 * 已发布时覆盖 metadata；无已发布行时用词典 hero 组。
 * 首页大标题行本身是品牌字 "JB8.ai"，不是 hero.title，故此处只接 metadata。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const [dictRaw, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDb(), locale),
  ]);
  const dict = dictRaw as unknown as Record<string, unknown>;
  const hero = (dict.hero ?? {}) as Record<string, unknown>;
  const title =
    texts.get("home:hero_title") ??
    (typeof hero.title === "string" ? hero.title : "JB8.ai");
  const description =
    texts.get("home:hero_subtitle") ??
    (typeof hero.subtitle === "string"
      ? hero.subtitle
      : "JB8.ai — Global Web3 portal.");
  return pageSeo({ locale, path: "", title, description });
}

// TTFB（B 轮 2026-11-28）：专题卡片查询原来在主 Promise.all 之后串行 await
//（文章 1 次 + 翻译最多 3 次 D1 查询），现抽成 getFeaturedArticles 并进
// Promise.all 与首页数据并行；行为不变（无 D1 时开发环境用 mock 卡片，
// 生产无 D1 时不展示；查询失败返回 []）。

// 注意（失效机制）：后台写接口（app/api/admin/*）改完首页可见数据后
// 调 revalidateHome()（见 app/api/admin/_lib.ts）主动失效各语言首页
// page + layout 缓存，保存后下一请求即生效；revalidate = 60 只作兜底
//（无主动失效时最迟 60 秒可见）。不要把本页改回 force-dynamic——
// 全站 force-dynamic 是此前点击卡顿的根因。

type Dict = Record<string, unknown>;

// 资讯精选纳入已发布专题文章（2026-11-28 专题轮；P2-2 改为已发布列表）：
// 只读 CMS 已发布行（publish_at 倒序，最多 4 篇），按 slug 去重；
// 无 D1（本地开发）时用专题 mock 卡片；线上 D1 有库但文章未发布时
// 为 []，该区保持原有官方帖逻辑不变。未批准的草稿绝不出现。
async function getFeaturedArticles(locale: Locale): Promise<FeaturedArticleCard[]> {
  try {
    const db = getDb();
    if (db) {
      // 静态例外文章（STATIC_FEATURED_ARTICLE_SLUGS，2026-12-03 起只剩
      // 3 篇 top-5）按 slug 直取并入——只靠 publish_at 倒序
      // 前 4 篇取数时，老文章会被新文章挤出窗口，静态区会变空。
      // 合并顺序：倒序前 4 篇在前（现有行为不变），静态集按常量顺序补齐，
      // 同 slug 只留首次出现。
      const [recent, statics] = await Promise.all([
        getFeaturedArticleCards(db, locale, 4),
        getFeaturedArticleCardsBySlugs(db, locale, STATIC_FEATURED_ARTICLE_SLUGS),
      ]);
      return dedupeBySlug([...recent, ...statics]);
    }
    if (process.env.NODE_ENV !== "production") {
      // 无 D1（本地开发）时用专题 mock 卡片；生产环境无 D1 时不展示 mock 卡片
      //（集成测试组 2026-11-28，与文章页 mock 生产泄漏修复同口径）。
      const mock = top5HomeCard(locale);
      return [{ ...mock, category: "casino", imageUrl: null }];
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * 资讯精选实时流首屏（只读 published 行，静态例外文章与置顶帖除外）。
 * 取数失败（无 D1 / 查询异常）返回 []，不阻塞首屏其余模块；
 * 客户端 FeaturedLive 仍会挂载，SSE/轮询恢复后可补到新内容。
 */
async function getLiveFeaturedItemsSafe(locale: Locale): Promise<FeaturedFeedItem[]> {
  try {
    const db = getDb();
    if (!db) return [];
    return await getLiveFeaturedItems(db, locale);
  } catch {
    return [];
  }
}

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

function formatDate(value: string | undefined, locale: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(locale);
}

function CardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mb-3 h-6 w-32 rounded bg-white/[0.06]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 rounded-2xl bg-white/[0.06]" />
        ))}
      </div>
    </div>
  );
}

// 首屏之下才出现的组件，懒加载（不在首屏 JS 里）。
const AdSlot = dynamic(() => import("@/components/AdSlot"), {
  loading: () => (
    <div aria-hidden="true" className="h-24 animate-pulse rounded-2xl bg-white/[0.04]" />
  ),
});
const CommunityBar = dynamic(() => import("@/components/CommunityBar"), {
  loading: () => (
    <div aria-hidden="true" className="h-11 animate-pulse rounded-full bg-white/[0.04]" />
  ),
});
// P0-4：去掉 dynamic() 的 loading——此前同一骨架屏被三层渲染
//（本页 Suspense fallback → dynamic loading → PriceBoard 内 loading），
// 首屏之上改静态 import 等价：无 loading 时动态 chunk 加载中回落到最近的
// Suspense 边界（下方 prices 模块的定高占位），骨架屏只由 PriceBoard
// 内部在真正加载时渲染一次。
const PriceBoard = dynamic(() => import("@/components/PriceBoard"));

// 行情区（B 组 2026-11-25）：服务端先取一次真实行情快照直出，首屏不再空白
// 等客户端 fetch；4 秒内取不到（上游慢/不可用）返回 null，PriceBoard 退回
// 客户端拉取 + 骨架屏。快照与 /api/market 共用 lib/market.ts 的缓存，
// 币种清单与刷新间隔取后台市场配置（G3，默认 30 秒）。
async function PricesSection({ dict, locale }: { dict: Dict; locale: Locale }) {
  let initialData: Awaited<ReturnType<typeof getMarketSnapshot>> | null = null;
  let refreshMs = DEFAULT_REFRESH_SECONDS * 1000;
  try {
    const config = await getMarketConfig(getDb());
    refreshMs = config.refreshSeconds * 1000;
    const snapshot = getMarketSnapshot(false, config).catch(() => null);
    initialData = await Promise.race([
      snapshot,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
  } catch {
    initialData = null;
  }
  return (
    <section className="mt-12">
      <PriceBoard dict={dict} initialData={initialData ?? undefined} locale={locale} refreshMs={refreshMs} />
    </section>
  );
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  // 导航排布与首页数据并行取：排布来自后台 page_layouts，数据一次取齐。
  // 文案 Map 与 layout 共用同一请求缓存（getSiteTexts），本次渲染只查
  // 一次 site_texts；下文 ov() 逐条取、缺失时用词典原有文案兜底。
  // 轮播与奖励精选的分类范围来自后台 system_settings（A 组 2026-11-27，
  // 默认只含 cex / dex / casino 三类，Fun Web 不进轮播与奖励精选）。
  // 专题卡片查询也在同一批并行（B 轮 2026-11-28 TTFB：此前串行在后）。
  const [layoutModules, home, texts, carouselCategories, featuredRewardCategories, featuredArticles, liveFeaturedItems, articleChannels] = await Promise.all([
    getHomeLayout(getDb()),
    getHomeData(locale),
    getSiteTexts(getDb(), locale),
    getHomeCarouselCategories(getDb()),
    getHomeFeaturedRewardCategories(getDb()),
    getFeaturedArticles(locale),
    getLiveFeaturedItemsSafe(locale),
    getArticleChannels(getDb()),
  ]);
  // 频道标签（DB 频道，旧库回退种子）；OfficialSection 的眉标优先用它，
  // 词典 articleCategory 组作回退（旧分类名亦可由词典兜底）。
  const channelLabels = channelLabelsBySlug(articleChannels, locale);
  const { platforms, communities, officialPosts } = home;
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;

  // 价格板在 components/PriceBoard.tsx（不在本次文件范围内）：标题
  // home.prices 与加载文案 common.loading 改走这里拼好的词典副本，
  // PriceBoard 本身不改。home.prices_title → dict home.prices。
  const homeDict = (dict.home ?? {}) as Record<string, unknown>;
  const marketDict = (dict.market ?? {}) as Record<string, unknown>;
  const pricesDict: Dict = {
    ...dict,
    home: {
      ...homeDict,
      prices: ov("home", "prices_title", t(dict, "home.prices", "Live Prices")),
    },
    market: {
      ...marketDict,
      loading: ov(
        "common",
        "loading",
        t(dict, "market.loading", "Loading prices…"),
      ),
    },
  };

  const hero = (
    <HeroVisual>
      <section className="py-6 text-center sm:py-8">
      <h1 className="hero-line text-4xl font-extrabold tracking-[0.02em] sm:text-[40px]" style={{ "--hdelay": "0ms" } as React.CSSProperties}>
        {/* 方案 A（2026-12-04 用户选定）：发光水晶主星标置于词标上方 + 轨道环，与发光 Logo 同源 */}
        <span aria-hidden="true" className="mb-1 block sm:mb-2">
          <svg viewBox="0 0 120 120" className="hero-star-breathe mx-auto h-14 w-14 sm:h-20 sm:w-20">
            <defs>
              <linearGradient id="heroWordmarkStar" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#8B7CFF" />
                <stop offset="55%" stopColor="#A8C8FF" />
                <stop offset="100%" stopColor="#7FB2FF" />
              </linearGradient>
              <filter id="heroWordmarkStarGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <ellipse
              cx="60"
              cy="60"
              rx="52"
              ry="17"
              fill="none"
              stroke="url(#heroWordmarkStar)"
              strokeWidth="1.5"
              opacity="0.65"
              className="hero-orbit-spin"
              transform="rotate(-24 60 60)"
            />
            <path
              d="M60 10l12 38L110 60l-38 12L60 110l-12-38L10 60l38-12L60 10z"
              fill="url(#heroWordmarkStar)"
              filter="url(#heroWordmarkStarGlow)"
            />
          </svg>
        </span>
        <span className="bg-gradient-to-br from-[#6A4FE0] via-[#8B7CFF] to-[#A8C8FF] bg-clip-text text-transparent [filter:drop-shadow(0_0_24px_rgba(106,79,224,0.55))_drop-shadow(0_0_64px_rgba(106,79,224,0.25))]">
          JB8.ai
        </span>
      </h1>
      <p className="hero-line mx-auto mt-3 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg" style={{ "--hdelay": "80ms" } as React.CSSProperties}>
        {ov(
          "home",
          "hero_subtitle",
          t(
            dict,
            "hero.subtitle",
            "Global Web3 portal: CEX, DEX and Crypto Casino directory, multi-chain explorer and JB8 games.",
          ),
        )}
      </p>
      {/* 区块链搜索入口（max-w-4xl：完整 placeholder 约 531px，窄了会被裁切） */}
      <div className="hero-line mx-auto mt-4 max-w-4xl" style={{ "--hdelay": "160ms" } as React.CSSProperties}>
        <SearchBox
          locale={locale}
          placeholder={ov(
            "home",
            "search_placeholder",
            t(
              dict,
              "search.placeholder",
              "Enter a wallet address, transaction hash, block height, or token contract address…",
            ),
          )}
          placeholderShort={t(
            dict,
            "search.placeholder_short",
            "Search address, hash, block or contract…",
          )}
          strings={{
            button: t(dict, "search.button", "Search"),
            placeholder: t(
              dict,
              "search.placeholder",
              "Enter a wallet address, transaction hash, block height, or token contract address…",
            ),
            chain: t(dict, "search.chain", "Chain"),
            auto: t(dict, "search.auto", "Auto-detect"),
            siteSearch: t(dict, "search.siteSearch", "Site search"),
            ambiguousEthBsc: t(dict, "search.ambiguousEthBsc", ""),
          }}
        />
      </div>
      {/* P1 E-7：首页搜索框输入格式提示（地址/哈希/区块直达结果页）。 */}
      <p className="hero-line mx-auto mt-2 max-w-4xl text-xs leading-relaxed text-slate-400" style={{ "--hdelay": "240ms" } as React.CSSProperties}>
        {ov(
          "home",
          "explorer_search_hint",
          t(
            dict,
            "explorer.enterQueryHint",
            "Supports wallet addresses, transaction hashes/signatures, block heights and token contract addresses.",
          ),
        )}{" "}
        <Link href={`/${locale}/explorer`} className="text-[#7cc4ff] underline underline-offset-2 hover:underline">
          {ov("home", "explorer_entry", t(dict, "nav.explorer", "Explorer"))}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
        </Link>
      </p>
      {/* H5 / 桌面通用入口（B 组 2026-11-25）：此前首页除顶部导航外，页面内
          没有通往 JB8 游戏与 Web3 App 的入口；此处放两张醒目的入口卡片，
          移动端并排展示，桌面端居中融入 hero。文案走词典（游戏卡
          game.title / game.subtitle、应用卡 home.entryApps /
          home.entryAppsDesc，未配翻译时用英文兜底）。 */}
      <div className="mx-auto mt-5 grid w-full max-w-3xl grid-cols-2 gap-3 text-start lg:grid-cols-3">
        <Link
          href={`/${locale}/games`}
          className="group flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-violet-400/25 bg-violet-500/[0.08] p-4 transition hover:border-violet-300/50 hover:bg-violet-500/[0.14] active:scale-[0.98] sm:flex-row sm:items-center sm:gap-3"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/25 text-violet-200"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M3 4.5h11a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9.5L6 15.5v-3H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z" />
              <path d="M7 8h6M7 10.5h4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold text-slate-100 sm:text-base">
              {t(dict, "game.title", "JB8 Games")}
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-slate-400">
              {t(dict, "game.subtitle", "Play games on JB8.ai.")}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="dir-arrow ms-auto hidden shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-white sm:block"
          >
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>}
          </span>
        </Link>
        <Link
          href={`/${locale}/apps`}
          className="group flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-[#7cc4ff]/25 bg-[#7cc4ff]/[0.07] p-4 transition hover:border-[#7cc4ff]/50 hover:bg-[#7cc4ff]/[0.12] active:scale-[0.98] sm:flex-row sm:items-center sm:gap-3"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7cc4ff]/20 text-[#7cc4ff]"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <rect x="3" y="3" width="6" height="6" rx="1.5" />
              <rect x="11" y="3" width="6" height="6" rx="1.5" opacity="0.65" />
              <rect x="3" y="11" width="6" height="6" rx="1.5" opacity="0.65" />
              <rect x="11" y="11" width="6" height="6" rx="1.5" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold text-slate-100 sm:text-base">
              {ov("home", "entry_apps", t(dict, "home.entryApps", "Web3 App"))}
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-slate-400">
              {ov("home", "entry_apps_desc", t(dict, "home.entryAppsDesc", "CEX, DEX & Crypto Casino"))}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="dir-arrow ms-auto hidden shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-white sm:block"
          >
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>}
          </span>
        </Link>
        {/* P1 E-7：首页区块链浏览器入口卡片（与 JB8 游戏 / Web3 App 并列）。 */}
        <Link
          href={`/${locale}/explorer`}
          className="group col-span-2 flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] p-4 transition hover:border-emerald-300/50 hover:bg-emerald-500/[0.14] active:scale-[0.98] sm:flex-row sm:items-center sm:gap-3 lg:col-span-1"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/25 text-emerald-200"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.5 13.5 17 17" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold text-slate-100 sm:text-base">
              {ov("home", "entry_explorer", t(dict, "home.entryExplorer", "Explorer"))}
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-slate-400">
              {ov("home", "entry_explorer_desc", t(dict, "home.entryExplorerDesc", "21 chains: address, tx & block"))}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="dir-arrow ms-auto hidden shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-white sm:block"
          >
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>}
          </span>
        </Link>
      </div>
      </section>
    </HeroVisual>
  );

  // 轮播（A 组 2026-11-27，用户决定）：只渲染后台配置的分类，默认
  // cex / dex / casino 三类 41 家；Fun Web（platforms 表 category='fun-web'
  // 的 8 站）不进轮播。F1（N04）：副标题不再写死“41 家”，跟随实际在营
  // 轮播平台数动态计算（site_texts home:partners_subtitle 的 {count}
  // 模板优先于词典 home.partnersSub；词典本身也改为 {count} 模板）。
  const carouselPlatforms = platforms.filter((p) => carouselCategories.includes(p.category));
  const partners = (
    <section className="mt-2">
      <LogoTrack
        title={ov("home", "partners_title", t(dict, "home.partners", "JB8 Web3 Partners"))}
        subtitle={fmt(
          ov(
            "home",
            "partners_subtitle",
            t(dict, "home.partnersSub", "{count} partner platforms in CEX, DEX & Casino"),
          ),
          { count: carouselPlatforms.length },
        )}
        platforms={carouselPlatforms}
        locale={locale}
      />
    </section>
  );

  const prices = <PricesSection dict={pricesDict} locale={locale} />;

  // 太阳系星轨（2026-12-03，用户定）：主页「支持的链」模块原地替换为
  // BTC 太阳系星轨系统（21 链），点星体开看板；位置在 prices 之后。
  const chains = <SolarSystemSection locale={locale} dict={dict} />;

  // 资讯 / 社区两区走同一份覆写词典：home.official_title → home.official、
  // home.empty → home.officialEmpty（首页唯一的空状态文案）、
  // home.community_title → home.community。
  const sectionDict: Dict = {
    ...dict,
    home: {
      ...homeDict,
      official: ov("home", "official_title", t(dict, "home.official", "Featured Updates")),
      officialEmpty: ov("home", "empty", t(dict, "home.officialEmpty", "No official pinned posts yet.")),
      community: ov("home", "community_title", t(dict, "home.community", "Community")),
    },
  };

  const official = (
    <OfficialSection locale={locale} dict={sectionDict} posts={officialPosts} featuredArticles={featuredArticles} liveItems={liveFeaturedItems} channelLabels={channelLabels} />
  );

  // 平台公告（G4 §3c，站内公告流，2026-12-05）：
  // 取数在 AnnouncementsSection 内复用 getLatestAnnouncements（最新 5 条
  // 已发布平台公告），无公告时整区隐藏；位置在 official 之后、articles
  // 之前。数据只读 platform_announcements，与 OfficialSection 的
  // cms_articles announcements（JB8.ai 站内公告）不同源、不重复。
  const announcements = (
    <AnnouncementsSection locale={locale} dict={dict} />
  );

  // 最新文章（文章系统决策包第 3 项，推荐 B，2026-12-05 用户定）：
  // 取数在 LatestArticlesSection 内复用 getArticles（最新 6 篇已发布），
  // 无文章时整区隐藏；位置在 official 之后、games 之前（D-A5）。
  const articles = (
    <LatestArticlesSection locale={locale} dict={dict} channelLabels={channelLabels} />
  );

  // 2026-12-05 趣社区下架：home 布局的末位模块由 community 改名 games；
  // 本槽位仍渲染 CommunitySection（外部社群链接栏，D-01 未定去留），
  // 待专属游戏首页模块建成后再接线，位置不变。
  const games = <CommunitySection locale={locale} dict={sectionDict} communities={communities} />;

  // 奖励精选（E 组，2026-11-27 大扩容）：顺序与显隐仍走后台
  // page_layouts.home；只取已发布奖励行，且只含后台配置的分类
  // （A 组 2026-11-27，默认 cex / dex / casino，Fun Web 不进精选区，
  // 各站详情页自己的奖励不受影响），无有效奖励时整区隐藏。
  // 首页「分类」区块已按用户 2026-11-28 决定移除（migration-025），
  // 本页不再渲染 CategoriesSection；分类入口只在导航与 /apps 留存。
  // F1（N05）：标题走 site_texts home:rewards_title（后台「内容编辑 →
  // 全站文案 → 首页」可改），无行时用词典 home.rewardsTitle。
  const rewards = (
    <RewardsSection
      locale={locale}
      dict={dict}
      rewardCategories={featuredRewardCategories}
      title={ov(
        "home",
        "rewards_title",
        getHomeRewardsStrings(dict as unknown as Dictionary).title,
      )}
    />
  );

  const sections: Record<HomeModule, React.ReactNode> = {
    search: hero,
    partners,
    rewards,
    prices,
    chains,
    official,
    announcements,
    articles,
    games,
  };

  // P2（2026-12-01，SEO 走查）：首页 WebSite JSON-LD（描述与 metadata 同源）。
  const homeJsonLd = websiteJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: "",
    name: "JB8.ai",
    description: ov(
      "home",
      "hero_subtitle",
      t(
        dict,
        "hero.subtitle",
        "Global Web3 portal: CEX, DEX and Crypto Casino directory, multi-chain explorer and JB8 games.",
      ),
    ),
  });

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      {/* 各模块按后台 page_layouts.home 的顺序渲染（默认：搜索 → Partners → 价格 → 奖励 → 官方帖 → JB8 游戏；
          首页「分类」模块已移除，见 migration-025）。
          P0-4：prices 模块的 Suspense fallback 改为不含骨架的定高占位
          （防 CLS；骨架屏只由 PriceBoard 内部在真正加载时渲染一次，
          不再三层叠加）。 */}
      {layoutModules.map((m) =>
        // P2-3：首屏以下模块跳过初始布局/绘制（hero = search 模块除外，
        // LCP 元素在其中，绝不能加 content-visibility）。
        m === "search" ? (
          <Suspense key={m} fallback={<CardSkeleton />}>
            {sections[m]}
          </Suspense>
        ) : (
          <div key={m} className="cv-below-fold reveal">
            <Suspense fallback={m === "prices" ? <div className="mt-12 min-h-[220px]" /> : <CardSkeleton />}>
              {sections[m]}
            </Suspense>
          </div>
        ),
      )}

      {/* 地球仪（2026-12-04，R2：与 /[locale]/globe 路由同时挂载，同一数据源；
          视口懒挂载 + Suspense 隔离，取数失败时该区直接不渲染，不阻塞首页其余模块）。 */}
      <div className="cv-below-fold reveal">
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="mt-12 h-[340px] animate-pulse rounded-2xl bg-white/[0.03] sm:h-[420px] lg:h-[600px]"
            />
          }
        >
          <GlobeHomeMount locale={locale} />
        </Suspense>
      </div>

      {/* AD-B：插槽 B 已删除（首页底部独立广告位，2026-11-30）。
          插槽 E（仅移动端）保留为首页唯一底部广告插槽；无投放时隐藏。
          同一创意在同一页面只出现一次（getAdForSlot 跨插槽去重）。 */}
      <div className="cv-below-fold mt-10 md:hidden">
        {/* E1（2026-12-03）：AdSlot 的广告取数（getAdForSlot，D1 读）包进 Suspense，
            其余部分可按 revalidate=60 预渲染/缓存、全量预取；广告位在首屏
            之下且仅移动端显示，fallback=null 无可见占位，广告仍按请求现算
            （频控不变）。注：2026-12-03 前 getAdForSlot 经 requestDevice() 读
            headers()，那次动态读数曾把整条首页路由拖成 force-dynamic；
            detail-headers-root-fix lane 已删 requestDevice()，
            lib/content.ts 不再引入 next/headers，渲染期不再读请求头。
            Suspense 保留：隔离异步广告取数、保障流式输出，与 headers() 无关。 */}
        <Suspense fallback={null}>
          <AdSlot slot="E" locale={locale} />
        </Suspense>
      </div>
    </div>
  );
}

/** 文章分类 → 词典 articleCategory 组的 key（与 CMS_PUBLIC_CATEGORIES 同值域）。 */
const ARTICLE_CATEGORY_DICT_KEY: Record<string, string> = {
  news: "news",
  "cex-review": "cexReview",
  "dex-review": "dexReview",
  "casino-review": "casinoReview",
  "exchange-review": "exchangeReview",
  "fun-web-review": "funWebReview",
  "platform-review": "platformReview",
  tutorial: "tutorial",
  "community-feature": "communityFeature",
  announcements: "announcements",
};

/**
 * 文章分类名：优先用 DB 频道标签（channelLabels，十语种，后台可管）；
 * 频道表无该分类时回退词典 articleCategory 组（旧分类名亦可兜底）；
 * 两者都没有返回 ""（调用方只显示前缀）。
 */
function articleCategoryLabel(dict: Dict, category: string, channelLabels?: Record<string, string>): string {
  const fromChannel = channelLabels?.[category];
  if (fromChannel) return fromChannel;
  const key = ARTICLE_CATEGORY_DICT_KEY[category];
  if (!key) return "";
  const section = (dict.articleCategory ?? {}) as Record<string, unknown>;
  const label = section[key];
  return typeof label === "string" && label ? label : "";
}

function OfficialSection({
  locale,
  dict,
  posts,
  featuredArticles,
  liveItems,
  channelLabels,
}: {
  locale: Locale;
  dict: Dict;
  posts: ContentOfficialPost[];
  featuredArticles?: FeaturedArticleCard[] | null;
  /** 实时流首屏（SSR 直出；非置顶官方帖 + 非例外已发布文章）。 */
  liveItems: FeaturedFeedItem[];
  /** DB 频道标签（服务端组装；实时卡片与静态卡片的眉标共用）。 */
  channelLabels: Record<string, string>;
}) {
  // E-01：当前语言无合适官方帖时该区整个隐藏（getHomeData 已按语言取帖，
  // 无当前语言行且无 en 回退时 posts 为空），绝不在非中文首页显示中文帖。
  // 专题轮（2026-11-28）：有已发布专题文章时该区保留，专题卡片排在首位。
  // P2-2：文章按 slug 去重后渲染（同一篇文章只出现一次）；与文章同题的
  // 官方帖不再重复出现（只留文章卡片）。
  // 实时流（2026-12-01）：本区拆为静态 + 实时两部分，同一 <section>、同一标题。
  // 静态（服务端渲染）：三篇 top-5 例外文章（STATIC_FEATURED_ARTICLE_SLUGS，
  // 2026-12-03 起只剩三篇 top-5；B3 置顶换文的 3 篇评测不再置顶，以普通文章
  // 流入实时流）；置顶帖（pinned_home = 1，被换下的官方帖已在 D1 取消置顶，
  // pinnedPosts 现为空——渲染路径保留，将来再有置顶帖时会重新出现）。
  // 五大成人视频文章不置顶、不进静态集，进实时流。
  // 实时（客户端 FeaturedLive，SSE 推送）：其余已发布文章 + 非置顶官方帖 +
  // 平台动态；与静态文章同题的帖子已在 getLiveFeaturedItems 里排除（不重复出现）。
  // FeaturedLive 不自成一节：状态行直接贴在直播网格上方、无 mt-4 子块 framing。
  const allArticles = dedupeBySlug(featuredArticles ?? []);
  const staticArticles = allArticles.filter((a) =>
    STATIC_FEATURED_ARTICLE_SLUGS.includes(a.slug),
  );
  const pinnedPosts = posts.filter((p) => p.pinnedHome === 1);
  const staticPosts = excludePostsMatchingArticles(pinnedPosts, staticArticles);
  // 末卡跨两列（2026-12-01 首页视觉走查）：静态卡片总数为奇数时，末卡在 lg 下
  // 跨两列补满空位（7 卡 → 末卡通栏）；总数为偶数时不跨。实时流不在此区。
  const oddStatic = (staticArticles.length + staticPosts.length) % 2 === 1;
  if (staticPosts.length === 0 && staticArticles.length === 0 && liveItems.length === 0) return null;
  const prefix = t(dict, "home.featuredPrefix", "JB8.ai Feature");
  const hasArticles =
    staticArticles.length > 0 || liveItems.some((i) => i.kind === "article");
  // 实时卡片的文章分类名（服务端用 articleCategoryLabel 组装后传入，
  // 客户端组件不直接读字典）。
  const liveCategoryLabels: Record<string, string> = {};
  for (const item of liveItems) {
    if (item.kind === "article" && !liveCategoryLabels[item.category]) {
      liveCategoryLabels[item.category] = articleCategoryLabel(dict, item.category, channelLabels);
    }
  }
  // locale 传入 labels：研报日报文案（researchDaily / researchDailyAsOf）
  // 的词典键尚未入 10 语种词典，fallback 按 locale 分中/英。
  const updatesLabels = buildUpdatesLabels((path, fallback) => t(dict, path, fallback), locale);
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-100">
          {t(dict, "home.official", "Featured Updates")}
        </h2>
        <Link
          href={`/${locale}/articles`}
          className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
        >
          {t(dict, "common.viewAll", "View all")}
          <span className="dir-arrow" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        </Link>
      </div>
      {staticArticles.length > 0 || staticPosts.length > 0 ? (
      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
          {staticArticles.map((a, ai) => {
            const categoryLabel = articleCategoryLabel(dict, a.category, channelLabels);
            const eyebrow = categoryLabel ? `${prefix} · ${categoryLabel}` : prefix;
            return (
              <article key={a.slug} className={`card card-hover border-[#7C5CFF]/40 transition hover:border-[#7cc4ff]/40${oddStatic && staticPosts.length === 0 && ai === staticArticles.length - 1 ? " lg:col-span-2" : ""}`}>
                {/* 封面走 client 组件：服务端文件里不能挂图片错误处理
                    （2026-12-03 生产首页 P0：服务端 img 带处理器致整页错误边界）。 */}
                {a.imageUrl ? <FeaturedArticleImage src={a.imageUrl} /> : null}
                <p className="text-xs font-semibold text-violet-300">{eyebrow}</p>
                <h3 className="mt-1 text-lg font-semibold text-slate-100">
                  <Link
                    href={`/${locale}/articles/${a.slug}`}
                    className="hover:text-[#7cc4ff]"
                  >
                    {a.title}
                  </Link>
                </h3>
                {a.summary ? (
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                    {a.summary}
                  </p>
                ) : null}
                {a.date ? (
                  <p className="mt-3 text-xs text-slate-400">{formatDate(a.date, locale)}</p>
                ) : null}
              </article>
            );
          })}
          {staticPosts.map((p, pi) => (
            <article
              key={p.id}
              className={`card transition hover:border-[#7cc4ff]/40${oddStatic && pi === staticPosts.length - 1 ? " lg:col-span-2" : ""}`}
            >
              <h3 className="text-lg font-semibold text-slate-100">
                <Link
                  href={`/${locale}/articles`}
                  className="hover:text-[#7cc4ff]"
                >
                  {p.title}
                </Link>
              </h3>
              {p.summary ? (
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
                  {p.summary}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-slate-400">
                {formatDate(p.createdAt, locale)}
              </p>
            </article>
          ))}
      </div>
      ) : null}
      {/* 实时流：其余资讯（非置顶帖 + 非例外已发布文章 + 平台动态）由客户端
          FeaturedLive 接管，SSE 推送新内容（失败降级 30 秒轮询）；静态部分
          在上方原样不动；动态卡片整卡外链官方原文。五大成人视频文章在此流里，
          不置顶。B3 的 3 篇评测自 2026-12-03 起也不再置顶，同样在此流里。 */}
      <FeaturedLive
        locale={locale}
        labels={updatesLabels}
        liveLabel={t(dict, "home.featuredLive", "Live updates")}
        pausedLabel={t(dict, "home.featuredPaused", "Paused")}
        featuredPrefix={prefix}
        categoryLabels={liveCategoryLabels}
        initialItems={liveItems}
      />
      {/* P2-2：文章列表入口（只展示已发布文章；当前只有 1 篇时也只展示这 1 篇，
          其余文章待批准发布后自动出现，不拿草稿充数）。 */}
      {hasArticles ? (
        <p className="mt-4 text-end text-sm">
          <Link
            href={`/${locale}/articles`}
            className="text-[#7cc4ff] hover:underline"
          >
            {t(dict, "home.viewAllArticles", "View all articles")}
            <span className="dir-arrow" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function CommunitySection({
  locale,
  dict,
  communities,
}: {
  locale: Locale;
  dict: Dict;
  communities: { slug: string; name: string; url: string | null; enabled: boolean }[];
}) {
  // 只有至少一个已配置链接且启用的入口时才渲染本区；
  // 未开通的入口不占位、不伪装。
  const visible = communities.filter((c) => c.url && c.enabled !== false);
  if (visible.length === 0) return null;
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-xl font-semibold text-slate-100">
        {t(dict, "home.community", "Community")}
      </h2>
      <CommunityBar locale={locale} communities={communities} />
    </section>
  );
}

// 首页「分类」四卡片区块已按用户 2026-11-28 决定移除（migration-025）：
// CategoriesSection / HOME_CATEGORY_ORDER / HOME_CATEGORY_NAME 整段删除；
// 分类页 /[locale]/apps 与 /[locale]/apps/[category] 不受影响。

/** 奖励精选区：只展示已发布（已核实且仍有效）的奖励；无有效奖励时整区隐藏。
 *  分类范围由调用方传入（后台 system_settings.home_featured_reward_categories，
 *  默认 cex / dex / casino；Fun Web 不进精选区）。
 *  注：形参名 rewardCategories（不用 categories）——首页分类区块已移除，
 *  测试断言首页源码不含 categories 后跟英文逗号（见 home-categories-removed 测试）。 */
async function RewardsSection({ locale, dict, rewardCategories, title }: { locale: Locale; dict: Dict; rewardCategories: readonly string[]; title: string }) {
  let items: FeaturedReward[] = [];
  try {
    items = await getFeaturedRewards(getDb(), locale, 6, { categories: rewardCategories });
  } catch {
    items = [];
  }
  if (items.length === 0) return null;
  const cardStrings = getPlatformCardStrings(dict as unknown as Dictionary);
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-xl font-semibold text-slate-100">{title}</h2>
      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((r) => (
          <Link
            key={r.slug}
            href={`/${locale}/platform/${r.slug}`}
            className="card group block transition hover:-translate-y-1 hover:border-[#7cc4ff]/60 hover:shadow-lg hover:shadow-violet-500/10 motion-reduce:transform-none motion-reduce:transition-none"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              {/* 2026-11-30 修复轮 3（白瓷砖改细条）：瓷砖改由带留白的外层容器承载
                  （span bg-white + px-2 py-1），img 在里面小一圈（max-h-6），
                  字形四周有白边；总高仍约 32px，行高不变。 */}
              <span
                className={
                  logoNeedsTextChip(r.slug)
                    ? "inline-flex shrink-0 items-center justify-center"
                    : logoNeedsLightChip(r.slug, r.logoPath)
                      ? "inline-flex shrink-0 items-center justify-center rounded-md bg-white px-2 py-1"
                      : "inline-flex shrink-0 items-center justify-center"
                }
              >
                {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
                    不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
                {logoNeedsTextChip(r.slug) ? (
                  <LogoTextChip slug={r.slug} name={r.platformName} size="xs" />
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveLogoPath(r.slug, r.logoPath)}
                      alt={fmt(cardStrings.brandAlt, { name: r.platformName })}
                      width={getLogoDims(resolveLogoPath(r.slug, r.logoPath)).width}
                      height={getLogoDims(resolveLogoPath(r.slug, r.logoPath)).height}
                      className={
                        logoNeedsLightChip(r.slug, r.logoPath)
                          ? "max-h-6 w-auto max-w-20 shrink-0 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                          : "max-h-8 w-auto max-w-24 shrink-0 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                      }
                      loading="lazy"
                      decoding="async"
                    />
                  </>
                )}
              </span>
              <span className="min-w-fit flex-1 truncate text-base font-semibold text-slate-100">
                {r.platformName}
              </span>
              {r.badge ? (
                <span className="chip max-w-full shrink-0 truncate border-amber-400/40 text-amber-300">{r.badge}</span>
              ) : null}
            </div>
            <p className="mt-3 text-sm font-medium leading-snug text-slate-100">{r.title}</p>
            {r.body ? (
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-400">{r.body}</p>
            ) : null}
            {r.terms ? (
              <p className="mt-2 line-clamp-1 text-xs leading-relaxed text-slate-400">{r.terms}</p>
            ) : null}
            <p className="mt-3 text-xs text-slate-400">
              {r.updatedAt
                ? fmt(cardStrings.updated, { date: formatDate(r.updatedAt, locale) })
                : ""}
            </p>
            {r.disclaimer ? (
              <p className="mt-1 text-xs text-slate-400">{r.disclaimer}</p>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  );
}
