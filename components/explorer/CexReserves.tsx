"use client";

/**
 * 交易所储备三线动态攀升折线（2026-12-03，替换旧持仓表格）。
 *
 * 设计（用户置顶标准：Bloomberg 级终端，克制、精致、高级）：
 * 深黑曜石面板 + 流光折线 + 双环呼吸节点；方向从左到右、从低到高攀升；
 * 物理感顺滑动效（easeOutCubic 650ms，不弹跳）；微光克制（单颗彗星 +
 * 弱呼吸环）；装饰宁少而精。
 *
 * 三线（每线独立归一化 y，x 顺序 = 主维度升序）：
 * - 总储备（青蓝→琥珀金）：全网公开链上总储备资产；
 * - 24H 净流入（翠绿）：负值净流出标红在左侧低位；
 * - 30D 净流入（紫罗兰→品红）：无数据时该线待接通，不编数。
 * 切换主线时全部节点按新维度低→高平滑滑行重排（rAF 插值，线与节点
 * 同步形变）；主线高亮 + 能量流光彗星沿线奔涌，其余两条半透明陪衬；
 * 每条线可单独显隐（主线恒显）。底部独立区块列未公开 PoR 的交易所，
 * 不参与排名。H5 横向顺滑滚动（最小画布 720px），节点与胶囊不重叠。
 *
 * 只接真实数据：数值字段为 null 时该节点不渲染，绝不显示 $0；
 * 真实零值（0）正常渲染。30D 未采集到时整线待接通（空态标注）。
 * prefers-reduced-motion 时无彗星、无呼吸、无滑行（直接终态）。
 * 数据由挂载页（Server Component）从 D1 最新快照传入
 *（lib/cex-reserves.ts getLatestCexReserves）；本组件不取数、不 fetch。
 * 文案全部走 labels prop（挂载页从词典取，缺 key 时英文默认值兜底）；
 * 组件内无硬编码用户文案。
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { CexReserveRow } from "@/lib/cex-reserves";

export type CexChartDimension = "reserves" | "inflow24h" | "inflow30d";

export interface CexChartPoint {
  slug: string;
  name: string;
  sourceUrl: string | null;
  porUrl: string | null;
  reserves: number | null;
  inflow24h: number | null;
  inflow30d: number | null;
}

export interface CexReservesLabels {
  /** 看板标题，如 "CEX Exchange Reserves & Net Flow"。 */
  title: string;
  /** 总储备线名，如 "Total reserves"。 */
  lineReserves: string;
  /** 24H 净流入线名，如 "24H net inflow"。 */
  line24h: string;
  /** 30D 净流入线名，如 "30D net inflow"。 */
  line30d: string;
  /** 显示该线，如 "Show"。 */
  showLine: string;
  /** 隐藏该线，如 "Hide"。 */
  hideLine: string;
  /** 未公开 PoR 区块标题，如 "No public proof of reserves"。 */
  noPorTitle: string;
  /** 未公开 PoR 说明，如 "These exchanges do not publish wallet addresses…"。 */
  noPorNote: string;
  /** 30D 待接通提示，如 "30D net inflow pending first collection"。 */
  pending30d: string;
  /** 归一化口径说明，如 "Each line is scaled independently, lowest to highest"。 */
  scaleNote: string;
  /** 更新于，含 {date} 占位，如 "Updated {date} (UTC)"。 */
  updatedAt: string;
  /** 无数据，如 "Not available"。 */
  noData: string;
  /** 暂无公开链上储备数据，如 "No public on-chain reserve data"。 */
  noReserves: string;
  /** 口径说明（已披露钱包资产下限、不含负债、净流入为推导值）。 */
  methodology: string;
  /** 来源，如 "Source"。 */
  source: string;
  /** 储备证明，如 "Proof of reserves"。 */
  proofOfReserves: string;
}

export interface CexReservesProps {
  /** DefiLlama 数据点本身的 UTC 日期（YYYY-MM-DD），不是抓取时间。 */
  snapshotDate: string | null;
  rows: CexReserveRow[];
  labels: CexReservesLabels;
}

/** 画布几何（viewBox 单位；H5 容器最小宽 720px 横向滚动）。 */
const VIEW_W = 960;
const VIEW_H = 360;
const PLOT_TOP = 58;
const PLOT_BOTTOM = 324;
const SLOT_L = 64;
const SLOT_R = VIEW_W - 64;
const CHIP_W = 88;
const CHIP_H = 22;

