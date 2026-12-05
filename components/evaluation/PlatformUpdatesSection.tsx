/**
 * 平台详情页“平台动向”区块（Lane A 静态版；设计文档 §4.1–§4.2、§4.6）。
 * 位置：评测文章区之后、合规区之前，替换原“平台事实”区块（D1）。
 * 桌面 lg 及以上两列并排；手机 <lg 上下标签页（重大事件 / 最新动向，
 * 默认显示有内容的那一列，都有内容默认左列；只一列有内容不渲染 Tabs）。
 * 空态：两列都空整块隐藏（不渲染 section、不留标题占位）；单列有内容时
 * 单列全宽。评测品牌无动态时右列仍渲染、由 PlatformUpdatesLive 显空态
 * （shouldShowUpdatesColumn），标签切换与 SSE/轮询逻辑不动、只加呈现。
 * 首屏两列各 5 条由 Server Component 直出。
 *
 * 右列静态部分未直接复用 BrandUpdatesFeed（其自带 <section mt-10> 与
 * brandTitle 标题会与本区块的列标题重复），改为与其同结构的内联渲染
 * （UpdateCard + 同款“查看全部”按钮）；卡片样式与 UpdateCard 一致。
 *
 * Lane C 已接入：右列外层包了一层 PlatformUpdatesLive（SSE / 轮询 /
 * “刚刚”徽章 / 右上角实时状态 / 底部“更新于”，见该组件）；左列
 * “查看更多”调 GET /api/platform-events?brand=…&cursor=…（§4.6，
 * 该接口由 Lane B 建；接口未就绪前按钮按约定写好调用逻辑，失败时仅
 * 显示加载失败、不清空已有内容——待联调）。
 */
"use client";

import { useState } from "react";
import type { MajorEventItem } from "@/lib/platform-events";
import type { UpdateItem } from "@/lib/evaluation-updates";
import MajorEventCard from "./MajorEventCard";
import PlatformUpdatesLive from "./PlatformUpdatesLive";
import type { UpdatesLabels } from "./updates-labels";
import { majorEventTypeLabel, type PlatformUpdatesLabels } from "./platform-updates-labels";

/** 左列首屏条数（与 BrandUpdatesFeed 的 BRAND_FEED_LIMIT = 5 一致）。 */
export const MAJOR_FEED_LIMIT = 5;

/**
 * 右列是否渲染（纯函数，供测试；只呈现，不改行为）：
 * 有动态即渲染；无动态时评测品牌（updatesViewAllHref 非空）也渲染，
 * 右列由 PlatformUpdatesLive 显空态；非评测品牌无右列。
 */
export function shouldShowUpdatesColumn(hasUpdates: boolean, viewAllHref: string | null): boolean {
  return hasUpdates || viewAllHref !== null;
}

type MobileTab = "major" | "updates";

