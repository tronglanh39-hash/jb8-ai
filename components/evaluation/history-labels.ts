/**
 * 六维历史评分记录文案（服务端页组装后传入组件；客户端组件不直接读字典）。
 * pick 由调用页传入（t(dict, path, fallback)）；缺 key 时英文兜底。
 * 快照说明（note）与数据来源（dataSource）是历史数据本身，按原样展示，
 * 不走词典（与逐项解析的证据句同口径）。
 */

export interface HistoryLabels {
  title: string;
  snapshotDate: string;
  composite: string;
  grade: string;
  rank: string;
  change: string;
  dimensions: string;
  viewDetails: string;
  onlySnapshot: string;
  dataSource: string;
  noHistory: string;
}

export function buildHistoryLabels(
  pick: (path: string, fallback: string) => string,
): HistoryLabels {
  const p = (key: string, fallback: string) => pick(`history.${key}`, fallback);
  return {
    title: p("title", "Score history"),
    snapshotDate: p("snapshotDate", "Evaluation date"),
    composite: p("composite", "Composite"),
    grade: p("grade", "Grade"),
    rank: p("rank", "Rank"),
    change: p("change", "Change"),
    dimensions: p("dimensions", "Dimension scores"),
    viewDetails: p("viewDetails", "View details"),
    onlySnapshot: p(
      "onlySnapshot",
      "Only one snapshot so far — changes will appear here after the next review",
    ),
    dataSource: p("dataSource", "Data source"),
    noHistory: p("noHistory", "No history yet"),
  };
}

/** 变化值文案：+1.2 / -0.5 / 无变化时为 "—"（符号与数字不走词典）。 */
export function formatDelta(value: number | null): string {
  if (value === null || value === undefined) return "—";
  if (value === 0) return "0";
  return value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
}

/** 排名变化文案：上升 2 位为 "↑2"，下降为 "↓1"，不变为 "—"。 */
export function formatRankDelta(value: number | null): string {
  if (value === null || value === undefined) return "—";
  if (value === 0) return "—";
  return value > 0 ? `↑${value}` : `↓${-value}`;
}
