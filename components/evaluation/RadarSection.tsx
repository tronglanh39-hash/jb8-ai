"use client";

/**
 * 六维雷达区（雷达图 + 维度条，双向高亮）。
 * 点雷达顶点或点维度条，另一侧同步高亮，再点取消；高亮维度下方显示证据句。
 * 颜色只用站点原紫色 token，不写死色值。状态只由用户点击驱动（无 effect）。
 *
 * 2026-12-03 雷达恢复：去掉 12-03 雷达更新的全部“科技风”效果（双栏布局、
 * 综合分数字滚动、“↻ 重新展开”重播、底部“查看完整评测”展开条 + 激光扫光、
 * 绽放时钟），恢复 HEAD 简洁形态。维度名走 dimNames 本地化（P2 接线保留）。
 */
import { useState } from "react";
import RadarChart, { deriveShortNames, type RadarPoint } from "./RadarChart";
import type { DimensionScore } from "@/lib/evaluation";

export default function RadarSection({
  dimensions,
  labels,
  dimNames,
}: {
  dimensions: DimensionScore[];
  labels: { weight: string; score: string; evidence: string; radarTitle: string };
  dimNames: Record<string, string>;
}) {
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const toggle = (key: string) => setHighlightKey((cur) => (cur === key ? null : key));
  const points: RadarPoint[] = dimensions.map((d) => ({
    key: d.key,
    name: dimNames[d.key] ?? d.name,
    score: d.score,
  }));
  const shortNames = deriveShortNames(dimNames);
  const active = dimensions.find((d) => d.key === highlightKey) ?? null;
  return (
    <div>
      <RadarChart
        dimensions={points}
        highlightKey={highlightKey}
        onVertexClick={toggle}
        shortNames={shortNames}
        ariaLabel={labels.radarTitle}
      />
      <ul className="mt-4 flex flex-col gap-2">
        {dimensions.map((d) => {
          const isActive = highlightKey === d.key;
          return (
            <li key={d.key}>
              <button
                type="button"
                onClick={() => toggle(d.key)}
                aria-pressed={isActive}
                className="w-full rounded-xl border px-3 py-2 text-left"
                style={{
                  borderColor: isActive
                    ? "var(--jb8-primary, var(--color-lilac))"
                    : "var(--color-faint)",
                  background: isActive ? "var(--color-panel)" : "transparent",
                }}
              >
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    {dimNames[d.key] ?? d.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {labels.score} {d.score} · {labels.weight} {d.weight}%
                  </span>
                </span>
                <span className="mt-2 block h-2 overflow-hidden rounded-full" style={{ background: "var(--color-panel)" }}>
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, d.score))}%`,
                      background: "var(--jb8-primary, var(--color-lilac))",
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {active ? (
        <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm leading-relaxed text-slate-300">
          <span className="font-semibold text-slate-100">
            {dimNames[active.key] ?? active.name} {labels.score} {active.score}
          </span>
          {active.evidence ? (
            <>
              <span className="text-slate-500"> — {labels.evidence}：</span>
              {active.evidence}
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
