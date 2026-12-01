import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { RatingStars } from "@/components/RatingStars";
import { getDb } from "@/lib/d1";
import { applyPlatformDisplayOverrides } from "../../../api/_lib/display-overrides";
import { countParts, fmt, getPlatformCardStrings } from "@/lib/apps-strings";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import { getCurrentUser } from "@/lib/user-auth";
import { isTurnstileConfigured } from "@/lib/turnstile";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";
import { getPlatform, getPlatforms } from "@/lib/content";
import { brandTitle, pageSeo } from "@/lib/seo";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getEffectiveRating, getRatingDistribution } from "@/lib/ratings";
import {
  getPublishedDetail,
  listPublishedRanking,
  type EvaluationBrandDetail,
  type EvaluationRankingRow,
} from "@/lib/evaluation";
import { listPublishedUpdates } from "@/lib/evaluation-updates";
import {
  getBrandHistory,
  getHistoryModule,
  latestHistorySnapshot,
} from "@/lib/evaluation-history";
import {
  formatVerifiedDate,
  getPlatformFaqs,
  getPlatformReward,
  getPublishedRewardSummaries,
  rewardAmountTemplatesFromDict,
} from "@/lib/rewards";
import RewardAmount from "@/components/RewardAmount";
import { getDetailSectionsForPlatform } from "@/lib/detail-sections";
import {
  buildAboutQa,
  buildBonusFacts,
  buildOfficialLinks,
  buildPlatformFacts,
  checkExternalLink,
  getPlatformFactsMeta,
} from "@/lib/detail-sections";
import { getPlatformSubcategories, type FunWebSubcategory } from "@/lib/fun-web-subcategories";
import { getPlatformReviewSummary, listPlatformReviews } from "@/lib/reviews";
import ReviewSection, { type ReviewLabels } from "./ReviewSection";
import TrackOutbound from "./TrackOutbound";
import EvaluationArticle from "@/components/evaluation/EvaluationArticle";
import BrandUpdatesFeed from "@/components/evaluation/BrandUpdatesFeed";
import BrandHistoryFeed from "@/components/evaluation/BrandHistoryFeed";
import { buildEvaluationLabels } from "@/components/evaluation/labels";
import { buildUpdatesLabels } from "@/components/evaluation/updates-labels";
import { buildHistoryLabels } from "@/components/evaluation/history-labels";
import { asLocale } from "../../layout";

// 平台详情页（A 组，2026-11-26 翻译修复）：平台从 D1 读（短缓存 revalidate = 60，
// 后台改动最迟 60 秒内同步），不存在或已下架则 notFound()；
// 官方链接直达，推广链接走 /api/affiliate/click?slug=...&source=organic；
// 2026-11-28 链接兜底：无真实 Affiliate 链接时主按钮与奖励 CTA 直接链
// 官方网址（不标 sponsored），两者皆无时不渲染出站按钮（见 hasAffiliate）。
// 广告位 D；同分类相关平台。
// 翻译规则：全部界面文案走字典（新增 platform 组见 docs/i18n-patch-a.json，
// 待并入 locales/*.json；合并前 t() 的英文 fallback 兜底，永不显示中文）；
// FAQ 与奖励信息按当前语言读 platform_faqs / platform_rewards 表，
// 当前语言无行时只回退英文，无行时显示本地化空状态，绝不回退中文、绝不编造。
// “平台公告”区已按用户要求替换为“奖励信息”区（设计稿 v2）；
// platform_announcements 表保留供后续公告流复用，不在详情页渲染。
// 详情页七区模板（新需求文档 §3.3，D 组 2026-11-27）：品牌头部、奖励、
// 参与条件 / 操作指引 / 风险披露（本页，migration-012）、FAQ、评价、关联平台。
// 条款说明（七区之四）不另建区：对应奖励卡的 terms 字段（奖励条款文本），
// 未知信息在条款中标注待核实；三区无内容时不渲染空区、不编造。

export const revalidate = 60;

/** 平台详情元数据（P0-1）：标题取平台名（本地化），描述取平台独立简介
 *（description 优先，缺失时才用 tagline，截断 160 字）；P0 遗留 3：
 * 旧实现 tagline 优先，Stake 与 BC.GAME 的 tagline 均为
 * "Crypto casino and sportsbook"，两页 description 完全相同，已修正。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const platform = await getPlatform(locale, slug).catch(() => null);
  if (!platform) {
    return pageSeo({ locale, path: `/platform/${slug}`, title: "JB8.ai", description: "JB8.ai — Global Web3 portal." });
  }
  const desc = (platform.description || platform.tagline || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  return pageSeo({
    locale,
    path: `/platform/${slug}`,
    title: brandTitle(platform.name),
    description: desc || `${platform.name} — JB8.ai`,
  });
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

/** F1（N03）：分类英文兜底已移入 lib/categories.ts（CATEGORY_BRAND_NAMES），
 * 详情页分类名改走 D1 platform_categories（见下文 categoryName）。 */

