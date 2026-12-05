/**
 * 资讯精选实时流（Featured News live feed）。
 *
 * 现状（2026-12-03 首页修复：静态集只剩 3 篇 top-5 专题）：
 * - 首页资讯精选静态区 = 静态例外文章（STATIC_FEATURED_ARTICLE_SLUGS，
 *   3 篇 top-5 专题）+ 置顶帖（pinned_home = 1，
 *   2026-12-02 起已无置顶帖——原 3 篇官方帖防骗公告 / 新手必读 /
 *   趣社区发帖指南已在 D1 取消置顶，见 community-posts-unpin-20261202.sql）。
 * - 静态例外文章按 slug 直取（getFeaturedArticleCardsBySlugs），不受
 *   publish_at 倒序窗口限制——老文章不会被新文章挤出静态区。
 * - 例外文章（保持静态不动）：top-5-crypto-exchanges-2026（交易所）、
 *   top-5-crypto-casinos-2026（加密赌场）、top-5-asian-online-casinos-2026
 *   （亚洲在线赌场）。用户原话“交易所加密赌场”实为两篇（交易所 + 加密赌场）。
 * - 五大在线成人视频（top-5-adult-video-sites-2026）不置顶：不进静态
 *   例外集，进实时流。
 * - B3 置顶换文的 3 篇评测（binance-review-2026 / okx-review-2026 /
 *   bc-game-review-2026）2026-12-03 起不再置顶：以普通文章流入实时流
 *   （按 publish_at 排序，超 FEATURED_LIVE_LIMIT 后老化），不另加显式排除。
 * - 平台动态（2026-12-02 接入，用户定）：已发布 evaluation_updates
 *   （status='published' 且 kind='official'）进入实时流，与文章、官方帖
 *   三路合并按 date DESC 取前 FEATURED_LIVE_LIMIT 条；动态按语种取译文
 *   （evaluation_update_translations，迁移 080，Workers AI 入库时译，
 *   缺译文回退原文），全语种进流；动态卡片整卡外链官方原文
 *   （sourceUrl = evaluation_updates.url，空时回退平台详情页
 *   /{locale}/platform/<slug>），眉标显示平台名。
 *
 * 实时机制：复用平台动向的 SSE 推送架构（app/api/evaluation/updates/stream
 * 的短连接 + 5 秒轮询 + 心跳 + 回放 + 429 降级轮询），不另起一套。
 * 本模块只负责资讯精选的取数、过滤与游标；SSE 路由与客户端组件另见
 * app/api/home/featured/stream/route.ts 与 components/home/FeaturedLive.tsx。
 *
 * 自动发布链路（用户 2026-12-01 追加规则，全自动、无人工审核）：
 * - 文章/官方帖经现有管理端发布流程进入 published 态后即自动进入本流，
 *   不设人工审核关卡；过滤失败的内容不发布。
 * - 自动过滤 = 去重（slug/id + 标题去重，复用 cms-store 的口径）+
 *   广告过滤（isFeaturedAd：结构性判定——空标题、纯链接、legal 分类）。
 *   内容源为团队撰写的编辑内容与官方公告，本身不含广告；过滤是安全网。
 * - 趣社区先发后审规则不动：本流只读 official=1 且 published 的官方帖，
 *   普通用户帖不进资讯精选。
 *
 * 研报日报（2026-12-04，Gate Research 日报 update:193 呈现层错位）：
 * 日报回顾前一日行情，标题/摘要里的 24h 涨跌数字以昨日收盘为基准，
 * 按发布时间当快讯展示会与站内实时价打架。展示层处理（不改采集、
 * 不改原文数字）：isResearchDaily 判定（标题 "X Research:" + 摘要含
 * "daily"，入库原文判定）→ 卡片打“日报 · 昨日回顾”徽章 + 标覆盖日
 * （发布日 − 1 天）→ 发布超 2 小时后沉到底部（demoteStaleResearchDaily）。
 */
import type { D1Like } from "./d1";
import { getPublishedCmsArticles } from "./cms-store";
import { channelToUpdateModule } from "./cms-categories";
import { getUpdateTranslations } from "./update-translations";
import {
  TOP5_COVER_MANIFEST,
  TOP5_COVER_MANIFEST_BLACKGOLD,
  resolveTop5CoverImageUrl,
} from "./featured-covers";

