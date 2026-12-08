"use client";

/**
 * Web3 App 平台卡片（B 组）：点击卡片先记一次 card 点击（/api/track/click，
 * 失败不阻塞跳转），再进平台详情页。
 *
 * 本地化（A 组，V3.8 修复）：评分、评价数、点击数、“查看详情”按钮、
 * 图片 alt 与分类 chip 全部由服务端页以 `strings` / `categoryLabel`
 * 传入（locales/*.json 的 `platformCard` / `category` 组），不再写死中文；
 * 未传时用英文兜底。视觉样式不动（D 组所有）。
 * 首屏加载（D 组视觉修复，2026-11-25）：`eager` 为 true 时品牌牌
 * 立即加载（loading="eager" + fetchPriority="high"），否则 lazy——
 * /apps 推荐卡片曾因全部 lazy 导致 OKX 品牌牌首屏 pending、只剩
 * 占位，修掉 pending 占位图的根因；分类列表仅首屏前 4 张 eager。
 * B 组 2026-11-25：品牌牌放在一层极淡的底衬瓷砖上——图片加载中或
 * 局部渲染时，瓷砖先占住一块干净的区域，不再出现撕裂的灰色碎片；
 * 品牌牌 SVG 本身已去掉轨道环/副标题等细线装饰（见 public/platforms）。
 * 评分展示（W-D 方案 A，2026-11-30）：无评分时不渲染空星星，评价数位显示
 * strings.noRating“暂无评分”；有评分时显示星级 + 分数 + 评价数。
 */
import Link from "next/link";
import BrowseFilterLink from "./BrowseFilterLink";
import { countParts, fmt, type PlatformCardStrings } from "@/lib/apps-strings";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import { IS_STAGING_BUILD } from "@/lib/staging";
import { dedupeTags, type PlatformTag } from "@/lib/tags";
import RewardAmount from "@/components/RewardAmount";
import type { RewardAmountTemplates } from "@/lib/rewards";
import EvaluationBadge from "@/components/evaluation/EvaluationBadge";

export interface PlatformCardData {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  logoPath: string;
  category: string;
  /** 成人内容标记（B 组 migration-015，platforms.is_adult）：true = 显示 18+ 徽章。 */
  isAdult: boolean;
}

const DEFAULT_STRINGS: PlatformCardStrings = {
  noRating: "No rating yet",
  noReviews: "No reviews yet",
  reviews: "{count} reviews",
  clicks: "{count} clicks",
  views: "{count} views",
  hotness: "Hotness {count}",
  viewDetails: "View details",
  brandAlt: "{name} brand logo",
  reward: "Reward",
  updated: "Updated {date}",
  adultOnly: "18+",
  insufficientReviews: "Not enough reviews",
  tagFallback: "Shown in English (translation pending)",
};

