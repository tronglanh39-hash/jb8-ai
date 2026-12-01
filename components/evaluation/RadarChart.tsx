"use client";

/**
 * 六维雷达图（自定义 SVG，不引新依赖）。
 * 六顶点按维度顺序；顶点可点（onVertexClick）；highlightKey 高亮对应顶点；
 * compare 为另一品牌的维度分时以虚线 overlay 呈现。
 * 颜色只用站点原紫色 token（--jb8-primary / lilac / ice / panel / mist / faint），
 * 不写死色值、不引用已废弃的评级变量（换色 revert 已去掉它）。
 * 加载动画用组件内 <style> 的 keyframes（无 JS 状态，避免 setState-in-effect）。
 */

export interface RadarPoint {
  key: string;
  name: string;
  score: number;
}

const CX = 200;
const CY = 200;
const R = 132;

function vertex(i: number, n: number, score: number): [number, number] {
  const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
  const r = (R * Math.max(0, Math.min(100, score))) / 100;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

function pointsString(dims: RadarPoint[]): string {
  return dims.map((d, i) => vertex(i, dims.length, d.score).join(",")).join(" ");
}

export default function RadarChart({
  dimensions,
  highlightKey = null,
  onVertexClick,
  compare = null,
}: {
  dimensions: RadarPoint[];
  highlightKey?: string | null;
  onVertexClick?: (key: string) => void;
  compare?: RadarPoint[] | null;
}) {
  const n = dimensions.length;
  if (n === 0) return null;
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <div className="w-full">
      <style>{`@keyframes eval-radar-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } } .eval-radar-in { animation: eval-radar-in 600ms ease both; transform-origin: center; }`}</style>
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="六维雷达图"
        className="eval-radar-in mx-auto w-full max-w-[420px]"
      >
        {/* 网格环 + 轴线 */}
        {rings.map((f) => (
          <polygon
            key={f}
            points={dimensions.map((_, i) => vertex(i, n, 100 * f).join(",")).join(" ")}
            fill="none"
            stroke="var(--color-faint)"
            strokeOpacity={0.3}
            strokeWidth={f === 1 ? 1.5 : 1}
          />
        ))}
        {dimensions.map((_, i) => {
          const [x, y] = vertex(i, n, 100);
          return (
            <line
              key={`axis-${i}`}
              x1={CX}
              y1={CY}
              x2={x}
              y2={y}
              stroke="var(--color-faint)"
              strokeOpacity={0.3}
              strokeWidth={1}
            />
          );
        })}
        {/* 对比 overlay（虚线，冰蓝） */}
        {compare && compare.length === n ? (
          <polygon
            points={pointsString(compare)}
            fill="none"
            stroke="var(--color-ice)"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        ) : null}
        {/* 本品牌数据面（主紫） */}
        <polygon
          points={pointsString(dimensions)}
          fill="var(--jb8-primary, var(--color-lilac))"
          fillOpacity={0.22}
          stroke="var(--jb8-primary, var(--color-lilac))"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {/* 顶点 */}
        {dimensions.map((d, i) => {
          const [x, y] = vertex(i, n, d.score);
          const active = highlightKey === d.key;
          return (
            <g key={d.key}>
              <circle
                cx={x}
                cy={y}
                r={active ? 8 : 5.5}
                fill="var(--jb8-primary, var(--color-lilac))"
                stroke="var(--color-panel)"
                strokeWidth={2}
                style={{ cursor: onVertexClick ? "pointer" : "default" }}
                onClick={onVertexClick ? () => onVertexClick(d.key) : undefined}
              >
                <title>{`${d.name} ${d.score}`}</title>
              </circle>
              {active ? (
                <circle
                  cx={x}
                  cy={y}
                  r={13}
                  fill="none"
                  stroke="var(--jb8-primary, var(--color-lilac))"
                  strokeWidth={1.5}
                />
              ) : null}
            </g>
          );
        })}
        {/* 顶点标签（维度名 + 分数） */}
        {dimensions.map((d, i) => {
          const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
          const lx = CX + (R + 30) * Math.cos(angle);
          const ly = CY + (R + 30) * Math.sin(angle);
          const anchor =
            Math.cos(angle) > 0.35 ? "start" : Math.cos(angle) < -0.35 ? "end" : "middle";
          const active = highlightKey === d.key;
          return (
            <text
              key={`label-${d.key}`}
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="middle"
              fill={active ? "var(--color-mist)" : "var(--color-faint)"}
              fontSize={active ? 14 : 13}
              fontWeight={active ? 700 : 500}
              style={{ cursor: onVertexClick ? "pointer" : "default" }}
              onClick={onVertexClick ? () => onVertexClick(d.key) : undefined}
            >
              {`${d.name} ${d.score}`}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