/** 实时流一屏条数（与首页该区容量相当；新条目进、旧条目出，只不展示不删数据）。 */
export const FEATURED_LIVE_LIMIT = 6;

/**
 * 保持静态不动的专题文章 slug（用户点名的例外：只置顶三篇 top-5）。
 * 顺序即首页静态区渲染顺序：亚洲在线赌场、交易所、加密赌场。
 * 五大在线成人视频不在此列（不置顶，进实时流）。
 * 2026-12-03 起 B3 置顶换文的 3 篇评测（binance-review-2026 /
 * okx-review-2026 / bc-game-review-2026）不再置顶，以普通文章流入
 * 实时流（按 publish_at 排序、超限老化），不另加显式排除。
 * 静态集的文章不进实时流（首页静态区渲染 + SSE 流排除 + 同题帖子去重）。
 */
export const STATIC_FEATURED_ARTICLE_SLUGS: readonly string[] = [
  "top-5-asian-online-casinos-2026",
  "top-5-crypto-exchanges-2026",
  "top-5-crypto-casinos-2026",
];

export interface FeaturedFeedItem {
  /** 唯一键：article:<slug> 或 post:<id> 或 update:<id>（三表 id 空间不同，前缀防碰撞）。 */
  key: string;
  kind: "article" | "post" | "update";
  title: string;
  summary: string;
  /** 文章 featured_image；官方帖取 images 首张；动态取 media_url，无图为 null。 */
  imageUrl: string | null;
  /** 发布时间（文章 publish_at / 帖子 created_at / 动态 published_at，ISO 文本，可字典序比较）。 */
  date: string;
  /** 站内路径（不含语言前缀）：articles/<slug> 或 community 或 platform/<slug>。 */
  path: string;
  /** 动态的官方原文链接（evaluation_updates.url）；文章/帖子不用。为空时卡片回退平台详情页。 */
  sourceUrl?: string | null;
  category: string;
  /** 动态卡片眉标：平台显示名（platforms.name，查不到回退 slug）；文章/帖子不用。 */
  platformName?: string | null;
  /**
   * 研报日报（如 Gate Research 日报）：回顾前一日行情，标题/摘要里的
   * 24h 涨跌数字以昨日收盘为基准，不是实时快讯。展示层据此打标签、
   * 标覆盖日、超 2 小时降权（见 isResearchDaily / demoteStaleResearchDaily）。
   * 仅动态（kind="update"）可能为 true；文章/帖子不用。
   */
  isResearchDaily?: boolean;
}

/** 研报日报降权时限：发布超过 2 小时后沉到底部（不再置顶抢快讯位置）。 */
export const RESEARCH_DAILY_STALE_MS = 2 * 60 * 60 * 1000;

/**
 * 研报日报判定（展示层启发式，不动采集逻辑、不改原文数字）：
 * 标题含 "X Research:" 且摘要含 "daily"（线上实测 update:193：
 * 标题 "Gate Research: Quantum Fears Intensify, BTC Falls Toward 53,000 USDT"、
 * 摘要 "Gate Research daily: BTC fell to about 52,999 USDT (-10.74% in 24h) ..."）。
 * 判定用入库原文（翻译前），译文不影响结果；同平台的非日报
 * （如 "Gate Trenches ..."）标题无 Research:，不命中。
 */
export function isResearchDaily(
  title: string | null | undefined,
  summary: string | null | undefined,
): boolean {
  return /\bresearch\s*:/i.test(title ?? "") && /\bdaily\b/i.test(summary ?? "");
}

/**
 * 陈旧日报降权：在已按 date DESC 排好的列表里，把发布超过 2 小时的
 * 研报日报沉到底部（组内仍按原顺序），不再置顶抢快讯位置；
 * 2 小时内的新鲜日报不动（只靠日报标签 + 覆盖日区分）。
 * 非法日期视为不陈旧（不降权）。纯函数，供服务端取数与客户端合并共用。
 */
export function demoteStaleResearchDaily<T extends { date: string; isResearchDaily?: boolean }>(
  items: readonly T[],
  nowMs: number = Date.now(),
): T[] {
  const fresh: T[] = [];
  const stale: T[] = [];
  for (const item of items) {
    const ms = Date.parse(item.date);
    if (item.isResearchDaily && Number.isFinite(ms) && nowMs - ms > RESEARCH_DAILY_STALE_MS) {
      stale.push(item);
    } else {
      fresh.push(item);
    }
  }
  return [...fresh, ...stale];
}