const DIM_ORDER: CexChartDimension[] = ["reserves", "inflow24h", "inflow30d"];

const DIM_META: Record<
  CexChartDimension,
  { gradientId: string; from: string; to: string; node: string; chip: string }
> = {
  reserves: { gradientId: "cex-grad-reserves", from: "#22d3ee", to: "#e8a91c", node: "#e8a91c", chip: "#fcd34d" },
  inflow24h: { gradientId: "cex-grad-24h", from: "#34d399", to: "#10b981", node: "#34d399", chip: "#6ee7b7" },
  inflow30d: { gradientId: "cex-grad-30d", from: "#8b5cf6", to: "#d946ef", node: "#c084fc", chip: "#d8b4fe" },
};

const NEGATIVE = "#fb7185";

function formatCompactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatSignedCompactUsd(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatCompactUsd(value)}`;
}

/** 按维度格式化节点值：总储备为绝对值（无符号），净流入为带符号流量。 */
function formatDimValue(value: number, dim: CexChartDimension): string {
  return dim === "reserves" ? formatCompactUsd(value) : formatSignedCompactUsd(value);
}

export function valueOf(point: CexChartPoint, dim: CexChartDimension): number | null {
  return dim === "reserves" ? point.reserves : dim === "inflow24h" ? point.inflow24h : point.inflow30d;
}

/** 有真实储备数的行 → 图表点；无覆盖行不在此列（进底部未公开 PoR 条）。 */
export function chartPoints(rows: CexReserveRow[]): CexChartPoint[] {
  return rows
    .filter((r) => r.status === "ok")
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      sourceUrl: r.sourceUrl,
      porUrl: r.porUrl,
      reserves: r.totalAssetsUsd,
      inflow24h: r.netInflow24hUsd,
      inflow30d: r.netInflow30dUsd,
    }));
}

/** 无公开 PoR 的行 → 底部独立区块（不参与排名）。 */
export function unavailablePoints(rows: CexReserveRow[]): CexChartPoint[] {
  return rows
    .filter((r) => r.status !== "ok")
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      sourceUrl: r.sourceUrl,
      porUrl: r.porUrl,
      reserves: r.totalAssetsUsd,
      inflow24h: r.netInflow24hUsd,
      inflow30d: r.netInflow30dUsd,
    }));
}

/**
 * 按维度升序排列（低→高）；该维度无值的点排在最左（不参与该线，但仍
 * 显示在其他线上，不从图中消失）。
 */
export function rankPoints(points: CexChartPoint[], dim: CexChartDimension): CexChartPoint[] {
  return [...points].sort((a, b) => {
    const av = valueOf(a, dim);
    const bv = valueOf(b, dim);
    if (av === null && bv === null) return 0;
    if (av === null) return -1;
    if (bv === null) return 1;
    return av - bv;
  });
}

/** 归一化到 0..1（最小→0，最大→1；全相等→0.5；空→[]）。 */
export function normalizeValues(values: number[]): number[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 0.5);
  return values.map((v) => (v - min) / (max - min));
}

/** Catmull-Rom 转三次贝塞尔：顺滑流线（无弹跳）。单点只给 M。 */
export function buildSmoothPath(xs: number[], ys: number[]): string {
  if (xs.length === 0 || ys.length === 0) return "";
  if (xs.length === 1) return `M ${round(xs[0])} ${round(ys[0])}`;
  let d = `M ${round(xs[0])} ${round(ys[0])}`;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i - 1] ?? xs[i];
    const y0 = ys[i - 1] ?? ys[i];
    const x1 = xs[i];
    const y1 = ys[i];
    const x2 = xs[i + 1];
    const y2 = ys[i + 1];
    const x3 = xs[i + 2] ?? x2;
    const y3 = ys[i + 2] ?? y2;
    const c1x = x1 + (x2 - x0) / 6;
    const c1y = y1 + (y2 - y0) / 6;
    const c2x = x2 - (x3 - x1) / 6;
    const c2y = y2 - (y3 - y1) / 6;
    d += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(x2)} ${round(y2)}`;
  }
  return d;
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

export interface ChartNodePos {
  x: number;
  y: number;
  value: number;
}

export interface ChartLayout {
  /** slug 从左到右（主维度升序）。 */
  order: string[];
  nodes: Record<string, Partial<Record<CexChartDimension, ChartNodePos>>>;
  /** 每线一段或多段路径（无值处断开，不断线编数）。 */
  paths: Record<CexChartDimension, string[]>;
}

