/**
 * 后台可视化纯函数（lib/admin-charts.ts）。
 * 图表几何计算全部放这里（无 JSX），供 app/admin/charts.tsx 渲染与
 * tests/admin-charts.test.ts 单元测试。颜色与后台 token 一致。
 */

/** 图表配色（紫色主色 + 辅色，按顺序取，循环使用）。 */
export const CHART_PALETTE = [
  "#7C5CFF",
  "#7cc4ff",
  "#e8b64c",
  "#34d399",
  "#f472b6",
  "#a78bfa",
  "#38bdf8",
  "#fbbf24",
] as const;

/** 极坐标转直角坐标：angleDeg=0 为正上方，顺时针为正。 */
export function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

export interface DonutInput {
  label: string;
  value: number;
}

export interface DonutSegment extends DonutInput {
  color: string;
  /** 占比 0..1。 */
  fraction: number;
  startAngle: number;
  endAngle: number;
  /** 弧度是否超过 180°（SVG A 指令 large-arc-flag）。 */
  largeArc: boolean;
  /** 是否占满整个圆（单一段 100% 时用 <circle> 画环，不用 path）。 */
  full: boolean;
  /** 环形切片 path（full 时为空串）。 */
  path: string;
}

/** 环形切片 path（外弧 + 内弧闭合）。 */
export function donutSlicePath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number,
): string {
  const sO = polar(cx, cy, rOuter, startAngle);
  const eO = polar(cx, cy, rOuter, endAngle);
  const sI = polar(cx, cy, rInner, endAngle);
  const eI = polar(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  const f = (n: number) => Number(n.toFixed(2));
  return (
    `M ${f(sO.x)} ${f(sO.y)} ` +
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${f(eO.x)} ${f(eO.y)} ` +
    `L ${f(sI.x)} ${f(sI.y)} ` +
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${f(eI.x)} ${f(eI.y)} Z`
  );
}

/**
 * 环形图分段：value<=0 的段不画弧（仍可进图例，由调用方决定）；
 * total 为 0 时返回空数组（调用方显示“暂无数据”）。
 */
export function donutSegments(
  inputs: DonutInput[],
  cx = 100,
  cy = 100,
  rOuter = 80,
  rInner = 52,
): DonutSegment[] {
  const total = inputs.reduce((s, d) => s + Math.max(0, d.value), 0);
  if (total <= 0) return [];
  let angle = 0;
  const out: DonutSegment[] = [];
  inputs.forEach((d, i) => {
    const v = Math.max(0, d.value);
    if (v <= 0) return;
    const fraction = v / total;
    const sweep = fraction * 360;
    const startAngle = angle;
    const endAngle = angle + sweep;
    angle = endAngle;
    const full = fraction >= 1;
    out.push({
      ...d,
      color: CHART_PALETTE[i % CHART_PALETTE.length],
      fraction,
      startAngle,
      endAngle,
      largeArc: sweep > 180,
      full,
      path: full ? "" : donutSlicePath(cx, cy, rOuter, rInner, startAngle, endAngle),
    });
  });
  return out;
}

/** 折线点位：基线 0，y 按最大值缩放；空数组返回 []。
 * maxOverride 传入时按该最大值缩放（与网格线共用 niceCeil 后的
 * 最大值，否则点位按原始最大值缩放、会与 0/中值/最大值三档网格线错位）。 */
export function linePoints(
  values: number[],
  width: number,
  height: number,
  padTop = 8,
  padRight = 8,
  padBottom = 20,
  padLeft = 36,
  maxOverride?: number,
): Array<{ x: number; y: number }> {
  if (values.length === 0) return [];
  const max = maxOverride ?? Math.max(...values, 1);
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  return values.map((v, i) => ({
    x: padLeft + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW),
    y: padTop + innerH - (Math.max(0, v) / max) * innerH,
  }));
}

/** 向上取整到“好看”的刻度（1 / 2 / 5 / 10 × 10^k），供折线图 Y 轴标注。 */
export function niceCeil(n: number): number {
  if (n <= 0) return 1;
  const exp = Math.floor(Math.log10(n));
  const base = 10 ** exp;
  const f = n / base;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * base;
}

/** 折线图 Y 轴三档刻度（0 / 中值 / 最大值）：计数轴只出整数。
 * niceCeil 后的最大值是奇数时 max/2 会出 0.5 小数（如 max=5 → 中值 2.5，
 * users 注册趋势图线上实测），故中值四舍五入取整；max<=1 时 0 与 1 之间
 * 没有整数，只出 [0, 1] 两档。 */
export function lineTicks(max: number): number[] {
  if (max <= 1) return [0, 1];
  return [0, Math.round(max / 2), max];
}

/** 横条宽度：相对最大值 0..100（百分比）；最大值 0 时全 0。 */
export function barWidths(values: number[]): number[] {
  const max = Math.max(...values, 0);
  if (max <= 0) return values.map(() => 0);
  return values.map((v) => Math.max(0, (Math.max(0, v) / max) * 100));
}

/** 漏斗宽度：相对第一步（最大步）0..100；空数组返回 []。 */
export function funnelWidths(values: number[]): number[] {
  if (values.length === 0) return [];
  const first = Math.max(0, values[0]);
  if (first <= 0) return values.map(() => 0);
  return values.map((v) => Math.max(0, (Math.max(0, v) / first) * 100));
}

/** 占比（0..100，保留 1 位小数）；total 为 0 时返回 0。 */
export function pct(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((Math.max(0, value) / total) * 1000) / 10;
}
