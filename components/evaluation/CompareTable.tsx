"use client";

/**
 * 六维对比表（2–4 家并排）：六维分数逐行最高分高亮，另附资金参考分、资金风险、
 * 牌照真实性行；可逐家移除或一键清空。颜色只用站点原紫色 token，不写死色值。
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import type { EvaluationBrandDetail } from "@/lib/evaluation";
import { highestIndexes } from "./evaluation-helpers";

export default function CompareTable({
  brands,
  locale,
  labels,
  onRemove,
  onClear,
}: {
  brands: EvaluationBrandDetail[];
  locale: string;
  labels: {
    title: string;
    composite: string;
    fundRef: string;
    fundRisk: string;
    license: string;
    remove: string;
    clearAll: string;
    /** 维度名本地化映射（labels.dimNames；P2 复用 P1 定义的 evaluation.dim*）。 */
    dimNames: Record<string, string>;
    /** 牌照真实性值本地化映射（labels.licenseStatusValues；仿 fundRiskValues）。 */
    licenseStatusValues: Record<string, string>;
    /** 资金风险值本地化映射（labels.fundRiskValues；与 licenseStatusValues 同款）。 */
    fundRiskValues: Record<string, string>;
  };
  onRemove: (slug: string) => void;
  onClear: () => void;
}) {
  if (brands.length < 2) return null;
  const dims = brands[0].moduleDef.dimensions;
  const highlightStyle = (on: boolean): CSSProperties =>
    on
      ? {
          background: "color-mix(in srgb, var(--jb8-primary, var(--color-lilac)) 20%, transparent)",
          fontWeight: 700,
        }
      : {};
  return (
    <section aria-label={labels.title} className="mt-6">
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-28 px-3 py-2 text-left font-semibold text-slate-300">
                {labels.title}
              </th>
              {brands.map((b) => (
                <th key={b.slug} scope="col" className="px-3 py-2 text-left font-semibold">
                  <span className="flex items-center gap-2">
                    <Link href={`/${locale}/platform/${b.slug}`} className="text-slate-100 hover:underline">
                      {b.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => onRemove(b.slug)}
                      aria-label={`${labels.remove} ${b.name}`}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/20 text-xs text-slate-300 hover:border-white/40"
                    >
                      ×
                    </button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-white/5">
              <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">
                {labels.composite}
              </th>
              {(() => {
                const hi = highestIndexes(brands.map((b) => b.composite));
                return brands.map((b, i) => (
                  <td key={b.slug} className="px-3 py-2 tabular-nums text-slate-200" style={highlightStyle(hi[i])}>
                    {b.composite.toFixed(1)} · {b.grade}
                  </td>
                ));
              })()}
            </tr>
            {dims.map((dim) => {
              const hi = highestIndexes(
                brands.map((b) => b.dimensions.find((d) => d.key === dim.key)?.score ?? null),
              );
              return (
                <tr key={dim.key} className="border-t border-white/5">
                  <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">
                    {labels.dimNames[dim.key] ?? dim.name}
                  </th>
                  {brands.map((b, i) => (
                    <td
                      key={b.slug}
                      className="px-3 py-2 tabular-nums text-slate-200"
                      style={highlightStyle(hi[i])}
                    >
                      {b.dimensions.find((d) => d.key === dim.key)?.score ?? "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr className="border-t border-white/5">
              <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">
                {labels.fundRef}
              </th>
              {(() => {
                const hi = highestIndexes(brands.map((b) => b.fundRefScore));
                return brands.map((b, i) => (
                  <td key={b.slug} className="px-3 py-2 tabular-nums text-slate-200" style={highlightStyle(hi[i])}>
                    {b.fundRefScore === null ? "—" : b.fundRefScore.toFixed(1)}
                  </td>
                ));
              })()}
            </tr>
            <tr className="border-t border-white/5">
              <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">
                {labels.fundRisk}
              </th>
              {brands.map((b) => (
                <td key={b.slug} className="px-3 py-2 text-slate-200">
                  {b.fundRisk ? (labels.fundRiskValues[b.fundRisk] ?? b.fundRisk) : "—"}
                </td>
              ))}
            </tr>
            <tr className="border-t border-white/5">
              <th scope="row" className="px-3 py-2 text-left font-medium text-slate-400">
                {labels.license}
              </th>
              {brands.map((b) => (
                <td key={b.slug} className="px-3 py-2 text-slate-200">
                  {b.licenseStatus ? (labels.licenseStatusValues[b.licenseStatus] ?? b.licenseStatus) : "—"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-right">
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
        >
          {labels.clearAll}
        </button>
      </p>
    </section>
  );
}
