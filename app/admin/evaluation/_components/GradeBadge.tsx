/**
 * 评级徽章：紫色阶，A 最亮往下逐级变暗；只用站点原紫色 token，不写死色值。
 * 单独成 .tsx 文件——JSX 不能写在 types.ts 里（会导致 next build 类型检查失败）。
 */
import { gradeBadgeStyle } from "./types";

export function GradeBadge({ grade, composite }: { grade: string | null; composite: number | null }) {
  if (!grade || composite === null) {
    return <span className="text-sm text-zinc-500">待评分</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap"
      style={gradeBadgeStyle(grade)}
    >
      {grade} · {composite.toFixed(1)}
    </span>
  );
}
