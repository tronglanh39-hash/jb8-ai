/**
 * 六维历史评分记录文案（服务端页组装后传入组件；客户端组件不直接读字典）。
 * pick 由调用页传入（t(dict, path, fallback)）；缺 key 时英文兜底。
 * 快照说明（note）与数据来源（dataSource）是历史数据本身，按原样展示，
 * 不走词典（与逐项解析的证据句同口径）。
 */
import { DIM_DICT_KEYS, DIM_EN_NAMES } from "./labels";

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
  /** 维度名本地化映射：维度 key → 词典译名（复用 evaluation.dim*，与 EvaluationArticle 同口径）。 */
  dimNames: Record<string, string>;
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
    dimNames: Object.fromEntries(
      Object.entries(DIM_DICT_KEYS).map(([dimKey, dictKey]) => [
        dimKey,
        pick(`evaluation.${dictKey}`, DIM_EN_NAMES[dimKey] ?? dimKey),
      ]),
    ),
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

/**
 * 历史数据来源按语言取：有该语种译文（dataSourceI18n）即用，缺译文回退
 * dataSource 原文。dataSourceI18n 是数据本身的按语言译文（与
 * evaluation_translations 同口径），不走 UI 词典；放此处供客户端组件用，
 * 不引 lib/evaluation-history（那会把历史数据文件打进客户端包）。
 */
export function localizedDataSource(
  brand: { dataSource: string | null; dataSourceI18n?: Record<string, string> | null },
  locale: string | null | undefined,
): string | null {
  if (locale && locale !== "zh-CN") {
    const t = brand.dataSourceI18n?.[locale];
    if (typeof t === "string" && t.trim()) return t;
  }
  return brand.dataSource;
}