export default function PlatformUpdatesSection({
  brand,
  locale,
  labels,
  updatesLabels,
  majorEvents,
  majorNextCursor,
  updates,
  updatesViewAllHref,
}: {
  brand: string;
  locale: string;
  /** updates.* 词典（相对时间 + 查看原文），与 UpdateCard 同源。 */
  labels: UpdatesLabels;
  /** platform.updates.* 词典组。 */
  updatesLabels: PlatformUpdatesLabels;
  /** 左列首屏（SSR 直出，最多 MAJOR_FEED_LIMIT 条）。 */
  majorEvents: MajorEventItem[];
  majorNextCursor: string | null;
  /** 右列首屏（SSR 直出，最多 5 条；只对 43 家六维评测品牌有数据）。 */
  updates: UpdateItem[];
  /** 右列“查看全部”跳 hub；无评测品牌时为 null。 */
  updatesViewAllHref: string | null;
}) {
  const hasMajor = majorEvents.length > 0;
  const hasUpdates = updates.length > 0;
  const showUpdatesColumn = shouldShowUpdatesColumn(hasUpdates, updatesViewAllHref);
  const [activeTab, setActiveTab] = useState<MobileTab>(hasMajor ? "major" : "updates");
  const [majorItems, setMajorItems] = useState<MajorEventItem[]>(majorEvents);
  const [majorCursor, setMajorCursor] = useState<string | null>(majorNextCursor);
  const [majorLoading, setMajorLoading] = useState(false);
  const [majorLoadError, setMajorLoadError] = useState(false);

  // 两列都空 → 整块隐藏（不渲染 section、不留标题占位）。
  if (!hasMajor && !hasUpdates) return null;
  const bothColumns = hasMajor && showUpdatesColumn;

  const loadMoreMajor = async () => {
    if (majorLoading || !majorCursor) return;
    setMajorLoading(true);
    setMajorLoadError(false);
    try {
      // 约定接口（Lane B 建）：GET /api/platform-events?brand=…&limit=5&cursor=…&locale=…
      // → { ok:true, data:{ items: MajorEventItem[], nextCursor: string|null, total: null } }。
      const q = new URLSearchParams({ brand, locale, limit: String(MAJOR_FEED_LIMIT), cursor: majorCursor });
      const res = await fetch(`/api/platform-events?${q.toString()}`);
      const body = (await res.json()) as {
        ok: boolean;
        data?: { items: MajorEventItem[]; nextCursor: string | null };
      };
      if (!res.ok || !body.ok || !body.data) throw new Error("platform-events load failed");
      setMajorItems((prev) => [...prev, ...body.data!.items]);
      setMajorCursor(body.data.nextCursor);
    } catch {
      setMajorLoadError(true);
    } finally {
      setMajorLoading(false);
    }
  };

  const tabButton = (tab: MobileTab) =>
    activeTab === tab
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";

  // 单列时全宽；双列时桌面并排、手机只显示当前标签列（lg:block 恢复另一列）。
  const columnClass = (tab: MobileTab) =>
    bothColumns && activeTab !== tab ? "hidden lg:block" : "min-w-0";

  return (
    <section aria-label={updatesLabels.title} data-testid="platform-updates" className="mt-12">
      <h2 className="text-xl font-semibold text-slate-100">{updatesLabels.title}</h2>
      {bothColumns ? (
        <div className="mt-4 flex gap-2 lg:hidden" role="tablist" aria-label={updatesLabels.title}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "major"}
            className={tabButton("major")}
            onClick={() => setActiveTab("major")}
          >
            {updatesLabels.majorEvents}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "updates"}
            className={tabButton("updates")}
            onClick={() => setActiveTab("updates")}
          >
            {updatesLabels.latestUpdates}
          </button>
        </div>
      ) : null}
      <div className={`mt-4 grid grid-cols-1 gap-6 ${bothColumns ? "lg:grid-cols-2" : ""}`}>
        {hasMajor ? (
          <div data-testid="platform-updates-major" className={columnClass("major")}>
            <h3 className="text-lg font-semibold text-slate-100">{updatesLabels.majorEvents}</h3>
            <div className="mt-4 flex flex-col gap-4">
              {majorItems.map((item) => (
                <MajorEventCard
                  key={item.id}
                  item={item}
                  locale={locale}
                  labels={labels}
                  eventTypeLabel={majorEventTypeLabel(item.eventType, updatesLabels)}
                  compact
                />
              ))}
            </div>
            {majorCursor ? (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled={majorLoading}
                  onClick={loadMoreMajor}
                  className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-200 hover:border-white/30 disabled:opacity-50"
                >
                  {majorLoading ? labels.loadMore : updatesLabels.viewMore}
                </button>
              </div>
            ) : null}
            {majorLoadError ? (
              <p className="mt-3 text-center text-xs text-slate-400">{labels.loadError}</p>
            ) : null}
          </div>
        ) : null}
        {showUpdatesColumn ? (
          // Lane C：右列外层包一层 <PlatformUpdatesLive>（SSE / 轮询 /
          // “刚刚”徽章 / 右上角实时状态 / 底部“更新于”）；标题、列表、
          // “查看全部”均由它渲染，与静态版同结构（UpdateCard + 同款按钮，
          // 不复用 BrandUpdatesFeed，见文件头注释）。
          // 无动态的评测品牌也进此分支，空态由 PlatformUpdatesLive 内渲染。
          <div data-testid="platform-updates-right" className={columnClass("updates")}>
            <PlatformUpdatesLive
              brand={brand}
              locale={locale}
              labels={labels}
              updatesLabels={updatesLabels}
              initialItems={updates}
              viewAllHref={updatesViewAllHref}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