/**
 * 由主维度算出整图布局：x 槽位按主维度升序均分；每条线各自归一化 y
 *（只取该线有值的点）；无值点在该线断开。
 */
export function computeLayout(points: CexChartPoint[], main: CexChartDimension): ChartLayout {
  const ordered = rankPoints(points, main);
  const n = ordered.length;
  const slotX = (i: number): number => (n <= 1 ? VIEW_W / 2 : SLOT_L + (i * (SLOT_R - SLOT_L)) / (n - 1));
  const normByDim = new Map<CexChartDimension, Map<string, number>>();
  for (const dim of DIM_ORDER) {
    const withValue = ordered.filter((p) => valueOf(p, dim) !== null);
    const norms = normalizeValues(withValue.map((p) => valueOf(p, dim) as number));
    const m = new Map<string, number>();
    withValue.forEach((p, j) => m.set(p.slug, norms[j]));
    normByDim.set(dim, m);
  }
  const nodes: ChartLayout["nodes"] = {};
  ordered.forEach((p, i) => {
    const x = slotX(i);
    const per: Partial<Record<CexChartDimension, ChartNodePos>> = {};
    for (const dim of DIM_ORDER) {
      const v = valueOf(p, dim);
      const norm = normByDim.get(dim)?.get(p.slug);
      if (v !== null && norm !== undefined) {
        per[dim] = { x, y: PLOT_BOTTOM - norm * (PLOT_BOTTOM - PLOT_TOP), value: v };
      }
    }
    nodes[p.slug] = per;
  });
  const paths: Record<CexChartDimension, string[]> = { reserves: [], inflow24h: [], inflow30d: [] };
  for (const dim of DIM_ORDER) {
    let run: ChartNodePos[] = [];
    const flush = () => {
      if (run.length > 0) {
        paths[dim].push(buildSmoothPath(run.map((q) => q.x), run.map((q) => q.y)));
        run = [];
      }
    };
    for (const p of ordered) {
      const node = nodes[p.slug]?.[dim];
      if (node) run.push(node);
      else flush();
    }
    flush();
  }
  return { order: ordered.map((p) => p.slug), nodes, paths };
}

/** 两布局之间逐坐标插值（路径按插值后坐标重建）。 */
export function lerpLayout(a: ChartLayout, b: ChartLayout, t: number): ChartLayout {
  const nodes: ChartLayout["nodes"] = {};
  const slugs = new Set([...Object.keys(a.nodes), ...Object.keys(b.nodes)]);
  for (const slug of slugs) {
    const per: Partial<Record<CexChartDimension, ChartNodePos>> = {};
    for (const dim of DIM_ORDER) {
      const na = a.nodes[slug]?.[dim];
      const nb = b.nodes[slug]?.[dim];
      if (na && nb) {
        per[dim] = { x: na.x + (nb.x - na.x) * t, y: na.y + (nb.y - na.y) * t, value: nb.value };
      } else if (nb) {
        per[dim] = { ...nb };
      } else if (na) {
        per[dim] = { ...na };
      }
    }
    nodes[slug] = per;
  }
  const paths: Record<CexChartDimension, string[]> = { reserves: [], inflow24h: [], inflow30d: [] };
  for (const dim of DIM_ORDER) {
    let run: ChartNodePos[] = [];
    const flush = () => {
      if (run.length > 0) {
        paths[dim].push(buildSmoothPath(run.map((q) => q.x), run.map((q) => q.y)));
        run = [];
      }
    };
    for (const slug of b.order) {
      const node = nodes[slug]?.[dim];
      if (node) run.push(node);
      else flush();
    }
    flush();
  }
  return { order: b.order, nodes, paths };
}

/** 目标布局变化时 650ms easeOutCubic 插值滑行；减动效时直接终态。 */
function useAnimatedLayout(target: ChartLayout, enabled: boolean): { layout: ChartLayout; animating: boolean } {
  const [layout, setLayout] = useState(target);
  const [animating, setAnimating] = useState(false);
  const currentRef = useRef(target);
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      currentRef.current = target;
      // 状态同步放进 rAF 回调：effect 体内不得直接 setState（react-hooks/set-state-in-effect）。
      const id = requestAnimationFrame(() => {
        setLayout(target);
        setAnimating(false);
      });
      return () => cancelAnimationFrame(id);
    }
    const from = currentRef.current;
    if (from === target) {
      const id = requestAnimationFrame(() => setAnimating(false));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    const DURATION = 650;
    let started = false;
    const tick = (now: number) => {
      if (!started) {
        started = true;
        setAnimating(true);
      }
      const p = Math.min(1, (now - start) / DURATION);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = lerpLayout(from, target, eased);
      currentRef.current = next;
      setLayout(next);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setAnimating(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, enabled]);
  return { layout, animating };
}