export default async function PlatformPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  const platform = await getPlatform(locale, slug);
  if (!platform) notFound();

  const related = (await getPlatforms(locale, platform.category))
    .filter((p) => p.slug !== platform.slug)
    .slice(0, 4);

  // 用户评价：只读已审核通过（approved）的有效评价。
  // 展示用评分取有效评分（P0-2 新规则，2026-11-30：approved 真实评价 < 5 条
  // → rating null，前台显示“评价不足”；≥ 5 条 → 真实平均分；手动锁定优先。
  // 前台只显示分数 + 星级 + 评价数 + 分布，不含来源标识）。
  const db = getDb();
  // 手动展示值优先：有手动锁定则详情页显示手动值，否则浏览量与热度均取按 slug 生成的种子默认值（300–1200，固定不变）。
  if (db) {
    try {
      await applyPlatformDisplayOverrides(db, [platform]);
    } catch {
      // 覆盖失败不阻塞前台。
    }
  }
  const cardStrings = getPlatformCardStrings(dict as unknown as Dictionary);
  const platformViews = (platform as { views?: number }).views ?? 0;
  const platformHotness = (platform as { hotness?: number }).hotness ?? 0;
  const [effective, distribution, initialReviews, faqs, reward, detailSections, subcategories, relatedRewardSummaries, sessionUser, factsMeta] = await Promise.all([
    db
      ? getEffectiveRating(db, platform.slug).catch(() => ({ rating: null as number | null, reviewCount: 0 }))
      : getPlatformReviewSummary(platform.slug).then((s) => ({
          rating: s.average,
          reviewCount: s.count,
        })),
    db
      ? getRatingDistribution(db, platform.slug).catch(() => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }))
      : getPlatformReviewSummary(platform.slug).then((s) => s.distribution),
    listPlatformReviews(platform.slug, 20),
    // FAQ：按当前语言读 platform_faqs 表（当前语言 → en；都没有 → 空数组 → 本地化空状态）。
    db ? getPlatformFaqs(db, platform.slug, locale).catch(() => []) : Promise.resolve([]),
    // 奖励信息：按当前语言读 platform_rewards 表（当前语言 → en；都没有 → null → 本地化空状态）。
    db ? getPlatformReward(db, platform.slug, locale).catch(() => null) : Promise.resolve(null),
    // 详情三区：DB 行 > 平台覆盖 > 类别共享模板，按区独立回退 en 并标注；
    // 无内容（GMGN 或未知分类）返回空数组，前台不渲染空区。
    getDetailSectionsForPlatform(db, platform.slug, locale, platform.category).catch(() => []),
    // Fun Web 子类目（H 组，2026-11-27）：仅 fun-web 平台有归属，其它分类为空数组。
    db
      ? getPlatformSubcategories(db, [platform.slug], locale)
          .then((m) => m.get(platform.slug) ?? [])
          .catch(() => [] as FunWebSubcategory[])
      : Promise.resolve([] as FunWebSubcategory[]),
    // 相关平台已发布奖励标题（P1 A-6：简介雷同去重用，真实 DB 数据）。
    db && related.length > 0
      ? getPublishedRewardSummaries(db, related.map((p) => p.slug), locale).catch(
          () => new Map<string, { title: string; badge: string }>(),
        )
      : Promise.resolve(new Map<string, { title: string; badge: string }>()),
    // 前台登录态（P1 A-5）：评论须登录；读会话失败按未登录处理，绝不让页面 500。
    db ? getCurrentUser(db).catch(() => null) : Promise.resolve(null),
    // W-C 事实区元数据：platforms.updated_at + backup_url（现有列，见
    // lib/detail-sections.ts getPlatformFactsMeta；查不到按缺失处理）。
    db ? getPlatformFactsMeta(db, platform.slug).catch(() => null) : Promise.resolve(null),
  ]);
  // 六维评测文章（D11：有已发布评测的品牌渲染文章区；无评测不渲染，不留占位）。
  const evalModule: "betting" | "cex" | "dex" | null =
    platform.category === "casino"
      ? "betting"
      : platform.category === "cex"
        ? "cex"
        : platform.category === "dex"
          ? "dex"
          : null;
  const [evalDetail, evalRanking]: [EvaluationBrandDetail | null, EvaluationRankingRow[]] =
    evalModule && db
      ? await Promise.all([
          getPublishedDetail(db, evalModule, platform.slug).catch(() => null),
          listPublishedRanking(db, evalModule).catch(() => []),
        ])
      : [null, []];
  const evalLabels = buildEvaluationLabels((path, fallback) => t(dict, path, fallback));
  const updatesLabels = buildUpdatesLabels((path, fallback) => t(dict, path, fallback));
  // 分品牌动态（UPDATES_PLAN.md §6.2：服务端一次取好最近 5 条作 prop 传入；
  // 无已发布动态时不传 updatesFeed，插槽不渲染占位）。
  const brandUpdates =
    evalModule && db && evalDetail
      ? await listPublishedUpdates(db, {
          brand: platform.slug,
          module: evalModule,
          limit: 5,
        }).catch(() => ({ items: [], nextCursor: null }))
      : { items: [], nextCursor: null };
  // 分品牌历史评分（静态数据文件驱动；有历史记录的品牌才传 historyFeed，
  // 插槽不渲染占位；追加快照只需往数据文件加数据，UI 不用改）。
  const historyLabels = buildHistoryLabels((path, fallback) => t(dict, path, fallback));
  const brandHistoryEntries =
    evalModule && evalDetail
      ? getBrandHistory(evalModule, platform.slug).map(({ snapshot, brand }) => ({
          snapshotId: snapshot.snapshotId,
          snapshotDate: snapshot.snapshotDate,
          note: snapshot.note,
          brand,
        }))
      : [];
  const historyDimensions = evalModule
    ? (getHistoryModule(latestHistorySnapshot(), evalModule)?.dimensions ?? [])
    : [];
  const headersList = await headers();
  const pageUrl = `https://${headersList.get("host") ?? "jb8.ai"}/${locale}/platform/${platform.slug}`;
  const reviewSummary = { average: effective.rating, count: effective.reviewCount, distribution };
  const reviewLabels: ReviewLabels = {
    title: t(dict, "reviews.title", "User reviews"),
    average: t(dict, "reviews.average", "Overall rating"),
    count: t(dict, "reviews.count", "Valid reviews"),
    distribution: t(dict, "reviews.distribution", "Rating breakdown"),
    noReviews: t(dict, "reviews.noReviews", "No reviews yet"),
    insufficient: t(dict, "reviews.insufficient", "Not enough reviews"),
    writeTitle: t(dict, "reviews.writeTitle", "Write a review"),
    yourRating: t(dict, "reviews.yourRating", "Your rating"),
    yourReview: t(dict, "reviews.yourReview", "Your review"),
    nickname: t(dict, "reviews.nickname", "Nickname"),
    nicknamePh: t(dict, "reviews.nicknamePh", "Enter a nickname"),
    submit: t(dict, "reviews.submit", "Submit review"),
    submitOk: t(dict, "reviews.submitOk", "Submitted. It will be shown after review."),
    loginNote: t(dict, "reviews.loginNote", "Reviews are submitted with a nickname and shown after moderation."),
    helpful: t(dict, "reviews.helpful", "Helpful"),
    reply: t(dict, "reviews.reply", "Reply"),
    report: t(dict, "reviews.report", "Report"),
    reportReason: t(dict, "reviews.reportReason", "Reason for reporting"),
    reportOk: t(dict, "reviews.reportOk", "Reported. Pending review."),
    adminReply: t(dict, "reviews.adminReply", "Admin reply"),
    replyPh: t(dict, "reviews.replyPh", "Write your reply…"),
    replySubmit: t(dict, "reviews.replySubmit", "Send reply"),
    replyOk: t(dict, "reviews.replyOk", "Reply posted."),
    updateOk: t(dict, "reviews.updateOk", "Review updated, pending approval."),
    submitFail: t(dict, "reviews.submitFail", "Submission failed. Please try again later."),
    replyFail: t(dict, "reviews.replyFail", "Reply failed. Please try again later."),
    distributionAria: t(dict, "reviews.distributionAria", "{stars} stars, {pct}% ({count} reviews)"),
    // P1 A-5：评论须登录。以下两 key 尚未写入 locales/*.json，缺 key 时用英文
    // 兜底（与本文件 t() 的既有约定一致）。两 key 已有十语言翻译（2026-11-30 俄语轮补 ru）。
    loginRequired: t(dict, "reviews.loginRequired", "Sign in to write a review. Reviews are shown after moderation."),
    loginAction: t(dict, "reviews.loginAction", "Sign in"),
  };

  const affiliateHref = `/api/affiliate/click?slug=${encodeURIComponent(platform.slug)}&source=organic`;
  // 2026-11-28 链接兜底：有真实 Affiliate 链接才走推广跳转；否则走官方网址
  //（/api/affiliate/click 内部同样兜底到官方网址，不写 Affiliate 统计）。
  // hasAffiliate 由 lib/content 按 lib/link-fallback 判定：占位链接（官方
  // 域名 + jb8 UTM）与空值均为 false。
  // P1 A-4：主按钮与奖励区 Claim 按钮曾指向同一目标（hasAffiliate 时均为
  // affiliateHref，否则均为 officialUrl），本轮删除奖励区 Claim 按钮，
  // 全页只保留此处一个主按钮（Visit platform）；奖励区 CTA 的目标与
  // 此处完全一致（核实见 P1 汇报），故不保留重复入口。
  const hasAffiliate = platform.hasAffiliate;
  // F1（N03）：分类名以 D1 platform_categories 为准（本地化短名），
  // 词典只作回退；无 D1 行时按 slug 回退，永不为空。
  const categoryDisplayMap = await getCategoryDisplayMap(db, locale, dict as unknown as Dictionary);
  const categoryName =
    categoryDisplayMap.get(platform.category)?.label ??
    categoryDisplayFallback(platform.category, locale, dict as unknown as Dictionary).label;

  // 相关平台简介去重（P1 A-6）：库里 5 家赌场共用同一模板简介
  //（shuffle/thrill/betfury/rainbet/roobet，见 P1 汇报缺口清单），同页
  // 相关卡片会显示雷同文案。展示层去重：简介重复时追加该平台已发布奖励
  // 标题（真实 DB 数据）或官网域名（真实 officialUrl）作区分，不编造新
  // 简介；简介本身的改写须由后台编辑 platforms.description（后台可编辑
  // 字段），见汇报。无简介的平台返回空串（该卡不渲染简介行，与旧行为一致）。
  const relatedBaseCounts = new Map<string, number>();
  for (const p of related) {
    const base = (p.description || p.tagline || "").trim();
    if (base) relatedBaseCounts.set(base, (relatedBaseCounts.get(base) ?? 0) + 1);
  }
  const relatedBlurbs = new Map<string, string>(
    related.map((p) => {
      const base = (p.description || p.tagline || "").trim();
      if (!base || (relatedBaseCounts.get(base) ?? 0) <= 1) return [p.slug, base] as const;
      const title = relatedRewardSummaries.get(p.slug)?.title ?? "";
      let host = "";
      try {
        host = new URL(p.officialUrl).hostname;
      } catch {
        host = "";
      }
      const suffix = title || host;
      return [p.slug, suffix ? `${base} — ${suffix}` : base] as const;
    }),
  );
  // 浏览/热度数字拆分（P1 A-1）：与 PlatformCard 同款，数字单独成段 + aria-label。
  const viewsParts = countParts(cardStrings.views, platformViews);
  const hotnessParts = countParts(cardStrings.hotness, platformHotness);
  // 验证码开关（P1 A-5）：Turnstile 站点 key 与服务端密钥须同时配置才启用
  //（见 lib/turnstile.ts 与 .env.example；密钥由用户在 Cloudflare
  // Dashboard 自行配置，未配置时登录 + 限频 + 待审核仍生效）。
  const turnstileSiteKey = isTurnstileConfigured()
    ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null)
    : null;

  // W-C（W-3，详情页统一标准）：结构化事实 / 奖金固定字段 / 问答式 About /
  // 官方外链。全部只用已核实字段（见 lib/detail-sections.ts 的 W-C 节）：
  // 支持链 / 语言在 D1 中无列 → 事实行缺失；流水 / 最低存款 / 最高提现 /
  // 适用游戏在 platform_rewards 中无结构化列 → 奖金行缺失；创始人 /
  // 上线时间 / 费率无字段 → About 问答缺失。缺失一律写明，不编数。
  const eligibilitySection = detailSections.find((s) => s.section === "eligibility");
  const toDateLabel = (value: string | null | undefined): string | null => {
    if (!value) return null;
    const day = value.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? formatVerifiedDate(day, locale) : null;
  };
  const evalReviewDateText = evalDetail
    ? (toDateLabel(evalDetail.reviewDate) ?? evalDetail.reviewDate)
    : "";
  const updatedLabel =
    (reward?.verified_at ? toDateLabel(reward.verified_at) : null) ??
    toDateLabel(factsMeta?.updatedAt ?? null);
  const verifiedLabel = reward?.verified_at ? toDateLabel(reward.verified_at) : null;
  const expiresLabel = reward?.expires_at ? toDateLabel(reward.expires_at) : null;
  const platformFacts = buildPlatformFacts({
    categoryName,
    tags: (platform.tags ?? []).map((tg) => tg.name),
    hasEligibilitySection: Boolean(eligibilitySection),
    updatedLabel,
    rating: effective.rating,
  });
  const bonusFacts = reward
    ? buildBonusFacts({ isAdult: platform.isAdult, reward, expiresLabel })
    : [];
  let officialHost = "";
  try {
    officialHost = platform.officialUrl ? new URL(platform.officialUrl).hostname : "";
  } catch {
    officialHost = platform.officialUrl;
  }
  const aboutQa = buildAboutQa({
    name: platform.name,
    description: platform.description || "",
    categoryName,
    officialUrl: platform.officialUrl,
    officialHost,
    rewardTitle: reward?.title ?? null,
    rewardStatus: reward?.status ?? null,
    hasEligibilitySection: Boolean(eligibilitySection),
    verifiedLabel,
  });
  // 官方外链：官网 + 备用链接（有且不同才列出），目标原样；逐条点通只做
  // 展示与有效性标注（HEAD + 2 秒超时，失败回落“未验证”，不阻塞渲染、
  // 不改目标；失效回退是 W-E 的，本包不做）。
  const officialLinks = buildOfficialLinks({
    officialUrl: platform.officialUrl,
    backupUrl: factsMeta?.backupUrl ?? null,
  });
  const linkChecks = await Promise.all(
    officialLinks.map((l) =>
      checkExternalLink(l.url).catch(() => ({ url: l.url, status: "unverified" as const })),
    ),
  );
  const linkStatusByUrl = new Map(linkChecks.map((c) => [c.url, c.status]));

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <nav aria-label={t(dict, "apps.breadcrumb", "Breadcrumb")} className="text-sm text-slate-400">
        <Link href={`/${locale}`} className="hover:text-slate-200">
          {t(dict, "nav.home", "Home")}
        </Link>
        {" / "}
        <Link
          href={`/${locale}/apps/${platform.category}`}
          className="hover:text-slate-200"
        >
          {categoryName}
        </Link>
        {" / "}
        <span className="text-slate-300">{platform.name}</span>
      </nav>

      <div className="mt-6 grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 2026-12-01 六维 D5：slot D 已取消，头部文章区改为全宽（原右栏为 D 位）。 */}
        <article className="card min-w-0 lg:col-span-3">
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip">{categoryName}</span>
            {/* Fun Web 子类目（H 组）：独立紫色 chip，与分类 chip、标签互不干扰。 */}
            {subcategories.map((s) => (
              <span
                key={s.slug}
                className="inline-flex items-center rounded-full border border-violet-400/40 bg-violet-400/10 px-2 py-0.5 text-[11px] font-semibold text-violet-200"
              >
                {s.name}
              </span>
            ))}
            {platform.isAdult ? (
              <span className="inline-flex items-center rounded-full border border-red-400/40 bg-red-400/10 px-2 py-0.5 text-[11px] font-bold text-red-300">
                {t(dict, "platform.adultOnlyBadge", "18+ · Adults only")}
              </span>
            ) : null}
          </p>
          {/* 标签（C 组，migration-016）：点击跳到本分类的标签筛选结果；缺译显示英文名并标注。 */}
          {platform.tags && platform.tags.length > 0 ? (
            <p className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400">
                {t(dict, "apps.tags", "Tags")}
              </span>
              {platform.tags.map((tg) => (
                <Link
                  key={tg.slug}
                  href={`/${locale}/apps/${platform.category}?tag=${encodeURIComponent(tg.slug)}`}
                  title={tg.fallback ? cardStrings.tagFallback : undefined}
                  data-tag-fallback={tg.fallback ? "en" : undefined}
                  className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-medium text-sky-200 hover:border-sky-300/60 hover:bg-sky-400/20"
                >
                  {tg.name}
                </Link>
              ))}
            </p>
          ) : null}
          {/* 2026-11-30 修复轮 3（白瓷砖改细条——观感版）：瓷砖改由带留白的外层
              容器承载（span bg-white + px-4 py-2），img 在里面小一圈
              （max-h-12、无 bg-white），字形四周有白边；总高仍约 64px，
              深色 Logo 样式不变。 */}
          <span
            className={
              logoNeedsTextChip(platform.slug)
                ? "mt-4 inline-flex items-center justify-center"
                : logoNeedsLightChip(platform.slug, platform.logoPath)
                  ? "mt-4 inline-flex items-center justify-center rounded-2xl bg-white px-4 py-2"
                  : "mt-4 inline-flex items-center justify-center"
            }
          >
            {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
                不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
            {logoNeedsTextChip(platform.slug) ? (
              <LogoTextChip slug={platform.slug} name={platform.name} size="lg" />
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveLogoPath(platform.slug, platform.logoPath)}
                  alt={fmt(cardStrings.brandAlt, { name: platform.name })}
                  width={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).width}
                  height={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).height}
                  className={
                    logoNeedsLightChip(platform.slug, platform.logoPath)
                      ? "max-h-12 w-auto max-w-full"
                      : "max-h-16 w-auto max-w-full rounded-2xl"
                  }
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
              </>
            )}
          </span>
          <h1 className="mt-3 text-3xl font-bold text-slate-100">
            {platform.name}
          </h1>
          {platformViews > 0 || platformHotness > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-slate-400">
              {platformViews > 0 ? (
                <span aria-label={fmt(cardStrings.views, { count: platformViews })}>
                  {viewsParts.before}
                  <span className="font-medium tabular-nums text-slate-300">{viewsParts.count}</span>
                  {viewsParts.after}
                </span>
              ) : null}
              {platformHotness > 0 ? (
                <span aria-label={fmt(cardStrings.hotness, { count: platformHotness })}>
                  {hotnessParts.before}
                  <span className="font-medium tabular-nums text-slate-300">{hotnessParts.count}</span>
                  {hotnessParts.after}
                </span>
              ) : null}
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            {platform.logoKind === "official"
              ? t(
                  dict,
                  "platform.officialLogoNote",
                  "The logo shown is the platform's official logo, used for identification. Platform names and trademarks belong to their respective owners.",
                )
              : platform.logoKind === "user"
                ? t(
                    dict,
                    "platform.userLogoNote",
                    "The logo shown is the brand's own mark as provided by the user for identification. It is neither an official brand-kit asset nor a JB8.ai secondary design. Platform names and trademarks belong to their respective owners.",
                  )
                : t(
                    dict,
                    "platform.brandNote",
                    "The brand card is a secondary design by JB8.ai (initial mark + wordmark + brand colour accents) and does not copy any official logo. Platform names and trademarks belong to their respective owners.",
                  )}
          </p>
          {platform.description ? (
            <p className="mt-4 leading-relaxed text-slate-300">
              {platform.description}
            </p>
          ) : (
            <p className="mt-4 leading-relaxed text-slate-400">
              {fmt(
                t(dict, "platform.noDescription", "An introduction for {name} will be added by the admin."),
                { name: platform.name },
              )}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {/* 2026-11-28 链接兜底：有真实 Affiliate 链接时主按钮走推广跳转
                （带 sponsored 标记）；否则主按钮直接链官方网址（不标
                sponsored，不走推广统计）；两者皆无时不渲染任何出站按钮。 */}
            {hasAffiliate ? (
              <TrackOutbound
                slug={platform.slug}
                href={affiliateHref}
                rel="noopener noreferrer sponsored"
                affiliate
                className="btn-primary"
              >
                {t(dict, "platform.visit", "Visit platform")}
              </TrackOutbound>
            ) : platform.officialUrl ? (
              <TrackOutbound
                slug={platform.slug}
                href={platform.officialUrl}
                className="btn-primary"
              >
                {t(dict, "platform.visit", "Visit platform")}
              </TrackOutbound>
            ) : null}
            {hasAffiliate && platform.officialUrl ? (
              <TrackOutbound slug={platform.slug} href={platform.officialUrl} className="btn-ghost">
                {t(dict, "platform.official", "Official website")}
              </TrackOutbound>
            ) : null}
          </div>
          <p className="mt-6 text-xs leading-relaxed text-slate-400">
            {hasAffiliate
              ? t(
                  dict,
                  "platform.affiliateNote",
                  "Promotional links carry an Affiliate partnership mark; clicking one follows our partner link. We do not promise any returns — please verify the platform's credentials and your local compliance requirements before participating.",
                )
              : platform.officialUrl
                ? t(
                    dict,
                    "platform.officialNote",
                    "This link goes directly to the platform's official website and carries no Affiliate tracking; we promise no returns — please verify the platform's credentials and your local compliance requirements before participating.",
                  )
                : t(dict, "platform.noOutboundLink", "No official link is available yet.")}
          </p>
        </article>
      </div>

      {/* 六维评测文章区（D11：评分摘要之后、平台事实之前；仅已发布评测的品牌渲染）。 */}
      {evalDetail ? (
        <EvaluationArticle
          detail={evalDetail}
          ranking={evalRanking}
          userRating={{ rating: effective.rating, count: effective.reviewCount }}
          userRatingEmpty={cardStrings.noRating}
          reviewDateText={evalReviewDateText}
          locale={locale}
          pageUrl={pageUrl}
          labels={evalLabels}
          updatesFeed={
            evalModule && brandUpdates.items.length > 0 ? (
              <BrandUpdatesFeed
                items={brandUpdates.items}
                locale={locale}
                labels={updatesLabels}
                viewAllHref={`/${locale}/evaluation?module=${evalModule}&tab=updates&brand=${platform.slug}`}
              />
            ) : undefined
          }
          historyFeed={
            evalModule && brandHistoryEntries.length > 0 ? (
              <BrandHistoryFeed
                entries={brandHistoryEntries}
                dimensions={historyDimensions}
                labels={historyLabels}
                badgeLabel={evalLabels.badgeLabel}
              />
            ) : undefined
          }
        />
      ) : null}

      {/* W-C（W-3）结构化事实：固定七行逐项核对，有就显示、没有就写明缺失、
          不编数。支持链 / 语言当前 D1 无列，一律显示“未提供”（见报告 §5 补列方案）。 */}
      <section aria-label={t(dict, "platform.factsTitle", "Platform facts")} data-testid="platform-facts" className="mt-12">
        <h2 className="text-xl font-semibold text-slate-100">
          {t(dict, "platform.factsTitle", "Platform facts")}
        </h2>
        <dl className="card mt-4 flex flex-col">
          {platformFacts.map((row) => {
            const labelKey =
              row.key === "category"
                ? "platform.factsCategory"
                : row.key === "chains"
                  ? "platform.factsChains"
                  : row.key === "languages"
                    ? "platform.factsLanguages"
                    : row.key === "regions"
                      ? "platform.factsRegions"
                      : row.key === "features"
                        ? "platform.factsFeatures"
                        : row.key === "rating"
                          ? "platform.factsRating"
                          : "platform.factsUpdated";
            const labelFallback =
              row.key === "category"
                ? "Category"
                : row.key === "chains"
                  ? "Supported chains"
                  : row.key === "languages"
                    ? "Languages"
                    : row.key === "regions"
                      ? "Regional restrictions"
                      : row.key === "features"
                        ? "Features"
                        : row.key === "rating"
                          ? "Rating"
                          : "Last updated";
            return (
              <div key={row.key} className="flex min-w-0 flex-col gap-1 border-b border-slate-700/50 py-3 last:border-b-0">
                <dt className="text-sm text-slate-400">{t(dict, labelKey, labelFallback)}</dt>
                <dd className="min-w-0 text-base leading-relaxed text-slate-200">
                  {row.key === "rating" ? (
                    row.value !== null ? (
                      <span>
                        {row.value}
                        <span className="text-slate-400">
                          {" · "}
                          {effective.reviewCount}{" "}
                          {t(dict, "reviews.count", "Valid reviews")}
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">{cardStrings.noRating}</span>
                    )
                  ) : row.key === "regions" && row.pointsToEligibility ? (
                    <a href="#detail-eligibility" className="inline-flex min-h-[44px] items-center text-[#7cc4ff] hover:underline">
                      {t(dict, "platform.factsRegionsSeeEligibility", "See the eligibility section below")}
                    </a>
                  ) : Array.isArray(row.value) ? (
                    <span className="flex flex-wrap gap-1.5">
                      {row.value.map((v) => (
                        <span key={v} className="inline-flex items-center rounded-full border border-slate-600/60 bg-slate-700/40 px-2.5 py-1 text-sm text-slate-200">
                          {v}
                        </span>
                      ))}
                    </span>
                  ) : row.value ? (
                    <span className="break-words">{row.value}</span>
                  ) : (
                    <span className="text-slate-400">
                      {t(dict, "platform.factMissing", "Not provided yet")}
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {/* W-C（W-3）官方外链：官网 + 备用链接，目标原样；逐条点通只做有效性
          标注（可访问 / 未能连通 / 未验证），不改目标、不走 Affiliate 跳转。 */}
      {officialLinks.length > 0 ? (
        <section aria-label={t(dict, "platform.linksTitle", "Official links")} data-testid="official-links" className="mt-12">
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "platform.linksTitle", "Official links")}
          </h2>
          <ul className="card mt-4 flex flex-col">
            {officialLinks.map((l) => {
              const status = linkStatusByUrl.get(l.url) ?? "unverified";
              return (
                <li key={l.url} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-700/50 py-2 last:border-b-0">
                  <TrackOutbound
                    slug={platform.slug}
                    href={l.url}
                    className="inline-flex min-h-[44px] min-w-0 items-center break-all text-base text-[#7cc4ff] hover:underline"
                  >
                    {l.kind === "backup"
                      ? t(dict, "platform.linksBackup", "Alternate official link")
                      : t(dict, "platform.linksOfficial", "Official website")}
                    {" — "}
                    {l.host}
                  </TrackOutbound>
                  <span
                    className={
                      status === "ok"
                        ? "inline-flex shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300"
                        : status === "unreachable"
                          ? "inline-flex shrink-0 rounded-full bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-300"
                          : "inline-flex shrink-0 rounded-full bg-slate-500/20 px-2.5 py-1 text-xs font-semibold text-slate-300"
                    }
                  >
                    {status === "ok"
                      ? t(dict, "platform.linkOk", "Link works")
                      : status === "unreachable"
                        ? t(dict, "platform.linkUnreachable", "Could not connect")
                        : t(dict, "platform.linkUnverified", "Not verified")}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            {t(
              dict,
              "platform.linksNote",
              "Link status is checked when this page loads. If a link does not open, please use the official website address shown.",
            )}
          </p>
        </section>
      ) : null}

      {/* B 组 migration-015：18+ 徽章与成人合规区以 isAdult 为准；fun-web 非成人站
          （ESLive 体育直播）显示体育直播合规提示，不加 18+。 */}
      {platform.isAdult ? (
        <section
          aria-label={t(dict, "platform.funWebComplianceTitle", "18+ · Adults only")}
          data-testid="fun-web-compliance"
          className="mt-12"
        >
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "platform.funWebComplianceTitle", "18+ · Adults only")}
          </h2>
          <div className="card mt-4">
            <p className="text-sm leading-relaxed whitespace-pre-line text-slate-300">
              {t(
                dict,
                "platform.funWebComplianceBody",
                "Adults only (18+): you must be 18 or older (or the age of majority in your jurisdiction) to use this platform. Adult content is restricted or prohibited in some regions; please follow your local laws and regulations.",
              )}
            </p>
          </div>
        </section>
      ) : platform.category === "fun-web" ? (
        <section
          aria-label={t(dict, "platform.sportsComplianceTitle", "Live sports streaming notice")}
          data-testid="fun-web-sports-compliance"
          className="mt-12"
        >
          <h2 className="text-xl font-semibold text-slate-100">
            {t(dict, "platform.sportsComplianceTitle", "Live sports streaming notice")}
          </h2>
          <div className="card mt-4">
            <p className="text-sm leading-relaxed whitespace-pre-line text-slate-300">
              {t(
                dict,
                "platform.sportsComplianceBody",
                "Please follow your local laws and regulations. Some event streams may be restricted in certain regions due to broadcasting rights or local rules — check the rules where you are before watching.",
              )}
            </p>
          </div>
        </section>
      ) : null}

      <section id="rewards" aria-label={t(dict, "platform.rewards", "Rewards")} className="cv-below-fold mt-12">
        <h2 className="text-xl font-semibold text-slate-100">
          {t(dict, "platform.rewards", "Rewards")}
        </h2>
        {reward ? (
          <div
            data-testid="reward-card"
            className="mt-4 min-w-0 overflow-hidden rounded-2xl border border-amber-200/50 bg-gradient-to-br from-amber-50 via-orange-100 to-amber-200 p-4 text-slate-800 shadow-sm sm:p-5"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              {/* 品牌牌底衬（Logo 替换轮 B 组）：旧 SVG 为透明底白字，浅色暖卡上
                  垫深色底；新 PNG 黑字品牌（manifest surface="light"）反过来垫
                  白底，否则黑字在深底芯片上隐形。白字新 PNG 沿用深色底。 */}
              <span
                className={
                  logoNeedsTextChip(platform.slug)
                    ? "shrink-0"
                    : logoNeedsLightChip(platform.slug, platform.logoPath)
                      ? "shrink-0 rounded-lg bg-white px-2 py-1"
                      : "shrink-0 rounded-lg bg-[#0d1428] px-2 py-1"
                }
              >
                {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
                    不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
                {logoNeedsTextChip(platform.slug) ? (
                  <LogoTextChip slug={platform.slug} name={platform.name} size="xs" />
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveLogoPath(platform.slug, platform.logoPath)}
                      alt={fmt(cardStrings.brandAlt, { name: platform.name })}
                      width={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).width}
                      height={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).height}
                      className="max-h-8 w-auto max-w-[120px]"
                      loading="lazy"
                      decoding="async"
                    />
                  </>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-bold text-slate-900">{reward.title || platform.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  {effective.rating !== null ? (
                    <>
                      <RatingStars value={effective.rating} size="sm" />
                      <span className="font-semibold tabular-nums">
                        {effective.rating.toFixed(1)} / 5
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-slate-600">{cardStrings.noRating}</span>
                  )}
                </p>
              </div>
            </div>
            {reward.badge || reward.amount !== null || reward.qualifier ? (
              <div className="mt-3 min-w-0">
                <RewardAmount
                  amount={reward.amount}
                  currency={reward.currency}
                  qualifier={reward.qualifier}
                  locale={locale}
                  templates={rewardAmountTemplatesFromDict(dict)}
                  fallback={reward.badge}
                  className="block w-full min-w-0 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-1.5 text-center font-bold whitespace-nowrap text-amber-950 shadow-sm"
                  style={{ fontSize: "clamp(10px, 3.1vw, 13px)", lineHeight: 1.4 }}
                  testId="reward-badge"
                />
              </div>
            ) : null}
            {/* 非已核实状态诚实角标：待核实 / 已结束 / 无公开活动（C 组 2026-11-27）。 */}
            {reward.status === "pending_verification" ? (
              <p className="mt-3">
                <span className="inline-flex rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-900">
                  {t(dict, "platform.rewardPending", "Pending verification")}
                </span>
              </p>
            ) : reward.status === "ended" ? (
              <p className="mt-3">
                <span className="inline-flex rounded-full bg-slate-500/20 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {t(dict, "platform.rewardEnded", "Ended")}
                </span>
              </p>
            ) : reward.status === "no_activity" ? (
              <p className="mt-3">
                <span className="inline-flex rounded-full bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-900">
                  {t(dict, "platform.rewardNoActivity", "No public promotion")}
                </span>
              </p>
            ) : null}
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-slate-700">
              {reward.body}
            </p>
            {reward.terms ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{reward.terms}</p>
            ) : null}
            {/* badge 前台回退文案（2026-11-30 收尾汇报 §6.3）：奖励行回退中文/英文时
                标注对应语言来源，绝不悄悄展示；native 时不渲染。 */}
            {reward.translation_status === "fallback_zh" ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {t(dict, "platform.translatedFallbackZh", "Translated from the Chinese version.")}
              </p>
            ) : reward.translation_status === "fallback_en" ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {t(dict, "platform.translatedFallback", "Translated from the English version.")}
              </p>
            ) : null}
            {/* W-C（W-3）奖金卡固定字段：适用人群 / 流水 / 最低存款 / 最高提现 /
                适用游戏 / 有效期，六行固定；当前 D1 只有 expires_at 与 is_adult
                可填，其余缺失写明、不编数（补列方案见报告 §5）。 */}
            <dl data-testid="bonus-facts" aria-label={t(dict, "platform.bonusFactsTitle", "Bonus details")} className="mt-4 flex flex-col rounded-xl bg-white/40 p-3">
              <dt className="sr-only">{t(dict, "platform.bonusFactsTitle", "Bonus details")}</dt>
              {bonusFacts.map((row) => {
                const labelKey =
                  row.key === "audience"
                    ? "platform.bonusAudience"
                    : row.key === "wagering"
                      ? "platform.bonusWagering"
                      : row.key === "minDeposit"
                        ? "platform.bonusMinDeposit"
                        : row.key === "maxCashout"
                          ? "platform.bonusMaxCashout"
                          : row.key === "gameTypes"
                            ? "platform.bonusGameTypes"
                            : "platform.bonusValidUntil";
                const labelFallback =
                  row.key === "audience"
                    ? "Eligible users"
                    : row.key === "wagering"
                      ? "Wagering requirement"
                      : row.key === "minDeposit"
                        ? "Minimum deposit"
                        : row.key === "maxCashout"
                          ? "Maximum withdrawal"
                          : row.key === "gameTypes"
                            ? "Eligible games"
                            : "Valid until";
                return (
                  <div key={row.key} className="flex min-w-0 flex-col gap-0.5 border-b border-amber-900/10 py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-3">
                    <dt className="shrink-0 text-sm text-slate-600 sm:w-36">{t(dict, labelKey, labelFallback)}</dt>
                    <dd className="min-w-0 text-base leading-relaxed font-medium break-words text-slate-900">
                      {row.key === "audience" && row.value ? (
                        t(dict, "platform.bonusAdultOnly", "Adults only (18+)")
                      ) : row.key === "validUntil" && row.ended ? (
                        t(dict, "platform.rewardEnded", "Ended")
                      ) : row.value ? (
                        row.value
                      ) : (
                        <span className="font-normal text-slate-500">
                          {t(dict, "platform.factMissing", "Not provided yet")}
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {/* 最后核验时间（按页面语言格式化），只显示日期，不显示来源域名/链接。
                2026-11-30 用户纠正：前台绝不显示来源域名——显示第三方域名等于
                给别家打广告；P1 A-7“显示真实域名”规则作废。source_url 只作后台
                内部可追溯字段（以后换联盟链接），前台不渲染。无 verified_at 时整行不渲染。 */}
            {reward.verified_at && formatVerifiedDate(reward.verified_at, locale) ? (
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-slate-600">
                <span>
                  {fmt(t(dict, "platform.rewardVerifiedOn", "Last verified: {date}"), {
                    date: formatVerifiedDate(reward.verified_at, locale) as string,
                  })}
                </span>
              </p>
            ) : null}
            {/* P1 A-4：奖励区 Claim 按钮已删除——它与页首 Visit 主按钮指向
                同一目标（有真实 Affiliate 时为推广跳转，否则为官网），
                全页只保留一个主按钮；奖励区不再放重复出站按钮。 */}
            {reward.disclaimer ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-600">{reward.disclaimer}</p>
            ) : null}
          </div>
        ) : (
          <div className="card mt-4">
            <p className="text-sm text-slate-400">
              {t(dict, "platform.noRewards", "No rewards available yet")}
            </p>
          </div>
        )}
      </section>

      {detailSections.length > 0 ? (
        <>
          {detailSections.map((s) => (
            <section
              key={s.section}
              id={`detail-${s.section}`}
              aria-label={s.title}
              data-testid={`detail-section-${s.section}`}
              className="cv-below-fold mt-12"
            >
              <h2 className="text-xl font-semibold text-slate-100">
                {t(dict, `platform.${s.section}`, s.title)}
              </h2>
              {s.machine_translated ? (
                <p className="mt-1 text-xs text-slate-400">
                  {t(dict, "platform.translatedFallback", "Translated from the English version.")}
                </p>
              ) : null}
              <div className="card mt-4">
                <p className="text-sm leading-relaxed whitespace-pre-line text-slate-300">
                  {s.body}
                </p>
              </div>
            </section>
          ))}
        </>
      ) : null}

      {/* W-C（W-3）问答式 About：答案只用已核实字段；创始人 / 上线时间 /
          费率在 D1 中无字段，一律写明暂无资料、以官方为准，不编造。 */}
      <section aria-label={fmt(t(dict, "platform.aboutTitle", "About {name}"), { name: platform.name })} data-testid="about-qa" className="cv-below-fold mt-12">
        <h2 className="text-xl font-semibold text-slate-100">
          {fmt(t(dict, "platform.aboutTitle", "About {name}"), { name: platform.name })}
        </h2>
        <div className="card mt-4 flex flex-col gap-5">
          {aboutQa.map((item) => {
            const questionFallback =
              item.id === "what-is"
                ? "What is {name}?"
                : item.id === "category"
                  ? "What kind of platform is {name}?"
                  : item.id === "official-website"
                    ? "What is the official website of {name}?"
                    : item.id === "rewards"
                      ? "What rewards does {name} offer?"
                      : item.id === "regions"
                        ? "Are there any regional restrictions?"
                        : item.id === "founders"
                          ? "Who founded {name}?"
                          : item.id === "launched"
                            ? "When did {name} launch?"
                            : item.id === "fees"
                              ? "What are the fees on {name}?"
                              : "When was this information last verified?";
            return (
              <div key={item.id}>
                <h3 className="text-base font-semibold text-slate-100">
                  {fmt(t(dict, item.questionKey, questionFallback), { name: platform.name })}
                </h3>
                {item.kind === "link" && item.href ? (
                  <p className="mt-1">
                    <TrackOutbound
                      slug={platform.slug}
                      href={item.href}
                      className="inline-flex min-h-[44px] items-center break-all text-base text-[#7cc4ff] hover:underline"
                    >
                      {item.answer}
                    </TrackOutbound>
                  </p>
                ) : item.pointsToEligibility ? (
                  <p className="mt-1">
                    <a href="#detail-eligibility" className="inline-flex min-h-[44px] items-center text-base text-[#7cc4ff] hover:underline">
                      {t(dict, "platform.factsRegionsSeeEligibility", "See the eligibility section below")}
                    </a>
                  </p>
                ) : item.answer ? (
                  <p className="mt-1 text-base leading-relaxed whitespace-pre-line text-slate-300">
                    {item.answer}
                  </p>
                ) : (
                  <p className="mt-1 text-base leading-relaxed text-slate-400">
                    {item.rewardState === "ended"
                      ? t(dict, "platform.rewardEnded", "Ended")
                      : item.rewardState === "no_activity"
                        ? t(dict, "platform.rewardNoActivity", "No public promotion")
                        : t(dict, "platform.aboutNotAvailable", "Not available yet. Please check the official website.")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="FAQ" className="cv-below-fold mt-12">
        <h2 className="text-xl font-semibold text-slate-100">FAQ</h2>
        {faqs.length > 0 ? (
          <div className="card mt-4 flex flex-col gap-4">
            {faqs.map((f) => (
              <div key={f.id}>
                <h3 className="font-semibold text-slate-100">{f.question}</h3>
                <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-slate-400">
                  {f.answer}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="card mt-4">
            <p className="text-sm text-slate-400">
              {t(dict, "platform.noFaqs", "No FAQs yet.")}
            </p>
          </div>
        )}
      </section>

      <ReviewSection
        slug={platform.slug}
        locale={locale}
        initialSummary={reviewSummary}
        initialReviews={initialReviews}
        labels={reviewLabels}
        loggedIn={Boolean(sessionUser)}
        displayName={sessionUser?.user.display_name ?? ""}
        loginUrl={`/${locale}/login`}
        turnstileSiteKey={turnstileSiteKey}
      />

      {related.length > 0 ? (
        <section className="cv-below-fold mt-12">
          <h2 className="mb-4 text-xl font-semibold text-slate-100">
            {t(dict, "platform.related", "Related platforms")}
          </h2>
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p) => (
              <article
                key={p.slug}
                className="card transition hover:border-[#7cc4ff]/40"
              >
                <h3 className="truncate text-base font-semibold">
                  <Link
                    href={`/${locale}/platform/${p.slug}`}
                    className="text-slate-100 hover:text-[#7cc4ff]"
                  >
                    {p.name}
                  </Link>
                </h3>
                {relatedBlurbs.get(p.slug) ? (
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                    {relatedBlurbs.get(p.slug)}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
