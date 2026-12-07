"use client";

/**
 * 动态卡片（全站流与分品牌流共用；用户 12:42 动态页截图的卡片结构：
 * 标题 + 摘要 + 可选配图 + 底部（渠道徽章 + 账号名 + 相对时间）。
 * 标题链原文（新标签页打开，不走 Affiliate、不标 sponsored，动态不是广告）。
 * 只用紫色 token / 站内 .card，不写死色值。
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { UpdateItem } from "@/lib/evaluation-updates";
import {
  channelLabel,
  formatResearchDailyAsOf,
  formatUpdateTime,
  type UpdatesLabels,
} from "./updates-labels";

const channelBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300";
const hotBadgeClass =
  "inline-flex shrink-0 items-center rounded-full bg-violet-500/90 px-2 py-0.5 text-[11px] font-semibold text-white";
const pinnedBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 px-2 py-0.5 text-[11px] font-medium text-violet-300";
/** 研报日报徽章（与首页 FeaturedLive 同款 sky 色，见 lib/featured-feed.ts isResearchDaily）。 */
const researchDailyBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-sky-400/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300";

export default function UpdateCard({
  item,
  brandName,
  locale,
  labels,
  compact = false,
}: {
  item: UpdateItem;
  /** 品牌显示名（全站流显示；分品牌流内不重复显示）。 */
  brandName?: string | null;
  locale: string;
  labels: UpdatesLabels;
  compact?: boolean;
}) {
  // 研报日报：徽章 + 覆盖日（发布日 − 1 天），与首页动态流一致；
  // 本列表不重排（超 2 小时沉底只适用于首页动态流排序）。
  const dailyAsOf = item.isResearchDaily
    ? formatResearchDailyAsOf(item.publishedAt, locale, labels)
    : "";
  // 水合门控（React 418 follow-up，2026-12-05）：相对时间文案渲染期
  // 默认 nowMs = Date.now()，服务端渲染时刻与客户端水合时刻相差数百
  // 毫秒至数秒，恰跨 60 秒 / 60 分钟 / 24 小时 / 7 天阈值时两端文案
  // 不同。mounted 前不渲染相对时间（两端同为空），rAF 后再渲染
  // （418 lane 同款模式；dailyAsOf 用 UTC 显式时区，本就确定，不门控）。
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <article className="card min-w-0 p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {brandName ? (
          <span className="min-w-0 truncate text-sm font-semibold text-slate-100">{brandName}</span>
        ) : null}
        <span className={channelBadgeClass}>{channelLabel(item.channel, labels)}</span>
        {item.isResearchDaily ? (
          <span className={researchDailyBadgeClass}>{labels.researchDaily}</span>
        ) : null}
        {item.kind === "hot" ? <span className={hotBadgeClass}>{labels.hot}</span> : null}
        {item.isPinned ? <span className={pinnedBadgeClass}>{labels.pinned}</span> : null}
        <span className="ml-auto shrink-0 text-xs text-slate-400">
          {mounted ? formatUpdateTime(item.publishedAt, locale, labels) : ""}
          {dailyAsOf ? ` · ${dailyAsOf}` : null}
        </span>
      </div>
      <h3 className={`mt-2 min-w-0 font-semibold text-slate-100 ${compact ? "line-clamp-2 text-base" : "line-clamp-2 text-lg"}`}>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          title={labels.viewOriginal}
          className="hover:text-violet-300"
        >
          {item.title}
        </a>
      </h3>
      {item.summary ? (
        <p className={`mt-1.5 text-sm leading-relaxed text-slate-300 ${compact ? "line-clamp-2" : "line-clamp-3"}`}>
          {item.summary}
        </p>
      ) : null}
      {item.mediaUrl ? (
        <a href={item.url} target="_blank" rel="noopener noreferrer" title={labels.viewOriginal} className="mt-3 block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.mediaUrl} alt="" loading="lazy" className="w-full rounded-xl object-cover" />
        </a>
      ) : null}
      <div className="mt-3 flex min-w-0 items-center gap-2 text-xs text-slate-400">
        {item.accountHandle ? (
          <span className="min-w-0 truncate">{item.accountHandle}</span>
        ) : null}
        <Link
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto shrink-0 font-medium text-violet-300 hover:text-violet-200"
        >
          {labels.viewOriginal}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
        </Link>
      </div>
    </article>
  );
}
