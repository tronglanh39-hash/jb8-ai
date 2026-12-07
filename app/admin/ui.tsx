import type { ReactNode } from "react";
import { niceCeil } from "@/lib/admin-charts";
import { getAdminSharedDict } from "@/lib/admin-i18n";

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
  const t = getAdminSharedDict().shared;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-white">{title}</h2>
        <p className="mt-1 text-sm text-zinc-400">{intro}</p>
        {source ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-[#7cc4ff]" />
            {t.dataSource}
            {source}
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

/** 统一表格：横向滚动容器 + 斑马纹行 + 悬停高亮。
 * stickyFirst / stickyLast：宽表横滚时首列（链名等）与末列（操作）
 * 固定可见，避免滚到右边就丢了行标识、滚回来才找得到操作按钮。 */
export function Table({
  headers,
  rows,
  empty,
  loading = false,
  stickyFirst = false,
  stickyLast = false,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty?: ReactNode;
  loading?: boolean;
  stickyFirst?: boolean;
  stickyLast?: boolean;
}) {
  if (loading) return <SkeletonTable rows={5} cols={headers.length} />;
  if (rows.length === 0) {
    const t = getAdminSharedDict().shared;
    return (
      <div className="bg-[#111a30]">
        {empty ?? <EmptyState title={t.noData} desc={t.noRecordsFiltered} />}
      </div>
    );
  }
  const cellSticky = (j: number, total: number) =>
    j === 0 && stickyFirst
      ? "sticky left-0 z-10 bg-[#111a30] shadow-[1px_0_0_rgba(255,255,255,0.08)]"
      : j === total - 1 && stickyLast
        ? "sticky right-0 z-10 bg-[#111a30] shadow-[-1px_0_0_rgba(255,255,255,0.08)]"
        : "";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse bg-[#111a30] text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-white/[0.02] text-left text-xs tracking-wide text-zinc-400 uppercase">
            {headers.map((h, j) => (
              <th key={h} className={`px-4 py-3 font-medium whitespace-nowrap ${cellSticky(j, headers.length)}`}>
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
                <td key={j} className={`px-4 py-3 align-middle text-zinc-200 ${cellSticky(j, row.length)}`}>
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

export type PillTone = "violet" | "ice" | "green" | "amber" | "red" | "zinc" | "gold";

/**
 * 状态胶囊配色：按状态文本语义匹配。中英双语正则——页面迁移过渡期仍有
 * 中文状态值传入，英文模式下传入英文值；两套都保留，迁移完成前后的
 * 状态值都能配到正确的颜色。中文正则刻意保留（不是未迁完的文案）：
 * 约 30 个后台页仍向 StatusPill 传中文状态值（waves ②–⑤ 迁移时才改
 * 传入值），删掉中文正则会让这些页的胶囊全部回退 ice。等调用方全部
 * 改传英文值后再删中文分支。英文用 \b 词界，避免 "Inactive" 误触
 * "active"、"Unpublished" 误触 "published"、"Pending publish" 误触
 * "published"。否定前缀先判：含"未启用"/"Not enabled|configured|connected"
 * 的文本也含"启用"/"enabled|configured|connected"，必须先判锌灰，否则会误判绿色。调用方可显式传
 * tone 覆盖。导出供测试。
 */
export function toneFor(text: string): PillTone {
  if (/未启用/.test(text)) return "zinc";
  if (/\bnot enabled\b|\bnot configured\b|\bnot connected\b/i.test(text)) return "zinc";
  if (/启用|上架|已通过|投放中|正常|已发布|已解决|已开通|成功|已配置|已处理|已核实|已完成|已校对|已接入|已采纳|生效中|已解封/.test(text)) return "green";
  if (/\benabled\b|\blisted\b|\bapproved\b|\bactive\b|\brunning\b|\bnormal\b|\bpublished\b|\bresolved\b|\bconnected\b|\bsuccess(?:ful)?\b|\blive\b|\bconfigured\b|\bverified\b|\bcompleted\b|\bproofread\b|\badopted\b|\bin effect\b|\bunbanned\b/i.test(text)) return "green";
  if (/待审|待审核|草稿|处理中|待配置|要求修改|待发布|待处理|未处理|待核实|已排期|不稳定/.test(text)) return "amber";
  if (/\bpending\b|\bdraft\b|\bin progress\b|\bprocessing\b|\bawaiting\b|\bchanges requested\b|\bscheduled\b|\bdegraded\b|\bunstable\b|\bunprocessed\b/i.test(text)) return "amber";
  if (/停用|下线|已驳回|已结束|已归档|失败|禁用|已删除|驳回举报|已撤回|已退回|已丢弃|封禁中|故障/.test(text)) return "red";
  if (/\bdisabled\b|\bdelisted\b|\boffline\b|\brejected\b|\bended\b|\barchived\b|\bfailed\b|\bdeleted\b|\bsuspended\b|\bwithdrawn\b|\breturned\b|\bdropped\b|\bbanned\b|\brevoked\b|\bfault\b/i.test(text)) return "red";
  if (/已暂停|未配置|未接入|未送审|已退役|不适用|暂停/.test(text)) return "zinc";
  if (/\bpaused\b|\bnot connected\b|\bnot submitted\b|\bretired\b|\bnot applicable\b|\bunconfigured\b/i.test(text)) return "zinc";
  if (/置顶|精选|推荐/.test(text)) return "gold";
  if (/\bpinned\b|\bfeatured\b|\brecommended\b/i.test(text)) return "gold";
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
  const t = getAdminSharedDict().shared;
  return (
    <div className="space-y-2 bg-[#111a30] p-4" aria-label={t.loading}>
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

/** 空状态（带引导操作）。title 不传时取词典默认值。 */
export function EmptyState({
  title,
  desc,
  action,
}: {
  title?: string;
  desc?: string;
  action?: ReactNode;
}) {
  const t = getAdminSharedDict().shared;
  const displayTitle = title ?? t.noData;
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span
        aria-hidden
        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#7C5CFF]/10 text-xl text-[#b7a6ff]"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2 22 12 12 22 2 12Z" /></svg>
      </span>
      <p className="mt-3 text-sm font-medium text-zinc-200">{displayTitle}</p>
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
  const t = getAdminSharedDict().shared;
  return (
    <div className="flex flex-col items-center rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-6 py-10 text-center">
      <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-xl text-red-300">
        !
      </span>
      <p className="mt-3 text-sm font-medium text-red-200">{t.loadFailed}</p>
      <p className="mt-1 max-w-md text-xs text-zinc-400">{text}</p>
      {onRetry ? (
        <button
          onClick={onRetry}
          className="mt-4 rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white hover:brightness-110"
        >
          {t.reload}
        </button>
      ) : null}
    </div>
  );
}

/** 二次确认弹窗（受控组件，由调用方控制 open 状态）。确认/取消按钮不传时取词典默认值。 */
export function ConfirmDialog({
  open,
  title,
  desc,
  confirmLabel,
  cancelLabel,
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
  const t = getAdminSharedDict().shared;
  const confirmText = confirmLabel ?? t.confirmDelete;
  const cancelText = cancelLabel ?? t.cancel;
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
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
          >
            {confirmText}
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
  const rawMax = Math.max(...values, 1);
  // 柱高与刻度共用 niceCeil 后的最大值，否则柱高读不出对应的轴值。
  const max = niceCeil(rawMax);
  const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10));
  return (
    <div className="flex gap-2">
      {/* Y 轴：0 / 中值 / 最大值三档，与柱高同一刻度。 */}
      <div className="flex shrink-0 flex-col justify-between text-right text-[10px] leading-none text-zinc-500" style={{ height }} aria-hidden>
        <span>{fmt(max)}</span>
        <span>{fmt(max / 2)}</span>
        <span>0</span>
      </div>
      <div className="relative flex flex-1 items-end gap-1" style={{ height }} aria-hidden>
        <div className="absolute inset-x-0 top-0 border-t border-white/10" />
        <div className="absolute inset-x-0 top-1/2 border-t border-white/10" />
        <div className="absolute inset-x-0 bottom-0 border-t border-white/10" />
        {values.map((v, i) => (
          <div
            key={i}
            title={labels?.[i] ? `${labels[i]}：${v}` : String(v)}
            className="relative flex-1 rounded-t bg-gradient-to-t from-[#7C5CFF]/40 to-[#7cc4ff]"
            style={{ height: `${Math.max(8, (v / max) * 100)}%`, minHeight: 3 }}
          />
        ))}
      </div>
    </div>
  );
}
