import type { ReactNode } from "react";

/**
 * JB8.ai 后台设计系统（与前台同体系）
 * 深色科技感：底 #050914 / 面板 #0d1428 / #111a30，品牌紫 #7C5CFF，
 * 冰蓝 #7cc4ff，适度金色点缀；圆角 12–16px；统一间距与字号。
 * 只做视觉与交互，不改任何业务逻辑与 API。
 */

export const ADMIN_TOKENS = {
  bg: "#050914",
  panel: "#0d1428",
  panel2: "#111a30",
  border: "rgba(148, 163, 184, 0.16)",
  violet: "#7C5CFF",
  ice: "#7cc4ff",
  gold: "#e8b64c",
} as const;

export const CARD =
  "rounded-2xl border border-white/10 bg-[#0d1428] shadow-[0_8px_30px_rgba(2,6,23,0.45)]";
export const CARD_HOVER =
  "rounded-2xl border border-white/10 bg-[#0d1428] shadow-[0_8px_30px_rgba(2,6,23,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7C5CFF]/50 hover:shadow-[0_12px_36px_rgba(124,92,255,0.22)]";
export const INPUT =
  "block w-full rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/30";

/** 页头：标题 + 说明 + 数据来源标注 + 右侧操作区。 */
export function PageHead({
  title,
  intro,
  source,
  actions,
}: {
  title: string;
  intro: string;
  source?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-white">{title}</h2>
        <p className="mt-1 text-sm text-zinc-400">{intro}</p>
        {source ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-[#7cc4ff]" />
            数据来源：{source}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** 卡片容器。 */
export function Card({
  children,
  className = "",
  hover = false,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return <div className={`${hover ? CARD_HOVER : CARD} ${className}`}>{children}</div>;
}

/** 分区：标题 + 内容卡片。 */
export function Section({
  title,
  desc,
  actions,
  children,
}: {
  title: string;
  desc?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">{title}</h3>
          {desc ? <p className="mt-0.5 text-xs text-zinc-500">{desc}</p> : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1428] shadow-[0_8px_30px_rgba(2,6,23,0.45)]">
        {children}
      </div>
    </section>
  );
}

/** 统一表格：横向滚动容器 + 斑马纹行 + 悬停高亮。 */
export function Table({
  headers,
  rows,
  empty,
  loading = false,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty?: ReactNode;
  loading?: boolean;
}) {
  if (loading) return <SkeletonTable rows={5} cols={headers.length} />;
  if (rows.length === 0) {
    return (
      <div className="bg-[#111a30]">
        {empty ?? <EmptyState title="暂无数据" desc="当前筛选条件下没有记录。" />}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse bg-[#111a30] text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-white/[0.02] text-left text-xs tracking-wide text-zinc-400 uppercase">
            {headers.map((h) => (
              <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className="border-b border-white/5 transition-colors last:border-0 hover:bg-[#7C5CFF]/[0.06]"
            >
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3 align-middle text-zinc-200">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type PillTone = "violet" | "ice" | "green" | "amber" | "red" | "zinc" | "gold";

function toneFor(text: string): PillTone {
  if (/启用|上架|已通过|投放中|正常|已发布|已解决|已开通|成功/.test(text)) return "green";
  if (/待审|待审核|草稿|处理中|待配置|要求修改|待发布/.test(text)) return "amber";
  if (/停用|下线|已驳回|已结束|已归档|失败|禁用|已删除|驳回举报/.test(text)) return "red";
  if (/已暂停|未配置/.test(text)) return "zinc";
  if (/置顶|精选|推荐/.test(text)) return "gold";
  return "ice";
}

const PILL_CLS: Record<PillTone, string> = {
  violet: "bg-[#7C5CFF]/15 text-[#b7a6ff] ring-[#7C5CFF]/30",
  ice: "bg-[#7cc4ff]/10 text-[#7cc4ff] ring-[#7cc4ff]/25",
  green: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25",
  amber: "bg-amber-500/10 text-amber-300 ring-amber-500/25",
  red: "bg-red-500/10 text-red-300 ring-red-500/25",
  zinc: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/25",
  gold: "bg-[#e8b64c]/10 text-[#e8b64c] ring-[#e8b64c]/25",
};

/** 状态胶囊：按语义自动配色，也可显式指定 tone。 */
export function StatusPill({ text, tone }: { text: string; tone?: PillTone }) {
  const t = tone ?? toneFor(text);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${PILL_CLS[t]}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

/** 标签页（胶囊式，当前项品牌紫底）。 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#0d1428] p-1"
    >
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all ${
            value === t.value
              ? "bg-[#7C5CFF] text-white shadow-[0_4px_16px_rgba(124,92,255,0.4)]"
              : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
          }`}
        >
          {t.label}
          {typeof t.count === "number" ? (
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] ${
                value === t.value ? "bg-white/20 text-white" : "bg-white/10 text-zinc-300"
              }`}
            >
              {t.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** 加载骨架屏。 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />;
}

export function SkeletonTable({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 bg-[#111a30] p-4" aria-label="正在加载">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3">
          {Array.from({ length: cols }).map((_, j) => (
            <Skeleton key={j} className="h-8 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
  );
}

/** 空状态（带引导操作）。 */
export function EmptyState({
  title = "暂无数据",
  desc,
  action,
}: {
  title?: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span
        aria-hidden
        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#7C5CFF]/10 text-xl text-[#b7a6ff]"
      >
        ◇
      </span>
      <p className="mt-3 text-sm font-medium text-zinc-200">{title}</p>
      {desc ? <p className="mt-1 max-w-sm text-xs text-zinc-500">{desc}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** 错误状态（带重试）。 */
export function ErrorState({
  text,
  onRetry,
}: {
  text: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-6 py-10 text-center">
      <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-xl text-red-300">
        !
      </span>
      <p className="mt-3 text-sm font-medium text-red-200">加载失败</p>
      <p className="mt-1 max-w-md text-xs text-zinc-400">{text}</p>
      {onRetry ? (
        <button
          onClick={onRetry}
          className="mt-4 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white hover:brightness-110"
        >
          重新加载
        </button>
      ) : null}
    </div>
  );
}

/** 二次确认弹窗（受控组件，由调用方控制 open 状态）。 */
export function ConfirmDialog({
  open,
  title,
  desc,
  confirmLabel = "确认删除",
  cancelLabel = "取消",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  desc?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-white">{title}</h3>
        {desc ? <p className="mt-2 text-sm whitespace-pre-line text-zinc-400">{desc}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-xl border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 迷你条形趋势图（只用真实序列数据；无序列时调用方不要渲染）。 */
export function SparkBars({
  values,
  labels,
  height = 44,
}: {
  values: number[];
  labels?: string[];
  height?: number;
}) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex items-end gap-1" style={{ height }} aria-hidden>
      {values.map((v, i) => (
        <div
          key={i}
          title={labels?.[i] ? `${labels[i]}：${v}` : String(v)}
          className="flex-1 rounded-t bg-gradient-to-t from-[#7C5CFF]/40 to-[#7cc4ff]"
          style={{ height: `${Math.max(8, (v / max) * 100)}%`, minHeight: 3 }}
        />
      ))}
    </div>
  );
}
