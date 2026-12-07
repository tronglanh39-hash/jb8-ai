"use client";

/**
 * 重大事件卡片（平台详情页“平台动向”左列）。
 * 直接抄 components/evaluation/UpdateCard.tsx 的结构与 .card 样式，
 * 只换徽章与字段映射，不重写样式。
 * 标题链来源链接（新标签页打开，不走 Affiliate、不标 sponsored，
 * 动态不是广告，与 UpdateCard 同规则）。
 * 事件类型徽章只用站内紫色 token / .card 体系：安全事件红色、监管橙色、
 * 其余紫色系；不写死品牌色。
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { MajorEventItem } from "@/lib/platform-events";
import { formatUpdateTime, type UpdatesLabels } from "./updates-labels";

const typeBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300";
const securityBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-red-400/40 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-300";
const regulatoryBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-orange-400/40 bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-300";
const pinnedBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 px-2 py-0.5 text-[11px] font-medium text-violet-300";

/** 事件类型徽章样式：安全事件红、监管橙、其余紫。 */
export function eventTypeBadgeClass(eventType: string): string {
  if (eventType === "security_incident") return securityBadgeClass;
  if (eventType === "regulatory") return regulatoryBadgeClass;
  return typeBadgeClass;
}

export default function MajorEventCard({
  item,
  locale,
  labels,
  eventTypeLabel,
  compact = false,
}: {
  item: MajorEventItem;
  locale: string;
  /** 复用 updates.* 词典（相对时间 + 查看原文），与 UpdateCard 同源。 */
  labels: UpdatesLabels;
  /** 事件类型展示名（调用方按 platform.updates.eventType.<type> 取词，缺 key 英文兜底）。 */
  eventTypeLabel: string;
  compact?: boolean;
}) {
  // 水合门控（React 418 follow-up，2026-12-05）：相对时间文案渲染期
  // 默认 nowMs = Date.now()，服务端渲染时刻与客户端水合时刻相差数百
  // 毫秒至数秒，恰跨 60 秒 / 60 分钟 / 24 小时 / 7 天阈值时两端文案
  // 不同。mounted 前不渲染相对时间（两端同为空），rAF 后再渲染
  // （418 lane 同款模式）。
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <article className="card min-w-0 p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className={eventTypeBadgeClass(item.eventType)}>{eventTypeLabel}</span>
        {item.isPinned ? <span className={pinnedBadgeClass}>{labels.pinned}</span> : null}
        <span className="ml-auto shrink-0 text-xs text-slate-400">
          {mounted ? formatUpdateTime(item.publishedAt, locale, labels) : ""}
        </span>
      </div>
      <h3 className={`mt-2 min-w-0 font-semibold text-slate-100 ${compact ? "line-clamp-2 text-base" : "line-clamp-2 text-lg"}`}>
        <a
          href={item.sourceUrl}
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
      <div className="mt-3 flex min-w-0 items-center gap-2 text-xs text-slate-400">
        {item.sourceName ? (
          <span className="min-w-0 truncate">{item.sourceName}</span>
        ) : null}
        <Link
          href={item.sourceUrl}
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