/** 站内链接：/{locale}/{path}。 */
export function featuredItemHref(item: FeaturedFeedItem, locale: string): string {
  return `/${locale}/${item.path}`;
}

/** 仅含一个 URL 的文本（广告/纯外链的典型形态）。 */
const ONLY_URL_RE = /^https?:\/\/\S+$/i;

function isOnlyUrl(text: string): boolean {
  return ONLY_URL_RE.test(text.trim());
}

/**
 * 广告过滤（结构性判定，确定性、无语义猜测）：
 * - 标题为空 → 不可发布；
 * - 标题仅为一个 URL → 纯外链广告；
 * - 摘要仅为一个 URL → 纯外链广告；
 * - 分类为 legal → 法律页，不进资讯流（与 getPublishedCmsArticles 同口径）。
 * 其余一律放行（内容源为团队编辑内容与官方公告，发布态本身即已审核）。
 */
export function isFeaturedAd(item: {
  title: string;
  summary: string;
  category?: string;
}): boolean {
  if (!item.title || item.title.trim() === "") return true;
  if (isOnlyUrl(item.title)) return true;
  if (item.summary && item.summary.trim() !== "" && isOnlyUrl(item.summary)) return true;
  if (item.category === "legal") return true;
  return false;
}

/** 按 key 去重（保留首次出现顺序）。 */
export function dedupeFeaturedItems<T extends { key: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item?.key || seen.has(item.key)) continue;
    seen.add(item.key);
    out.push(item);
  }
  return out;
}





/**
 * 实时流的已发布文章（静态例外 slug 除外）+ 静态例外文章的标题集合。
 * 复用 getPublishedCmsArticles（只读 published 行、排除 legal 分类、
 * 无已发布翻译的行跳过）；再按 slug 去重、广告过滤。
 * staticTitles 用于去重：与静态例外文章同题的官方帖不进实时流
 *（原首页 excludePostsMatchingArticles 是拿全部文章比对的，否则
 * 静态文章与同题帖子会同时出现）。
 */
async function getPublishedFeaturedArticles(
  db: D1Like,
  locale: string,
  limit: number,
  category?: string,
): Promise<{ live: FeaturedFeedItem[]; staticTitles: Set<string> }> {
  // total 不用（只取卡片），skipTotal 跳过 COUNT(*)（D1 压量）。
  const { items } = await getPublishedCmsArticles(db, locale, {
    limit: limit + 8,
    ...(category ? { category } : {}),
    skipTotal: true,
  });
  const live: FeaturedFeedItem[] = [];
  const staticTitles = new Set<string>();
  const staticSlugs = new Set(STATIC_FEATURED_ARTICLE_SLUGS);
  for (const { article, translation } of items) {
    const title = translation?.h1 || translation?.seo_title || "";
    if (!title) continue;
    if (staticSlugs.has(article.slug)) {
      staticTitles.add(title.trim().toLowerCase());
      continue;
    }
    const item: FeaturedFeedItem = {
      key: `article:${article.slug}`,
      kind: "article",
      title,
      summary: translation?.meta_description ?? "",
      // Top-5 封面多语言（黑金系）：黑金变体 → 紫系变体 → 原 featured_image。
      // 注：三篇 Top-5 静态文章在本函数上游已按 staticSlugs 跳过（进 staticTitles），
      // 此处解析为防御性一致口径；首页静态区实际走 cms-store.ts 的
      // getFeaturedArticleCardsBySlugs（同样已接 resolveTop5CoverImageUrl）。
      imageUrl: resolveTop5CoverImageUrl(
        article.slug,
        locale,
        article.featured_image && article.featured_image.trim() !== ""
          ? article.featured_image.trim()
          : null,
        TOP5_COVER_MANIFEST_BLACKGOLD,
        TOP5_COVER_MANIFEST,
      ),
      date: article.publish_at ?? article.created_at ?? "",
      path: `articles/${article.slug}`,
      category: article.category,
    };
    if (isFeaturedAd(item)) continue;
    live.push(item);
    if (live.length >= limit) break;
  }
  return { live: dedupeFeaturedItems(live), staticTitles };
}

/** 实时流的已发布文章（静态例外 slug 除外）；category 给定时只取该频道。 */
export async function getLiveFeaturedArticles(
  db: D1Like,
  locale: string,
  limit: number,
  category?: string,
): Promise<FeaturedFeedItem[]> {
  const { live } = await getPublishedFeaturedArticles(db, locale, limit, category);
  return live;
}