function sumDim(points: CexChartPoint[], dim: CexChartDimension): number | null {
  let sum = 0;
  let seen = false;
  for (const p of points) {
    const v = valueOf(p, dim);
    if (v !== null) {
      sum += v;
      seen = true;
    }
  }
  return seen ? sum : null;
}

export function CexReserves({ snapshotDate, rows, labels }: CexReservesProps) {
  const points = useMemo(() => chartPoints(rows), [rows]);
  const unavailable = useMemo(() => unavailablePoints(rows), [rows]);
  const [main, setMain] = useState<CexChartDimension>("reserves");
  const [visible, setVisible] = useState<Record<CexChartDimension, boolean>>({
    reserves: true,
    inflow24h: true,
    inflow30d: true,
  });
  // 减动效偏好走 useSyncExternalStore：SSR 安全，effect 体内不再直接 setState。
  const reducedMotion = useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );

  const has30d = points.some((p) => p.inflow30d !== null);
  const effectiveMain: CexChartDimension = main === "inflow30d" && !has30d ? "reserves" : main;
  const targetLayout = useMemo(() => computeLayout(points, effectiveMain), [points, effectiveMain]);
  const { layout, animating } = useAnimatedLayout(targetLayout, !reducedMotion);

  const updatedAt = snapshotDate ? labels.updatedAt.replace("{date}", snapshotDate) : labels.noData;
  const totalReserves = sumDim(points, "reserves");
  const flow24h = sumDim(points, "inflow24h");
  const flow30d = sumDim(points, "inflow30d");
  const dimLabel: Record<CexChartDimension, string> = {
    reserves: labels.lineReserves,
    inflow24h: labels.line24h,
    inflow30d: labels.line30d,
  };

  if (rows.length === 0) return null;

  const topSlug = layout.order[layout.order.length - 1];
  const topPoint = points.find((p) => p.slug === topSlug);
  const topValue = topPoint ? valueOf(topPoint, effectiveMain) : null;
  const chartAriaLabel =
    topPoint && topValue !== null
      ? `${labels.title}: ${topPoint.name} ${formatCompactUsd(topValue)}`
      : labels.title;

  const mainPath = layout.paths[effectiveMain][0] ?? "";
  const lastMainNode = [...layout.order]
    .reverse()
    .map((slug) => layout.nodes[slug]?.[effectiveMain])
    .find((n): n is ChartNodePos => n !== undefined);

  return (
    <section aria-label={labels.title} className="min-w-0">
      <div className="rounded-2xl border border-white/[0.06] bg-[#05060f] px-4 py-5 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-xl font-semibold text-slate-100">
              <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#d4a017]" />
              {labels.title}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{updatedAt}</p>
          </div>
          {points.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {totalReserves !== null && (
                <div>
                  <dt className="text-slate-400">{labels.lineReserves}</dt>
                  <dd className="font-semibold text-slate-100">{formatCompactUsd(totalReserves)}</dd>
                </div>
              )}
              {flow24h !== null && (
                <div>
                  <dt className="text-slate-400">{labels.line24h}</dt>
                  <dd className={`font-semibold ${flow24h < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                    {formatSignedCompactUsd(flow24h)}
                  </dd>
                </div>
              )}
              {flow30d !== null && (
                <div>
                  <dt className="text-slate-400">{labels.line30d}</dt>
                  <dd className={`font-semibold ${flow30d < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                    {formatSignedCompactUsd(flow30d)}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>

        {points.length > 0 && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={labels.title}>
              {DIM_ORDER.map((dim) => {
                const meta = DIM_META[dim];
                const disabled = dim === "inflow30d" && !has30d;
                const isMain = effectiveMain === dim;
                return (
                  <span
                    key={dim}
                    className="inline-flex items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.03]"
                  >
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={isMain}
                      onClick={() => setMain(dim)}
                      className={`inline-flex min-h-9 items-center gap-2 px-3 py-1.5 text-sm font-medium transition-colors ${
                        isMain ? "bg-white/10 text-slate-100" : "text-slate-400 hover:text-slate-200"
                      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ background: meta.node }}
                      />
                      {dimLabel[dim]}
                    </button>
                    <button
                      type="button"
                      disabled={disabled || isMain}
                      aria-pressed={visible[dim]}
                      aria-label={`${dimLabel[dim]} — ${visible[dim] ? labels.hideLine : labels.showLine}`}
                      onClick={() => setVisible((v) => ({ ...v, [dim]: !v[dim] }))}
                      className={`inline-flex min-h-9 items-center border-l border-white/10 px-2.5 py-1.5 transition-colors ${
                        disabled || isMain
                          ? "cursor-not-allowed text-slate-600"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {visible[dim] ? (
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="2.6" />
                        </svg>
                      ) : (
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path d="M2 12s3.5-6.5 10-6.5c2.4 0 4.4.9 6 2.1M22 12s-3.5 6.5-10 6.5c-2.4 0-4.4-.9-6-2.1M4 4l16 16" />
                        </svg>
                      )}
                    </button>
                  </span>
                );
              })}
            </div>
            {!has30d && <p className="mt-2 text-sm text-slate-400">{labels.pending30d}</p>}

            <div className="mt-2 min-w-0 overflow-x-auto">
              <div className="min-w-[720px]">
                <svg
                  viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                  className="h-auto w-full"
                  role="img"
                  aria-label={chartAriaLabel}
                  data-line-draw
                >
                  <defs>
                    {DIM_ORDER.map((dim) => {
                      const meta = DIM_META[dim];
                      return (
                        <linearGradient
                          key={meta.gradientId}
                          id={meta.gradientId}
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="0"
                        >
                          <stop offset="0%" stopColor={meta.from} />
                          <stop offset="100%" stopColor={meta.to} />
                        </linearGradient>
                      );
                    })}
                    <filter id="cex-comet-glow" x="-80%" y="-80%" width="260%" height="260%">
                      <feGaussianBlur stdDeviation="3.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {[0, 1, 2, 3, 4].map((k) => {
                    const y = PLOT_TOP + (k * (PLOT_BOTTOM - PLOT_TOP)) / 4;
                    return (
                      <line
                        key={k}
                        x1={SLOT_L - 24}
                        y1={y}
                        x2={SLOT_R + 24}
                        y2={y}
                        stroke="#ffffff"
                        strokeOpacity={k === 4 ? 0.1 : 0.05}
                        strokeDasharray="3 4"
                      />
                    );
                  })}

                  {DIM_ORDER.map((dim, di) => {
                    const meta = DIM_META[dim];
                    const isMain = dim === effectiveMain;
                    return (
                      <g
                        key={dim}
                        style={{
                          opacity: visible[dim] ? (isMain ? 1 : 0.45) : 0,
                          transition: "opacity 300ms ease",
                          pointerEvents: visible[dim] ? "auto" : "none",
                        }}
                      >
                        {layout.paths[dim].map((d, i) => (
                          <path
                            key={i}
                            d={d}
                            fill="none"
                            stroke={`url(#${meta.gradientId})`}
                            strokeWidth={isMain ? 2.5 : 1.75}
                            strokeLinecap="round"
                            pathLength="1"
                            className="line-draw"
                            style={{ "--line-delay": `${di * 150}ms` } as CSSProperties}
                          />
                        ))}
                        {isMain && mainPath !== "" && !animating && !reducedMotion && (
                          <circle r={3.5} fill="#ffffff" filter="url(#cex-comet-glow)">
                            <animateMotion dur="9s" repeatCount="indefinite" path={mainPath} />
                          </circle>
                        )}
                        {isMain && reducedMotion && lastMainNode && (
                          <circle r={3.5} fill="#ffffff" cx={lastMainNode.x} cy={lastMainNode.y} />
                        )}
                        {layout.order.map((slug, i) => {
                          const node = layout.nodes[slug]?.[dim];
                          if (!node) return null;
                          const point = points.find((p) => p.slug === slug);
                          if (!point) return null;
                          const negative = node.value < 0;
                          const ring = negative ? NEGATIVE : meta.node;
                          return (
                            <g key={slug} transform={`translate(${round(node.x)} ${round(node.y)})`}>
                              <title>{`${point.name} — ${dimLabel[dim]} ${formatDimValue(node.value, dim)}`}</title>
                              <circle r={11} fill="none" stroke={ring} strokeWidth={1} opacity={isMain ? 0.55 : 0.3}>
                                {isMain && !reducedMotion && (
                                  <>
                                    <animate
                                      attributeName="r"
                                      values="11;17;11"
                                      dur="3s"
                                      begin={`${i * 0.45}s`}
                                      repeatCount="indefinite"
                                    />
                                    <animate
                                      attributeName="opacity"
                                      values="0.55;0;0.55"
                                      dur="3s"
                                      begin={`${i * 0.45}s`}
                                      repeatCount="indefinite"
                                    />
                                  </>
                                )}
                              </circle>
                              <circle r={6.5} fill="#0b0f1e" stroke={ring} strokeWidth={1.5} />
                              <circle r={3} fill={negative ? NEGATIVE : "#ffffff"} />
                            </g>
                          );
                        })}
                        {isMain &&
                          layout.order.map((slug, i) => {
                            const node = layout.nodes[slug]?.[dim];
                            if (!node) return null;
                            const negative = node.value < 0;
                            const tier = i % 2;
                            const chipY = Math.max(16, node.y - 36 - tier * 26);
                            return (
                              <g key={slug} transform={`translate(${round(node.x)} ${round(chipY)})`}>
                                <rect
                                  x={-CHIP_W / 2}
                                  y={-CHIP_H / 2}
                                  width={CHIP_W}
                                  height={CHIP_H}
                                  rx={CHIP_H / 2}
                                  fill="#0b0f1e"
                                  stroke={negative ? NEGATIVE : meta.node}
                                  strokeOpacity={0.4}
                                />
                                <text
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                  fontSize={11}
                                  fontWeight={600}
                                  fill={negative ? NEGATIVE : meta.chip}
                                >
                                  {formatDimValue(node.value, dim)}
                                </text>
                              </g>
                            );
                          })}
                      </g>
                    );
                  })}

                  {layout.order.map((slug) => {
                    const node = layout.nodes[slug]?.[effectiveMain];
                    if (!node) return null;
                    const point = points.find((p) => p.slug === slug);
                    if (!point) return null;
                    // x 轴名链到该所 DefiLlama 页（逐所来源不断链）。
                    return (
                      <g key={slug} transform={`translate(${round(node.x)} ${VIEW_H - 12})`}>
                        {point.sourceUrl !== null ? (
                          <a href={point.sourceUrl} target="_blank" rel="noopener noreferrer">
                            <text textAnchor="middle" fontSize={12} fill="#94a3b8">
                              {point.name}
                            </text>
                          </a>
                        ) : (
                          <text textAnchor="middle" fontSize={12} fill="#94a3b8">
                            {point.name}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-500">{labels.scaleNote}</p>
            {points.some((p) => p.porUrl !== null) && (
              <p className="mt-3 text-xs text-slate-500">
                {labels.proofOfReserves}:{" "}
                {points
                  .filter((p) => p.porUrl !== null)
                  .map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 && " · "}
                      <a
                        href={p.porUrl as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-300 hover:underline"
                      >
                        {p.name}
                      </a>
                    </span>
                  ))}
              </p>
            )}
          </>
        )}

        {points.length === 0 && <p className="mt-4 text-base text-slate-400">{labels.noReserves}</p>}

        {unavailable.length > 0 && (
          <div className="mt-6 border-t border-white/5 pt-4">
            <h3 className="text-sm font-semibold text-slate-300">{labels.noPorTitle}</h3>
            <p className="mt-1 text-sm text-slate-400">{labels.noPorNote}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {unavailable.map((p) => (
                <li
                  key={p.slug}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.02] px-3 py-1.5 text-sm text-slate-300"
                >
                  <span>{p.name}</span>
                  {p.porUrl !== null && (
                    <a
                      href={p.porUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-300 hover:underline"
                    >
                      {labels.proofOfReserves}
                    </a>
                  )}
                  {p.sourceUrl !== null && (
                    <a
                      href={p.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-300 hover:underline"
                    >
                      DefiLlama
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-4 max-w-4xl text-xs leading-relaxed text-slate-400">{labels.methodology}</p>
        <p className="mt-2 text-xs text-slate-500">
          {labels.source}:{" "}
          <a
            href="https://defillama.com/cex"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-300 hover:underline"
          >
            DefiLlama
          </a>
        </p>
      </div>
    </section>
  );
}
