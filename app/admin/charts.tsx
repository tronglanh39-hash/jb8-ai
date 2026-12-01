"use client";

/**
 * 后台共享图表组件（app/admin/charts.tsx）。
 * 轻量 SVG（无外部图表库），紫色主题，与 app/admin/ui.tsx 的卡片风格一致。
 * 几何计算在 lib/admin-charts.ts（纯函数、可测）；这里只做渲染。
 * 所有组件：数据全为 0/空时显示“暂无数据”，绝不编造。
 */
import { barWidths, donutSegments, funnelWidths, linePoints, niceCeil, pct } from "@/lib/admin-charts";

const GRID = "rgba(148, 163, 184, 0.14)";
const LABEL = "#a1a1aa";

export interface ChartDatum {
  label: string;
  value: number;
}

/** 折线图：多序列同图，Y 轴 0 / 中值 / 最大值三档标注。 */
export function LineChart({
  series,
  labels,
  height = 180,
}: {
  series: Array<{ label: string; values: number[]; color: string }>;
  labels: string[];
  height?: number;
}) {
  const width = 640;
  const total = series.reduce((s, x) => s + x.values.reduce((a, b) => a + b, 0), 0);
  if (series.length === 0 || total <= 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">暂无数据</p>;
  }
  const max = niceCeil(Math.max(...series.flatMap((s) => s.values), 1));
  const mid = max / 2;
  const yFor = (v: number) => 8 + (height - 28 - 8) - (v / max) * (height - 28 - 8);
  const xFor = (i: number, n: number) => 36 + (n === 1 ? (width - 44) / 2 : (i / (n - 1)) * (width - 44));
  const n = Math.max(...series.map((s) => s.values.length), 0);
  const xLabels = labels.length > 0 ? labels : Array.from({ length: n }, (_, i) => String(i + 1));
  const shown = xLabels.length <= 8 ? xLabels : [xLabels[0], xLabels[Math.floor(xLabels.length / 2)], xLabels[xLabels.length - 1]];
  const shownIdx = xLabels.length <= 8 ? xLabels.map((_, i) => i) : [0, Math.floor(xLabels.length / 2), xLabels.length - 1];
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="折线图">
        {[0, mid, max].map((v) => (
          <g key={v}>
            <line x1={36} x2={width - 8} y1={yFor(v)} y2={yFor(v)} stroke={GRID} strokeWidth={1} />
            <text x={30} y={yFor(v) + 4} textAnchor="end" fontSize={11} fill={LABEL}>
              {v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)}
            </text>
          </g>
        ))}
        {series.map((s) => {
          const pts = linePoints(s.values, width, height);
          const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
          return (
            <g key={s.label}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={3} fill="#0d1428" stroke={s.color} strokeWidth={2}>
                  <title>{`${xLabels[i] ?? ""}：${s.values[i]}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        {shownIdx.map((i) => (
          <text key={i} x={xFor(i, n)} y={height - 4} textAnchor="middle" fontSize={11} fill={LABEL}>
            {shown[shownIdx.indexOf(i)]}
          </text>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-400">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 环形图：SVG 圆环 + 中央合计 + 图例（占比）。 */
export function DonutChart({
  data,
  size = 200,
  thickness = 28,
  centerLabel = "合计",
}: {
  data: ChartDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
}) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  if (data.length === 0 || total <= 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">暂无数据</p>;
  }
  const cx = 100;
  const cy = 100;
  const rOuter = 80;
  const rInner = 80 - thickness;
  const segs = donutSegments(data, cx, cy, rOuter, rInner);
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 200 200" width={size} height={size} className="shrink-0" role="img" aria-label="环形图">
        {segs.map((s) =>
          s.full ? (
            <circle key={s.label} cx={cx} cy={cy} r={(rOuter + rInner) / 2} fill="none" stroke={s.color} strokeWidth={thickness} />
          ) : (
            <path key={s.label} d={s.path} fill={s.color}>
              <title>{`${s.label}：${s.value}（${pct(s.value, total)}%）`}</title>
            </path>
          ),
        )}
        <text x={cx} y={cy - 6} textAnchor="middle" fontSize={22} fontWeight={700} fill="#fff">
          {total >= 1000 ? `${(total / 1000).toFixed(1)}k` : String(total)}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize={11} fill={LABEL}>
          {centerLabel}
        </text>
      </svg>
      <ul className="min-w-40 flex-1 space-y-2 text-sm">
        {segs.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate text-zinc-300">{s.label}</span>
            <span className="ml-auto shrink-0 text-zinc-400">
              {s.value} · {pct(s.value, total)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 漏斗：居中横条，宽度按第一步递减；某步为 0 时该段显 0，不伪造。 */
export function FunnelBars({ steps }: { steps: ChartDatum[] }) {
  if (steps.length === 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">暂无数据</p>;
  }
  const widths = funnelWidths(steps.map((s) => s.value));
  const first = Math.max(0, steps[0].value);
  return (
    <ul className="space-y-2.5">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-3 text-sm">
          <span className="w-16 shrink-0 font-medium text-zinc-300">{s.label}</span>
          <span className="flex flex-1 justify-center">
            <span
              className="block h-8 rounded-lg bg-gradient-to-r from-[#7C5CFF] to-[#7cc4ff] transition-all"
              style={{ width: `${Math.max(widths[i], s.value > 0 ? 4 : 0)}%`, opacity: 1 - i * 0.18 }}
              title={`${s.label}：${s.value}`}
            />
          </span>
          <span className="w-20 shrink-0 text-right text-zinc-400">
            {s.value}
            {first > 0 ? ` · ${pct(s.value, first)}%` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 横条榜：label + 横条 + 数值（通用版，复用流量页 DistList 模式）。 */
export function HBarList({
  rows,
  format,
}: {
  rows: ChartDatum[];
  format?: (v: number) => string;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">暂无数据</p>;
  }
  const widths = barWidths(rows.map((r) => r.value));
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((r, i) => (
        <li key={r.label} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate font-medium text-zinc-300" title={r.label}>
            {r.label}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <span
              className="block h-full rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#7cc4ff]"
              style={{ width: `${Math.max(widths[i], r.value > 0 ? 4 : 0)}%` }}
            />
          </span>
          <span className="w-20 shrink-0 text-right text-zinc-400">{format ? format(r.value) : String(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
