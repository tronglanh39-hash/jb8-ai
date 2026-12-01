/**
 * 全站历史评分表（hub ?tab=history 用；服务端组件，纯渲染）。
 * 快照切换走 URL（与 hub 现有 tab/模块切换同一模式；?snapshot=<id>，
 * 非法 id 回最新快照）。行按综合分降序（快照内 rank 顺序）；变化列为
 * 与上一条快照的综合分差与排名差（无上期时为 "—"）。只用紫色 token /
 * 站内样式，不写死色值。
 */
import Link from "next/link";
import { getPlatform } from "@/lib/data/platforms";
import type { HistorySnapshot, HistoryModule } from "@/lib/evaluation-history";
import type { ModuleId } from "@/lib/evaluation";
import EvaluationBadge from "./EvaluationBadge";
import { formatDelta, formatRankDelta, type HistoryLabels } from "./history-labels";

export interface HistoryTableRow {
  slug: string;
  name: string;
  composite: number;
  grade: string;
  rank: number | null;
  deltaComposite: number | null;
  deltaRank: number | null;
}

export default function HistoryTable({
  snapshot,
  snapshots,
  module,
  moduleName,
  rows,
  labels,
  locale,
  basePath,
  badgeLabel,
}: {
  snapshot: HistorySnapshot;
  snapshots: HistorySnapshot[];
  module: ModuleId;
  moduleName: string;
  rows: HistoryTableRow[];
  labels: HistoryLabels;
  locale: string;
  /** hub 评测页基础路径，如 `/${locale}/evaluation`。 */
  basePath: string;
  /** 徽章前缀（如本地化“6D”）。 */
  badgeLabel: string;
}) {
  const href = (snapshotId: string) =>
    `${basePath}?module=${module}&tab=history&snapshot=${snapshotId}`;
  const pill = (active: boolean) =>
    active
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";
  const mod = snapshot.modules.find((m: HistoryModule) => m.module === module) ?? null;

  return (
    <div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={labels.snapshotDate}>
        {snapshots.map((s) => (
          <Link
            key={s.snapshotId}
            href={href(s.snapshotId)}
            aria-current={s.snapshotId === snapshot.snapshotId ? "true" : undefined}
            className={pill(s.snapshotId === snapshot.snapshotId)}
          >
            {s.snapshotDate}
          </Link>
        ))}
      </div>
      {snapshot.note ? (
        <p className="mt-4 text-sm leading-relaxed text-slate-300">{snapshot.note}</p>
      ) : null}
      {mod?.sourceDoc ? (
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {labels.dataSource}: {mod.sourceDoc}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="mt-8 text-sm text-slate-400">{labels.noHistory}</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-700/60 text-left text-slate-400">
                <th className="py-2 pr-3 font-medium">{labels.rank}</th>
                <th className="py-2 pr-3 font-medium">{moduleName}</th>
                <th className="py-2 pr-3 font-medium">{labels.composite}</th>
                <th className="py-2 pr-3 font-medium">{labels.grade}</th>
                <th className="py-2 font-medium">{labels.change}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.slug} className="border-b border-slate-700/40 last:border-b-0">
                  <td className="py-2.5 pr-3 text-slate-300">#{row.rank ?? "—"}</td>
                  <td className="py-2.5 pr-3">
                    {/* 站外品牌（草稿，如 BitStarz、Kings.game）无详情页，渲染纯文本不加链接，避免 404；排名不断号。 */}
                    {getPlatform(row.slug) ? (
                      <Link
                        href={`/${locale}/platform/${row.slug}`}
                        className="font-medium text-slate-100 hover:underline"
                      >
                        {row.name}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-100">{row.name}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <EvaluationBadge composite={row.composite} grade={row.grade} label={badgeLabel} />
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-slate-100">{row.grade}</td>
                  <td className="py-2.5 text-slate-300">
                    {formatDelta(row.deltaComposite)}
                    {row.deltaRank !== null ? ` · ${formatRankDelta(row.deltaRank)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