function Stars({ value }: { value: number | null }) {
  // 方案 A（W-D，2026-11-30）：value 为 null（无评分）时不渲染任何星星——
  // 绝不出现空星星 ☆☆☆☆☆ 占位；“暂无评分”文案由下方评价数位单独显示一次
  //（见数字区），否则同一卡片出现两次。返回 null，不占位。
  if (value === null) return null;
  const full = Math.round(value);
  return (
    <span className="flex items-center gap-1 text-sm">
      <span aria-label={`${value} / 5`} className="inline-flex items-center gap-0.5 text-amber-400">
        {[0, 1, 2, 3, 4].map((i) => (
          <svg key={i} width="14" height="14" viewBox="0 0 24 24" fill={i < full ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
        ))}
      </span>
      <span className="font-semibold tabular-nums text-slate-100">{value.toFixed(1)}</span>
    </span>
  );
}

/**
 * 数字指标（P1 A-1）：模板按 {count} 拆成前/数字/后三段，数字单独包在
 * tabular-nums 的 span 里；整段以 fmt 后的完整短语作 aria-label，读屏逐项
 * 读出 "22 reviews" 而不是与前面的 "4.5" 粘成 "4.522 reviews"。
 */
function Metric({
  template,
  count,
  className,
}: {
  template: string;
  count: number;
  className?: string;
}) {
  const parts = countParts(template, count);
  return (
    <span aria-label={fmt(template, { count })} className={className ?? "text-xs text-slate-400"}>
      {parts.before}
      <span className="font-medium tabular-nums text-slate-300">{parts.count}</span>
      {parts.after}
    </span>
  );
}

/** 指标之间的视觉分隔（读屏隐藏，避免多读一个字符）。 */
function MetricSep() {
  return (
    <span aria-hidden="true" className="text-xs text-slate-600">
      ·
    </span>
  );
}

export default function PlatformCard({
  locale,
  platform,
  rating,
  reviewCount,
  clicks,
  views = 0,
  hotness = 0,
  updatedAt = null,
  rewardSummary = null,
  rewardBadge = null,
  rewardAmount = null,
  rewardAmountTemplates = null,
  strings = DEFAULT_STRINGS,
  categoryLabel,
  subcategoryName = null,
  tags = [],
  eager,
  /**
   * 对比勾选（P1 A-2，仅分类页传入）：compareHref 为切换该平台进/出对比
   * 的链接；未传时不渲染对比入口（总览页等无对比功能）。已选满 3 个时
   * 未选平台传 compareDisabled，渲染为不可点的占位（不跳转、不误导）。
   */
  compareHref,
  compareSelected = false,
  compareDisabled = false,
  compareLabel = "Compare",
  compareSelectedLabel = "Added to compare",
  /**
   * 六维评测徽章（D10：评测只在 App 里展示）。只在调用方传入时渲染；
   * 无已发布分数时 EvaluationBadge 不渲染任何占位（新数据政策）。
   */
  evaluationComposite,
  evaluationGrade = null,
  evaluationLabel = "6D",
}: {
  locale: string;
  platform: PlatformCardData;
  rating: number | null;
  reviewCount: number;
  clicks: number;
  /** 展示用浏览数（手动锁定值或 0；自动统计不存在时为 0，不显示）。 */
  views?: number;
  /** 展示用热度（手动锁定值或本周去重点击数；与 clicks 相同则不重复显示）。 */
  hotness?: number;
  /** 平台资料更新时间（ISO 字符串；无值时不显示该行）。 */
  updatedAt?: string | null;
  /** 已发布奖励标题摘要（无奖励时为 null，整行不占位、不编造）。 */
  rewardSummary?: string | null;
  /** 奖励徽章（如有，随摘要行一并显示）。 */
  rewardBadge?: string | null;
  /** 结构化奖励金额（P1 L-1，migration-045）：齐全时优先按 locale 渲染金额，
   * 缺失时回退 rewardBadge 原文；rewardSummary 仍作标题摘要。 */
  rewardAmount?: { amount: number | null; currency: string | null; qualifier: string | null } | null;
  /** 结构化奖励的 qualifier 文案模板（按 locale 由调用方从字典组装）。 */
  rewardAmountTemplates?: RewardAmountTemplates | null;
  strings?: PlatformCardStrings;
  categoryLabel?: string;
  /**
   * Fun Web 子类目名（H 组，2026-11-27）：有值时以独立的紫色描边 chip 展示，
   * 与分类 chip、与 C 组的标签互不干扰；无归属时不渲染、不占位。
   */
  subcategoryName?: string | null;
  /**
   * 标签（C 组，2026-11-27，migration-016）：按当前语言本地化后的名称；
   * 缺译时 fallback=true，显示英文名并以 title 标注。点击跳到本分类的
   * 标签筛选结果（?tag=<slug>）。无标签时不渲染、不占位。
   */
  tags?: PlatformTag[];
  /** 首屏可见的卡片传 true：品牌牌立即加载，不留 pending 占位。 */
  eager?: boolean;
  /** 对比切换链接（P1 A-2）：仅分类页传入，未传时不渲染对比入口。 */
  compareHref?: string;
  /** 该平台已在对比中。 */
  compareSelected?: boolean;
  /** 对比已满 3 个且本平台未选：渲染为不可点的占位。 */
  compareDisabled?: boolean;
  /** 对比入口文案（未选时；分类页按当前语言传入）。 */
  compareLabel?: string;
  /** 对比入口文案（已选时）。 */
  compareSelectedLabel?: string;
  /** 六维综合分（无已发布评测时为 null；未传时不渲染徽章）。 */
  evaluationComposite?: number | null;
  /** 六维评级（A/A-/B+/B/C+/C/D；无评测时为 null）。 */
  evaluationGrade?: string | null;
  /** 六维徽章前缀文案。 */
  evaluationLabel?: string;
}) {
  const href = `/${locale}/platform/${platform.slug}`;
  // Logo 替换轮 B 组：staging 只读展示，点击统计不上报（服务端亦短路）。
  const track = () => {
    if (IS_STAGING_BUILD) return;
    try {
      void fetch("/api/track/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: platform.slug, type: "card" }),
        keepalive: true,
      });
    } catch {
      // 统计失败不阻塞跳转。
    }
  };
  // 更新时间按页面语言格式化；非法日期不显示该行（绝不显示 "Invalid Date"）。
  const updatedDate = (() => {
    if (!updatedAt) return null;
    const d = new Date(updatedAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
  })();
  return (
    <article className="card group flex min-w-0 flex-col gap-2 transition duration-300 hover:-translate-y-1 hover:border-brand/60 hover:shadow-lg hover:shadow-brand/10 focus-within:border-brand/60 motion-reduce:transform-none motion-reduce:transition-none">
      {/* 2026-11-30 修复轮 3（白瓷砖改细条——观感版）：
          轮 2 把瓷砖收成 max-h-12 + max-w-44，线上仍读作占满卡顶的大白块——
          根因是字形贴到 PNG 边、瓷砖 = img 自身 bg-white，字形与瓷砖边缘
          零留白。改法：瓷砖改由带留白的外层容器承载（span bg-white +
          px-3 py-1.5），img 在里面小一圈（max-h-8 + max-w-40、无 bg-white），
          字形四周有白边、瓷砖读作细条。h-20 Logo 区与名字基线对齐不动；
          深色 Logo 不走瓷砖容器，样式不变。 */}
      <Link href={href} onClick={track} aria-label={platform.name} className="flex h-20 items-center justify-center overflow-hidden rounded-xl bg-white/[0.03] px-3 py-2 transition hover:bg-white/[0.05] hover:opacity-90">
        {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
            不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
        {logoNeedsTextChip(platform.slug) ? (
          <LogoTextChip slug={platform.slug} name={platform.name} size="md" />
        ) : (
          <span
            className={
              logoNeedsLightChip(platform.slug, platform.logoPath)
                ? "inline-flex items-center justify-center rounded-lg bg-white px-3 py-1.5"
                : "inline-flex items-center justify-center"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolveLogoPath(platform.slug, platform.logoPath)}
              alt={fmt(strings.brandAlt, { name: platform.name })}
              width={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).width}
              height={getLogoDims(resolveLogoPath(platform.slug, platform.logoPath)).height}
              className={
                logoNeedsLightChip(platform.slug, platform.logoPath)
                  ? "max-h-8 w-auto max-w-40 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                  : "max-h-16 w-auto max-w-full transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
              }
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
            />
          </span>
        )}
      </Link>
      <h2 className="min-w-0 truncate text-base font-semibold text-slate-100">
        <Link href={href} onClick={track} className="flex min-h-11 items-center hover:text-brand">
          <span className="truncate">{platform.name}</span>
        </Link>
      </h2>
      {platform.description ? (
        <p className="line-clamp-3 min-w-0 text-sm leading-relaxed text-slate-400">{platform.description}</p>
      ) : null}
      {rewardSummary || rewardAmount ? (
        <p className="flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-2.5 py-1.5 text-xs leading-snug text-amber-200/90">
          <span className="shrink-0 font-semibold">{strings.reward}</span>
          {rewardSummary ? <span className="min-w-0 flex-1 truncate">{rewardSummary}</span> : null}
          {rewardAmount && rewardAmountTemplates ? (
            <RewardAmount amount={rewardAmount.amount} currency={rewardAmount.currency} qualifier={rewardAmount.qualifier} locale={locale} templates={rewardAmountTemplates} className="max-w-32 shrink-0 truncate rounded-full bg-amber-400/20 px-1.5 py-px text-[10px] font-semibold text-amber-200" />
          ) : rewardBadge ? (
            <span className="max-w-24 shrink-0 truncate rounded-full bg-amber-400/20 px-1.5 py-px text-[10px] font-semibold text-amber-200">{rewardBadge}</span>
          ) : null}
        </p>
      ) : null}
      {(() => {
        const shownTags = dedupeTags(tags, [categoryLabel, subcategoryName]);
        return shownTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {shownTags.map((t) => (
            <Link
              key={t.slug}
              href={`/${locale}/apps/${platform.category}?tag=${encodeURIComponent(t.slug)}`}
              title={t.fallback ? strings.tagFallback : undefined}
              data-tag-fallback={t.fallback ? "en" : undefined}
              className="inline-flex items-center rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand-soft hover:border-brand/60 hover:bg-brand/20"
            >
              {t.name}
            </Link>
          ))}
        </div>
        ) : null;
      })()}
      {/* 数字区（P1 A-1 + 方案 A W-D 2026-11-30）：星级、评价数、浏览、热度、点击各为
          独立元素，带单位与 aria-label，之间以 "·" 分隔；无评分（rating null，
          即连 35 人模拟默认都没有）时评价数位只显示一次 strings.noRating
          “暂无评分”，不渲染空星星、不显示“评价不足”。
          2026-12-03 视觉修复打包 lane ⑦：每个“分隔符 + 指标”包成
          whitespace-nowrap 的 inline-flex 单元——换行只发生在单元之间，
          分隔符不再孤悬行尾、指标不再被拦腰截断（“浏览 ·”尾带点、
          “热度 742 / 651 点击”掉行即此因）。 */}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        <span className="chip">{categoryLabel ?? platform.category}</span>
        {subcategoryName ? (
          <span className="inline-flex items-center rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand-soft">
            {subcategoryName}
          </span>
        ) : null}
        {platform.isAdult ? (
          <span className="inline-flex items-center rounded-full border border-red-400/40 bg-red-400/10 px-2 py-0.5 text-[11px] font-bold text-red-300">
            {strings.adultOnly}
          </span>
        ) : null}
        {evaluationComposite !== undefined ? (
          <EvaluationBadge
            composite={evaluationComposite}
            grade={evaluationGrade}
            label={evaluationLabel}
          />
        ) : null}
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <Stars value={rating} />
          <MetricSep />
          {rating !== null ? (
            <Metric template={strings.reviews} count={reviewCount} />
          ) : (
            <span className="text-xs text-slate-400">{strings.noRating}</span>
          )}
        </span>
        {views > 0 ? (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <MetricSep />
            <Metric template={strings.views} count={views} />
          </span>
        ) : null}
        {hotness > 0 && hotness !== clicks ? (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <MetricSep />
            <Metric template={strings.hotness} count={hotness} />
          </span>
        ) : null}
        {clicks > 0 ? (
          <span className="ml-auto inline-flex items-center gap-2 whitespace-nowrap">
            <MetricSep />
            <Metric template={strings.clicks} count={clicks} />
          </span>
        ) : null}
      </div>
      {updatedDate ? (
        <p className="text-xs text-slate-400">{fmt(strings.updated, { date: updatedDate })}</p>
      ) : null}
      <div className="flex flex-wrap gap-2 pt-1">
        <Link href={href} onClick={track} className="btn-ghost min-h-11 px-4 py-2.5 text-xs">
          {strings.viewDetails}
        </Link>
        {compareHref && !compareDisabled ? (
          <BrowseFilterLink
            href={compareHref}
            ariaPressed={compareSelected}
            className={
              compareSelected
                ? "inline-flex min-h-11 items-center rounded-full bg-brand/90 px-4 py-2.5 text-xs font-semibold text-brand-ink"
                : "inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 py-2.5 text-xs text-slate-300 hover:border-white/30"
            }
          >
            {compareSelected ? compareSelectedLabel : compareLabel}
          </BrowseFilterLink>
        ) : compareHref && compareDisabled ? (
          <span
            title={compareLabel}
            aria-disabled="true"
            className="inline-flex min-h-11 items-center rounded-full border border-white/10 px-4 py-2.5 text-xs text-slate-600"
          >
            {compareLabel}
          </span>
        ) : null}
      </div>
    </article>
  );
}