interface FeaturedUpdateRow {
  id: number;
  platformSlug: string;
  module: string;
  title: string;
  summary: string | null;
  mediaUrl: string | null;
  publishedAt: string;
  /** 官方原文链接（evaluation_updates.url，必填列）。 */
  sourceUrl: string | null;
}

/**
 * 实时流的已发布平台动态（evaluation_updates）。
 * 只读 status='published' 且 kind='official' 的动态：热帖（kind='hot'，非官方渠道）
 * 不进首页精选（与官方帖只读 official=1 同口径）。全语种进流：标题/摘要按
 * 请求语种取 evaluation_update_translations 的 published 行（迁移 080，
 * Workers AI 入库时译），缺行回退原文（读路径绝不调翻译）。
 * 卡片整卡外链官方原文（sourceUrl = evaluation_updates.url）；sourceUrl 为空时
 * 回退平台详情页（platform/<slug>，path 字段保留作回退用）。眉标取
 * platforms.name（查不到回退 slug）。
 * 迁移未应用（缺表）时返回 []，不抛错。
 * module 给定时只取该 module 的动态（频道筛选：频道→module 见
 * lib/cms-categories.ts channelToUpdateModule；无对应 module 的频道不传 module
 * 而是由调用方直接不取动态）。
 */
export async function getLiveFeaturedUpdates(
  db: D1Like,
  locale: string,
  limit: number,
  module?: string,
): Promise<FeaturedFeedItem[]> {
  let rows: FeaturedUpdateRow[];
  try {
    const conds = ["status = 'published'", "kind = 'official'"];
    const args: unknown[] = [];
    if (module) {
      conds.push("module = ?");
      args.push(module);
    }
    const r = await db
      .prepare(
        `SELECT id, platform_slug AS platformSlug, module, title, summary,
           media_url AS mediaUrl, published_at AS publishedAt,
           url AS sourceUrl
         FROM evaluation_updates
         WHERE ${conds.join(" AND ")}
         ORDER BY published_at DESC, id DESC LIMIT ?`,
      )
      .bind(...args, Math.max(limit, 1) + 4)
      .all<FeaturedUpdateRow>();
    rows = r.results;
  } catch {
    return [];
  }
  // 平台显示名：platforms.name；缺表/查不到时回退 slug，不炸流。
  const names = new Map<string, string>();
  const slugs = [...new Set(rows.map((r) => r.platformSlug))];
  if (slugs.length > 0) {
    try {
      const placeholders = slugs.map(() => "?").join(",");
      const r = await db
        .prepare(`SELECT slug, name FROM platforms WHERE slug IN (${placeholders})`)
        .bind(...slugs)
        .all<{ slug: string; name: string }>();
      for (const row of r.results) names.set(row.slug, row.name);
    } catch {
      // 缺表时用 slug 兜底。
    }
  }
  // 按请求语种取译文（published 行；缺行回退原文，读路径不调翻译）。
  const translations = await getUpdateTranslations(
    db,
    rows.map((r) => r.id),
    locale,
  );
  const items: FeaturedFeedItem[] = [];
  for (const row of rows) {
    const tr = translations.get(row.id);
    const title = (tr && tr.title.trim() !== "" ? tr.title : (row.title ?? "")).trim();
    const item: FeaturedFeedItem = {
      key: `update:${row.id}`,
      kind: "update",
      title,
      summary: (tr ? tr.summary : (row.summary ?? "")).slice(0, 200),
      imageUrl: row.mediaUrl && row.mediaUrl.trim() !== "" ? row.mediaUrl.trim() : null,
      date: row.publishedAt,
      path: `platform/${row.platformSlug}`,
      sourceUrl: row.sourceUrl && row.sourceUrl.trim() !== "" ? row.sourceUrl.trim() : null,
      category: row.module,
      platformName: names.get(row.platformSlug) ?? row.platformSlug,
      // 日报判定用入库原文（翻译前）：译文标题可能改写 "Research:" 写法。
      isResearchDaily: isResearchDaily(row.title ?? "", row.summary ?? ""),
    };
    if (isFeaturedAd(item)) continue;
    items.push(item);
    if (items.length >= limit) break;
  }
  return items;
}

