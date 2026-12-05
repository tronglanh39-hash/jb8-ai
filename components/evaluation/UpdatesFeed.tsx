/**
 * 全站最新流（hub ?tab=updates 用；"use client"）。
 * 筛选走 URL（与 hub 现有 tab/模块切换同一模式；筛选变化时服务端重取首屏，
 * 父级以 key={filterKey} 重挂载本组件，state 不残留旧筛选的数据）。
 * “加载更多”走公开 API GET /api/evaluation/updates（游标分页 PAGE_SIZE=10，
 * nextCursor 为 null 即无更多；总数未知，不显示总数）。
 * 只用紫色 token / 站内样式，不写死色值。
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { UpdateChannel, UpdateItem, UpdateKind } from "@/lib/evaluation-updates";
import type { ModuleId } from "@/lib/evaluation";
import { UPDATE_CHANNELS } from "@/lib/evaluation-updates";
import UpdateCard from "./UpdateCard";
import { channelLabel, type UpdatesLabels } from "./updates-labels";

export interface UpdatesFilters {
  /** null = 全站（不过滤模块）；有值时按该模块过滤。 */
  module: ModuleId | null;
  brand: string | null;
  channel: UpdateChannel | null;
  kind: UpdateKind | null;
}

const PAGE_SIZE = 10;

export default function UpdatesFeed({
  initialItems,
  initialNextCursor,
  filters,
  brands,
  locale,
  labels,
  basePath,
}: {
  initialItems: UpdateItem[];
  initialNextCursor: string | null;
  filters: UpdatesFilters;
  brands: Array<{ slug: string; name: string }>;
  locale: string;
  labels: UpdatesLabels;
  /** hub 动态页基础路径，如 `/${locale}/evaluation`。 */
  basePath: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<UpdateItem[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const brandNameBySlug = new Map(brands.map((b) => [b.slug, b.name]));

  const href = (over: Partial<UpdatesFilters>): string => {
    const f = { ...filters, ...over };
    const q = new URLSearchParams({ tab: "updates" });
    if (f.module) q.set("module", f.module);
    if (f.brand) q.set("brand", f.brand);
    if (f.channel) q.set("channel", f.channel);
    if (f.kind) q.set("kind", f.kind);
    return `${basePath}?${q.toString()}`;
  };

  const pill = (active: boolean) =>
    active
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";

  const loadMore = async () => {
    if (loading || !nextCursor) return;
    setLoading(true);
    setLoadError(false);
    try {
      const q = new URLSearchParams({
        limit: String(PAGE_SIZE),
        cursor: nextCursor,
      });
      if (filters.module) q.set("module", filters.module);
      if (filters.brand) q.set("brand", filters.brand);
      if (filters.channel) q.set("channel", filters.channel);
      if (filters.kind) q.set("kind", filters.kind);
      q.set("locale", locale);
      const res = await fetch(`/api/evaluation/updates?${q.toString()}`);
      const body = (await res.json()) as {
        ok: boolean;
        data?: { items?: UpdateItem[]; nextCursor?: string | null };
      };
      if (!res.ok || !body.ok || !Array.isArray(body.data?.items)) throw new Error("load failed");
      setItems((prev) => [...prev, ...(body.data?.items ?? [])]);
      setNextCursor(body.data?.nextCursor ?? null);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-6">
      {/* 筛选：渠道 / 类型（pill 链接）+ 品牌（下拉，走 router 导航）。 */}
      <div className="flex flex-wrap items-center gap-2" aria-label={labels.filterChannel}>
        <span className="text-xs text-slate-400">{labels.filterChannel}</span>
        <Link href={href({ channel: null })} className={pill(filters.channel === null)}>
          {labels.filterAll}
        </Link>
        {UPDATE_CHANNELS.map((c) => (
          <Link key={c} href={href({ channel: c })} className={pill(filters.channel === c)}>
            {channelLabel(c, labels)}
          </Link>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={labels.filterKind}>
        <span className="text-xs text-slate-400">{labels.filterKind}</span>
        <Link href={href({ kind: null })} className={pill(filters.kind === null)}>
          {labels.filterAll}
        </Link>
        <Link href={href({ kind: "official" })} className={pill(filters.kind === "official")}>
          {labels.official}
        </Link>
        <Link href={href({ kind: "hot" })} className={pill(filters.kind === "hot")}>
          {labels.hot}
        </Link>
        <label className="ml-2 flex items-center gap-2 text-xs text-slate-400">
          {labels.filterBrand}
          <select
            value={filters.brand ?? ""}
            onChange={(e) => router.push(href({ brand: e.target.value || null }))}
            className="min-h-9 rounded-full border border-white/15 bg-transparent px-3 py-1.5 text-xs text-slate-200"
            aria-label={labels.filterBrand}
          >
            <option value="">{labels.filterAll}</option>
            {brands.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {items.length === 0 ? (
        <p className="mt-8 text-sm text-slate-400">{labels.empty}</p>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {items.map((item) => (
            <UpdateCard
              key={item.id}
              item={item}
              brandName={brandNameBySlug.get(item.platformSlug) ?? item.platformSlug}
              locale={locale}
              labels={labels}
            />
          ))}
        </div>
      )}

      {loadError ? <p className="mt-6 text-sm text-slate-400">{labels.loadError}</p> : null}
      {nextCursor ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="inline-flex min-h-10 items-center rounded-full bg-violet-500/90 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? "…" : labels.loadMore}
          </button>
        </div>
      ) : null}
    </div>
  );
}
