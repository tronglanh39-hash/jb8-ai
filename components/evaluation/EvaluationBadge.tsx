/**
 * 六维评测徽章（综合分 + 评级）。纯展示组件，可用于服务端与客户端组件。
 * 只用站点原紫色 token（--jb8-primary / lilac / ice / panel / mist / faint），
 * 不写死色值、不引用已废弃的评级变量（换色 revert 已去掉它）。
 * 评级色阶：A 实心主紫 → A- 淡紫 → B+ 冰蓝 → B/C+/C/D 面板底 + 彩色字/边框逐级变淡。
 */
export function gradeStyle(grade: string | null): {
  background: string;
  color: string;
  border: string;
} {
  switch (grade) {
    case "A":
      return {
        background: "var(--jb8-primary, var(--color-lilac))",
        color: "var(--color-mist)",
        border: "1px solid transparent",
      };
    case "A-":
      return {
        background: "var(--color-lilac)",
        color: "var(--color-abyss)",
        border: "1px solid transparent",
      };
    case "B+":
      return {
        background: "var(--color-ice)",
        color: "var(--color-abyss)",
        border: "1px solid transparent",
      };
    case "B":
      return {
        background: "var(--color-panel)",
        color: "var(--color-lilac)",
        border: "1px solid var(--color-lilac)",
      };
    case "C+":
      return {
        background: "var(--color-panel)",
        color: "var(--color-ice)",
        border: "1px solid var(--color-ice)",
      };
    case "C":
      return {
        background: "var(--color-panel)",
        color: "var(--color-faint)",
        border: "1px solid var(--color-faint)",
      };
    case "D":
    default:
      return {
        background: "transparent",
        color: "var(--color-faint)",
        border: "1px solid var(--color-faint)",
      };
  }
}

export default function EvaluationBadge({
  composite,
  grade,
  label = "六维",
}: {
  composite: number | null | undefined;
  grade: string | null | undefined;
  /** 徽章前缀（如本地化“六维评测”/“6D”）。 */
  label?: string;
}) {
  // 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：CEX/DEX 分数由公开信息+
  // 宣传资料补齐。无已发布分数时不渲染任何徽章，不留占位；有分数时才显示徽章。
  if (composite === null || composite === undefined) {
    return null;
  }
  const s = gradeStyle(grade ?? null);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
      style={{ background: s.background, color: s.color, border: s.border }}
    >
      {label} {composite.toFixed(1)}
      {grade ? ` · ${grade}` : null}
    </span>
  );
}
