/**
 * 动态卡片（全站流与分品牌流共用；用户 12:42 动态页截图的卡片结构：
 * 标题 + 摘要 + 可选配图 + 底部（渠道徽章 + 账号名 + 相对时间）。
 * 标题链原文（新标签页打开，不走 Affiliate、不标 sponsored，动态不是广告）。
 * 只用紫色 token / 站内 .card，不写死色值。
 */
import Link from "next/link";
import type { UpdateItem } from "@/lib/evaluation-updates";
import { channelLabel, formatUpdateTime, type UpdatesLabels } from "./updates-labels";

const channelBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300";
const hotBadgeClass =
  "inline-flex shrink-0 items-center rounded-full bg-violet-500/90 px-2 py-0.5 text-[11px] font-semibold text-white";
const pinnedBadgeClass =
  "inline-flex shrink-0 items-center rounded-full border border-violet-400/40 px-2 py-0.5 text-[11px] font-medium text-violet-300";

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
  return (
    <article className="card min-w-0 p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {brandName ? (
          <span className="min-w-0 truncate text-sm font-semibold text-slate-100">{brandName}</span>
        ) : null}
        <span className={channelBadgeClass}>{channelLabel(item.channel, labels)}</span>
        {item.kind === "hot" ? <span className={hotBadgeClass}>{labels.hot}</span> : null}
        {item.isPinned ? <span className={pinnedBadgeClass}>{labels.pinned}</span> : null}
        <span className="ml-auto shrink-0 text-xs text-slate-400">
          {formatUpdateTime(item.publishedAt, locale, labels)}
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
          {labels.viewOriginal} ↗
        </Link>
      </div>
    </article>
  );
}
