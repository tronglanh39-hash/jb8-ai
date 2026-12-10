/**
 * 分品牌历史评分（详情页六维文章区内，作为 historyFeed prop 传入
 * EvaluationArticle；位置：最新动态之后、方法与免责之前）。
 * 服务端取数后作 prop 传入（entries 由详情页一次取好，不再二次请求）；
 * 快照切换只用本地 state，不走路由；无历史记录时不渲染（详情页在传入前
 * 已判断；此处再兜底返回 null）。只用紫色 token / 站内样式，不写死色值。
 * 变化值就地计算（综合分差、排名差、各维度分差），不引服务端数据模块，
 * 避免把历史数据文件打进客户端包。
 */
"use client";

import { useState } from "react";
import type {
  HistoryBrand,
  HistoryDimensionDef,
} from "@/lib/evaluation-history";
import EvaluationBadge from "./EvaluationBadge";
import {
  formatDelta,
  formatRankDelta,
  localizedDataSource,
  type HistoryLabels,
} from "./history-labels";

export interface BrandHistoryEntry {
  snapshotId: string;
  snapshotDate: string;
  note: string | null;
  brand: HistoryBrand;
}

export default function BrandHistoryFeed({
  entries,
  dimensions,
  labels,
  badgeLabel,
  locale,
}: {
  /** 该品牌历次快照（按 snapshotDate 升序）。 */
  entries: BrandHistoryEntry[];
  /** 维度定义（取最新快照的模块定义；旧快照缺某维度时该行不渲染）。 */
  dimensions: HistoryDimensionDef[];
  labels: HistoryLabels;
  /** 徽章前缀（如本地化“6D”）。 */
  badgeLabel: string;
  /** 当前语种：数据来源按 dataSourceI18n 取，缺译文回退中文原文。 */
  locale: string;
}) {
  const [selected, setSelected] = useState(entries.length - 1);
  if (entries.length === 0) return null;
  const current = entries[Math.min(selected, entries.length - 1)];
  const prev = selected > 0 ? entries[selected - 1] : null;
  const deltaComposite =
    prev !== null ? Number((current.brand.composite - prev.brand.composite).toFixed(1)) : null;
  const deltaRank =
    prev !== null && current.brand.rank !== null && prev.brand.rank !== null
      ? prev.brand.rank - current.brand.rank
      : null;
  const dimDelta = (key: string): number | null => {
    if (!prev) return null;
    const v = prev.brand.dims[key];
    return typeof v === "number" ? current.brand.dims[key] - v : null;
  };
  const pill = (active: boolean) =>
    active
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";

  return (
    <section aria-label={labels.title} className="mt-10">
      <h2 className="text-xl font-semibold text-slate-100">{labels.title}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={labels.snapshotDate}>
        {entries.map((e, i) => (
          <button
            key={e.snapshotId}
            type="button"
            onClick={() => setSelected(i)}
            aria-pressed={selected === i}
            className={pill(selected === i)}
          >
            {e.snapshotDate}
          </button>
        ))}
      </div>
      {entries.length === 1 ? (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">{labels.onlySnapshot}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="text-3xl font-bold text-slate-100">{current.brand.composite.toFixed(1)}</span>
        <EvaluationBadge composite={current.brand.composite} grade={current.brand.grade} label={badgeLabel} />
        <span className="text-sm text-slate-300">
          {labels.rank} #{current.brand.rank ?? "—"}
        </span>
        {prev !== null ? (
          <span className="text-sm text-slate-300">
            {/* 2026-12-10：分数变化与排名变化各有所指——总分不变时排名仍可因
                对手分数变化而升降（如 Binance 83.0 不变、排名 3→2→1）。两数
                各标标签（Change 管总分、Rank 管排名），避免读作自相矛盾。 */}
            {labels.change} {formatDelta(deltaComposite)}
            {deltaRank !== null ? ` · ${labels.rank} ${formatRankDelta(deltaRank)}` : ""}
          </span>
        ) : null}
      </div>
      <dl className="mt-4 flex flex-col gap-3">
        {dimensions.map((dim) => {
          const score = current.brand.dims[dim.key];
          if (typeof score !== "number") return null;
          const d = dimDelta(dim.key);
          return (
            <div key={dim.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <dt className="text-slate-200">
                  {labels.dimNames[dim.key] ?? dim.name}
                  <span className="ml-2 text-xs text-slate-400">
                    {labels.composite} × {dim.weight}%
                  </span>
                </dt>
                <dd className="shrink-0 font-semibold text-slate-100">
                  {score}
                  {d !== null ? (
                    <span className="ml-2 text-xs font-normal text-slate-400">({formatDelta(d)})</span>
                  ) : null}
                </dd>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-700/60">
                <div
                  className="h-full rounded-full bg-violet-500/90"
                  style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
                />
              </div>
            </div>
          );
        })}
      </dl>
      {current.brand.dataSource ? (
        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          {labels.dataSource}: {localizedDataSource(current.brand, locale)}
        </p>
      ) : null}
    </section>
  );
}
