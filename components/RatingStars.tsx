/**
 * JB8.ai — 星级 / 评分共用展示组件（E 组，V3.8 评分展示重做）。
 *
 * 用途：平台详情页评分区（ReviewSection）与任何需要展示星级的
 * 地方共用。PlatformCard.tsx 自带局部的 Stars 实现（B 组归属，
 * 不可改），故本组件暂只由 ReviewSection 使用；后续 B 组如需
 * 统一，可把 PlatformCard 的局部实现替换为本组件。
 *
 * 设计：
 * - 5 颗 SVG 星，支持小数评分的局部填充（底层灰星 + 上层按
 *   百分比裁剪的金星），不再是 Math.round 粗暴取整；
 * - 尺寸 sm / md / lg，桌面与手机都保持比例；
 * - 纯展示，不含任何“编辑评分 / 手动调整”等来源标识。
 */

import { useId } from "react";

const STAR_PATH =
  "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z";

function StarRow({
  fillPct,
  size,
  idPrefix,
}: {
  fillPct: number;
  size: number;
  idPrefix: string;
}) {
  const rowWidth = size * 5 + 4 * 4;
  const gid = `${idPrefix}-fill`;
  return (
    <span
      className="relative inline-flex shrink-0"
      style={{ width: rowWidth, height: size }}
      role="img"
      aria-hidden="true"
    >
      <svg width={rowWidth} height={size} viewBox={`0 0 ${rowWidth} ${size}`}>
        <defs>
          {/* userSpaceOnUse：渐变按整行宽度计算，fillPct 即前 N% 填充金色 */}
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" x2={rowWidth} y1="0" y2="0">
            <stop offset={`${fillPct}%`} stopColor="#fbbf24" />
            <stop offset={`${fillPct}%`} stopColor="#334155" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d={STAR_PATH}
            transform={`translate(${i * (size + 4)}, 0) scale(${size / 24})`}
            fill={`url(#${gid})`}
          />
        ))}
      </svg>
    </span>
  );
}

export function RatingStars({
  value,
  size = "md",
  label,
  className = "",
}: {
  /** 0–5 的评分，支持小数。 */
  value: number;
  size?: "sm" | "md" | "lg";
  /** 无障碍读屏文本；默认 “x / 5”。 */
  label?: string;
  className?: string;
}) {
  const px = size === "sm" ? 14 : size === "lg" ? 24 : 18;
  const clamped = Math.min(5, Math.max(0, Number.isFinite(value) ? value : 0));
  const fillPct = (clamped / 5) * 100;
  const idPrefix = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span
      className={`inline-flex items-center ${className}`}
      aria-label={label ?? `${clamped.toFixed(1)} / 5`}
      title={label ?? `${clamped.toFixed(1)} / 5`}
    >
      <StarRow fillPct={fillPct} size={px} idPrefix={idPrefix} />
    </span>
  );
}

/** 评分分布条：单行（星级 + 轨道条 + 占比 + 数量），供 ReviewSection 使用。
 * aria 文案由调用方按页面语言传入（reviews.distributionAria 模板）；
 * 未传入时用英文默认模板，永不写死中文（A-11）。 */
export function RatingDistributionRow({
  stars,
  count,
  total,
  ariaLabel,
}: {
  stars: number;
  count: number;
  total: number;
  /** 本地化后的 aria 文案，如 "{stars} stars, {pct}% ({count} reviews)" 展开后的文本。 */
  ariaLabel?: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2.5 text-xs sm:gap-3 sm:text-sm">
      <span className="flex w-8 shrink-0 items-center gap-1 font-medium text-slate-300 tabular-nums">
        {stars}
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-amber-400" aria-hidden="true">
          <path d={STAR_PATH} />
        </svg>
      </span>
      <span
        className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-700/60"
        role="img"
        aria-label={ariaLabel ?? `${stars} stars, ${pct}% (${count} reviews)`}
      >
        <span
          className="block h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="w-9 shrink-0 text-right text-slate-400 tabular-nums">{pct}%</span>
      <span className="w-7 shrink-0 text-right text-slate-400 tabular-nums">({count})</span>
    </div>
  );
}