/**
 * 实时流当前列表（文章 + 平台动态，按 date DESC 合并、去重、去标题重复）。
 * 与首页 OfficialSection 的口径一致：与文章同题的动态不重复出现
 *（优先级：文章 > 动态）。2026-12-05 阶段 1 起官方帖一路已下线。
 *
 * opts.channel（资讯频道 slug，如 casino/exchange/dex）：给定时只取该频道——
 * 文章按 category=频道过滤；动态按频道→module 过滤（无对应 module 的频道
 * 不取动态）。不传 channel 时行为与原来完全一致（除官方帖一路已下线）。
 */
export async function getLiveFeaturedItems(
  db: D1Like,
  locale: string,
  limit: number = FEATURED_LIVE_LIMIT,
  opts: { channel?: string } = {},
): Promise<FeaturedFeedItem[]> {
  const channel = opts.channel?.trim() || "";
  const updateModule = channel ? channelToUpdateModule(channel) : undefined;
  // 2026-12-05 趣社区下架阶段 1：官方帖一路已下线（community_posts 不再是
  // 实时流来源），只剩文章 + 平台动态两路合并。
  const [{ live: articles, staticTitles }, updates] = await Promise.all([
    getPublishedFeaturedArticles(db, locale, limit, channel || undefined),
    channel && !updateModule
      ? Promise.resolve([] as FeaturedFeedItem[])
      : getLiveFeaturedUpdates(db, locale, limit, updateModule ?? undefined),
  ]);
  const articleTitles = new Set(articles.map((a) => a.title.trim().toLowerCase()));
  const liveUpdates = updates.filter(
    (u) =>
      !articleTitles.has(u.title.trim().toLowerCase()) &&
      !staticTitles.has(u.title.trim().toLowerCase()),
  );
  const merged = [...articles, ...liveUpdates].sort((a, b) =>
    b.date === a.date ? b.key.localeCompare(a.key) : b.date.localeCompare(a.date),
  );
  // 陈旧日报（发布超 2 小时）沉到底部再截断，不再置顶抢快讯位置。
  return dedupeFeaturedItems(demoteStaleResearchDaily(merged)).slice(0, limit);
}

/** 最新条目的游标：`date|key`（两段式；date 为 ISO 文本，可字典序比较）。 */
export function featuredCursorFor(items: FeaturedFeedItem[]): string {
  let newest: FeaturedFeedItem | null = null;
  for (const item of items) {
    if (
      !newest ||
      item.date > newest.date ||
      (item.date === newest.date && item.key > newest.key)
    ) {
      newest = item;
    }
  }
  return newest ? `${newest.date}|${newest.key}` : "";
}

/** 解析游标（两段式 `date|key`）。 */
export function parseFeaturedCursor(
  since: string | null,
): { date: string; key: string } | null {
  if (!since) return null;
  const idx = since.indexOf("|");
  if (idx <= 0) return null;
  const date = since.slice(0, idx);
  const key = since.slice(idx + 1);
  if (!date || !key) return null;
  return { date, key };
}

/** 是否比游标新（date 更大，或同 date 且 key 更大；key 唯一故为全序）。 */
export function isNewerThanFeaturedCursor(
  item: FeaturedFeedItem,
  cur: { date: string; key: string },
): boolean {
  if (item.date > cur.date) return true;
  if (item.date === cur.date && item.key > cur.key) return true;
  return false;
}

/**
 * 合并新条目：按 key 去重；按 date DESC、key DESC 排序；陈旧日报
 * （发布超 2 小时）沉到底部；恒为 limit 条。
 * 纯函数，供客户端与测试共用。返回合并后列表与本次新增的 key（标“刚刚”用）。
 * nowMs 仅供测试注入“现在”，不传时用 Date.now()。
 */
export function mergeFeaturedItems(
  prev: FeaturedFeedItem[],
  incoming: FeaturedFeedItem[],
  limit: number = FEATURED_LIVE_LIMIT,
  nowMs: number = Date.now(),
): { items: FeaturedFeedItem[]; freshKeys: string[] } {
  const seen = new Set(prev.map((i) => i.key));
  const freshKeys: string[] = [];
  const merged = [...prev];
  for (const item of incoming) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    freshKeys.push(item.key);
    merged.push(item);
  }
  merged.sort((a, b) =>
    b.date === a.date ? b.key.localeCompare(a.key) : b.date.localeCompare(a.date),
  );
  return { items: demoteStaleResearchDaily(merged, nowMs).slice(0, limit), freshKeys };
}
