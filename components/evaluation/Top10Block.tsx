/**
 * 分类页六维排行榜 Top 10 块（服务端展示组件；数据由调用页传入）。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：无已发布分数时不渲染
 * 任何占位，直接不渲染本块；有分数时才展示前 10 名。
 */
import Link from "next/link";
import type { EvaluationRankingRow, ModuleId } from "@/lib/evaluation";
import { resolveLogoPath } from "@/lib/logo-manifest";
import EvaluationBadge from "./EvaluationBadge";

export default function Top10Block({
  rows,
  locale,
  module,
  labels,
}: {
  rows: EvaluationRankingRow[];
  locale: string;
  module: ModuleId;
  labels: { title: string; viewFull: string; badgeLabel: string };
}) {
  if (rows.length === 0) return null;
  const top = rows.slice(0, 10);
  return (
    <section aria-label={labels.title} data-testid="evaluation-top10" className="card mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-100">{labels.title}</h2>
        <Link
          href={`/${locale}/evaluation?module=${module}`}
          className="text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
        >
          {labels.viewFull}
        </Link>
      </div>
      <ol className="mt-2 flex flex-col divide-y divide-white/5">
        {top.map((r, i) => (
          <li key={r.slug} className="flex items-center gap-3 py-2.5">
            <span className="w-6 shrink-0 text-sm font-bold tabular-nums text-slate-400">{i + 1}</span>
            <Link href={`/${locale}/platform/${r.slug}`} className="flex min-w-0 flex-1 items-center gap-2">
              {r.logoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveLogoPath(r.slug, r.logoPath)}
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-auto max-w-16 shrink-0"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{
                    background: "var(--jb8-primary, var(--color-lilac))",
                    color: "var(--color-mist)",
                  }}
                >
                  {r.name.charAt(0)}
                </span>
              )}
              <span className="truncate text-sm font-medium text-slate-100">{r.name}</span>
            </Link>
            <EvaluationBadge composite={r.composite} grade={r.grade} label={labels.badgeLabel} />
          </li>
        ))}
      </ol>
    </section>
  );
}
