"use client";

/**
 * 六维排行榜（客户端交互）：品牌搜索、快捷筛选（仅 A 档 = A/A-、仅低风险 = 资金风险严格“中低”）、
 * 资金风险下拉、排序（综合分 / 单一维度 / 资金参考分）、对比选择（2–4 家）、分页（PAGE_SIZE=10）。
 * 数据按 API 契约取（首屏由服务端传入全模块列表；单一维度排序时按需取各品牌详情分）。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：无已发布行时不渲染
 * 任何空状态面板；有分数时才展示排行。颜色只用站点原紫色 token。
 */
import { useState } from "react";
import Link from "next/link";
import type {
  EvaluationBrandDetail,
  EvaluationRankingRow,
  FundRisk,
  ModuleId,
  DimensionDef,
} from "@/lib/evaluation";
import EvaluationBadge from "./EvaluationBadge";
import CompareTable from "./CompareTable";
import type { EvaluationLabels } from "./labels";

const PAGE_SIZE = 10;

const FUND_RISKS: FundRisk[] = ["中低", "中", "中高", "高", "极高"];

/**
 * 排行榜行首 logo 圆圈（2026-12-03 换色 B 视觉修复 ①）：
 * 宽版 wordmark（480×160）用 object-contain + 内边距完整呈现，不再
 * object-cover 切片；透明底 PNG 加载成功后隐藏兜底首字母，避免字母
 * 透过透明底与字标重叠成双重文字；加载失败时隐藏 img、显示字母。
 */
function RowLogo({ name, logoPath }: { name: string; logoPath?: string | null }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold"
      style={{ background: "var(--color-panel)", color: "var(--color-mist)" }}
    >
      {!loaded && !failed ? name.charAt(0) : null}
      {logoPath && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoPath}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain p-[3px]"
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}

export default function RankingList({
  module,
  initialItems,
  dimensions,
  locale,
  labels,
  initialBrand,
}: {
  module: ModuleId;
  initialItems: EvaluationRankingRow[];
  dimensions: DimensionDef[];
  locale: string;
  labels: EvaluationLabels;
  initialBrand: string | null;
}) {
  const [allRows, setAllRows] = useState<EvaluationRankingRow[]>(initialItems);
  const [sort, setSort] = useState<string>("composite");
  const [gradeAOnly, setGradeAOnly] = useState(false);
  const [lowRiskOnly, setLowRiskOnly] = useState(false);
  const [fundRisk, setFundRisk] = useState("");
  const [q, setQ] = useState("");
  const [qApplied, setQApplied] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [dimScores, setDimScores] = useState<Record<string, Record<string, number>>>({});
  const [dimLoading, setDimLoading] = useState(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [compareDetails, setCompareDetails] = useState<Record<string, EvaluationBrandDetail>>({});
  const [compareLoading, setCompareLoading] = useState(false);
  // 高亮只认服务端传入的 ?brand=（SSR 一致，不读 localStorage，避免水合不一致）。
  const [highlightSlug] = useState<string | null>(initialBrand);

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/evaluation?module=${module}&limit=100`);
      const json = await res.json();
      if (json?.ok && Array.isArray(json.data?.items)) {
        setAllRows(json.data.items as EvaluationRankingRow[]);
      }
    } catch {
      // 取数失败保留旧列表，不阻塞页面。
    } finally {
      setLoading(false);
    }
  };

  const applyDimSort = async (key: string) => {
    setSort(`dim:${key}`);
    setPage(1);
    if (Object.keys(dimScores).length > 0 || dimLoading) return;
    setDimLoading(true);
    try {
      const details = await Promise.all(
        allRows.map(async (r) => {
          try {
            const res = await fetch(`/api/evaluation/${encodeURIComponent(r.slug)}?module=${module}`);
            const json = await res.json();
            return [r.slug, json?.data ?? null] as const;
          } catch {
            return [r.slug, null] as const;
          }
        }),
      );
      const map: Record<string, Record<string, number>> = {};
      for (const [slug, d] of details) {
        if (d) {
          map[slug] = Object.fromEntries(
            (d.dimensions ?? []).map((x: { key: string; score: number }) => [x.key, x.score]),
          );
        }
      }
      setDimScores(map);
    } finally {
      setDimLoading(false);
    }
  };

  const onSortChange = (value: string) => {
    if (value.startsWith("dim:")) void applyDimSort(value.slice(4));
    else {
      setSort(value);
      setPage(1);
    }
  };

  const toggleCompare = async (slug: string) => {
    if (compareSlugs.includes(slug)) {
      setCompareSlugs((cur) => cur.filter((s) => s !== slug));
      return;
    }
    if (compareSlugs.length >= 4) return;
    const next = [...compareSlugs, slug];
    setCompareSlugs(next);
    if (!compareDetails[slug]) {
      setCompareLoading(true);
      try {
        const res = await fetch(`/api/evaluation/${encodeURIComponent(slug)}?module=${module}`);
        const json = await res.json();
        if (json?.ok && json.data) {
          setCompareDetails((cur) => ({ ...cur, [slug]: json.data as EvaluationBrandDetail }));
        }
      } catch {
        // 详情取失败时对比表只展示已取到的品牌。
      } finally {
        setCompareLoading(false);
      }
    }
  };

  let rows = [...allRows];
  if (gradeAOnly) rows = rows.filter((r) => r.grade === "A" || r.grade === "A-");
  if (lowRiskOnly) rows = rows.filter((r) => r.fundRisk === "中低");
  else if (fundRisk) rows = rows.filter((r) => r.fundRisk === fundRisk);
  if (qApplied) {
    const s = qApplied.toLowerCase();
    rows = rows.filter((r) => r.name.toLowerCase().includes(s) || r.slug.includes(s));
  }
  if (sort === "fundRef") {
    rows.sort((a, b) => (b.fundRefScore ?? -1) - (a.fundRefScore ?? -1) || b.composite - a.composite);
  } else if (sort.startsWith("dim:")) {
    const key = sort.slice(4);
    rows.sort(
      (a, b) =>
        (dimScores[b.slug]?.[key] ?? -1) - (dimScores[a.slug]?.[key] ?? -1) ||
        b.composite - a.composite,
    );
  } else {
    rows.sort((a, b) => b.composite - a.composite);
  }
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageSafe = Math.min(page, pages);
  const pageRows = rows.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);
  const compareBrands = compareSlugs
    .map((s) => compareDetails[s])
    .filter((b): b is EvaluationBrandDetail => Boolean(b));
  const pill = (active: boolean) =>
    active
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";

  return (
    <div>
      <form
        className="mt-6 flex flex-wrap items-center gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQApplied(q.trim());
          setPage(1);
        }}
      >
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
          className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500"
        />
        <button type="submit" className="btn-primary min-h-11 shrink-0 px-4 py-2 max-sm:w-full">
          {labels.searchButton}
        </button>
        <button
          type="button"
          aria-pressed={gradeAOnly}
          onClick={() => {
            setGradeAOnly((v) => !v);
            setPage(1);
          }}
          className={pill(gradeAOnly)}
        >
          {labels.onlyGradeA}
        </button>
        <button
          type="button"
          aria-pressed={lowRiskOnly}
          onClick={() => {
            setLowRiskOnly((v) => !v);
            setPage(1);
          }}
          className={pill(lowRiskOnly)}
        >
          {labels.onlyLowRisk}
        </button>
        <label className="inline-flex items-center gap-2 text-xs text-slate-400">
          {labels.fundRiskLabel}
          <select
            value={fundRisk}
            onChange={(e) => {
              setFundRisk(e.target.value);
              setPage(1);
            }}
            className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-slate-100 outline-none"
          >
            <option value="">{labels.fundRiskAll}</option>
            {FUND_RISKS.map((r) => (
              <option key={r} value={r}>
                {labels.fundRiskValues[r] ?? r}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-2 text-xs text-slate-400">
          {labels.sortLabel}
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value)}
            className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-slate-100 outline-none"
          >
            <option value="composite">{labels.sortComposite}</option>
            <option value="fundRef">{labels.sortFundRef}</option>
            {dimensions.map((d) => (
              <option key={d.key} value={`dim:${d.key}`}>
                {labels.dimNames[d.key] ?? d.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void refresh()}
          className="text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
        >
          {loading ? "…" : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></svg>}
        </button>
      </form>
      {dimLoading ? <p className="mt-3 text-xs text-slate-400">…</p> : null}

      {pageRows.length > 0 ? (
        <ol className="card mt-6 flex flex-col divide-y divide-white/5">
          {pageRows.map((r, i) => {
            const rankNo = (pageSafe - 1) * PAGE_SIZE + i + 1;
            const selected = compareSlugs.includes(r.slug);
            const compareDisabled = !selected && compareSlugs.length >= 4;
            return (
              <li
                key={r.slug}
                className={`flex items-center gap-3 py-3 ${highlightSlug === r.slug ? "rounded-xl px-2" : ""}`}
                style={
                  highlightSlug === r.slug
                    ? { background: "var(--color-panel)", outline: "1px solid var(--color-lilac)" }
                    : undefined
                }
              >
                <span className="w-7 shrink-0 text-sm font-bold tabular-nums text-slate-400">{rankNo}</span>
                <Link
                  href={`/${locale}/platform/${r.slug}`}
                  onClick={() => {
                    try {
                      window.localStorage.setItem("jb8-eval-last-brand", r.slug);
                    } catch {
                      // 存储不可用时不阻塞跳转。
                    }
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2"
                >
                  <RowLogo name={r.name} logoPath={r.logoPath} />
                  <span className="truncate text-sm font-medium text-slate-100">{r.name}</span>
                </Link>
                <span className="hidden shrink-0 text-xs text-slate-400 sm:inline">
                  {labels.fundRisk} {r.fundRisk ? (labels.fundRiskValues[r.fundRisk] ?? r.fundRisk) : "—"}
                </span>
                {r.fundRefScore !== null ? (
                  <span className="hidden shrink-0 text-xs tabular-nums text-slate-400 md:inline">
                    {labels.fundRef} {r.fundRefScore.toFixed(1)}
                  </span>
                ) : null}
                <EvaluationBadge composite={r.composite} grade={r.grade} label={labels.badgeLabel} />
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={compareDisabled}
                  onClick={() => void toggleCompare(r.slug)}
                  className={
                    selected
                      ? "inline-flex min-h-8 shrink-0 items-center rounded-full bg-violet-500/90 px-3 py-1 text-xs font-semibold text-white"
                      : "inline-flex min-h-8 shrink-0 items-center rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300 hover:border-white/30 disabled:opacity-40"
                  }
                >
                  {labels.compare}
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {total > PAGE_SIZE ? (
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={pageSafe <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30 disabled:opacity-40"
          >
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{labels.prevPage}
          </button>
          <span className="text-xs text-slate-400">
            {labels.pageOf.replace("{page}", String(pageSafe)).replace("{pages}", String(pages))}
          </span>
          <button
            type="button"
            disabled={pageSafe >= pages}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30 disabled:opacity-40"
          >
            {labels.nextPage}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
          </button>
        </div>
      ) : null}

      {compareSlugs.length >= 1 && compareLoading ? (
        <p className="mt-3 text-xs text-slate-400">…</p>
      ) : null}
      <CompareTable
        brands={compareBrands}
        locale={locale}
        labels={{
          title: labels.compareTitle,
          composite: labels.sortComposite,
          fundRef: labels.fundRef,
          fundRisk: labels.fundRisk,
          license: labels.licenseStatus,
          remove: labels.remove,
          clearAll: labels.compareClear,
          dimNames: labels.dimNames,
          licenseStatusValues: labels.licenseStatusValues,
          fundRiskValues: labels.fundRiskValues,
        }}
        onRemove={(slug) => setCompareSlugs((cur) => cur.filter((s) => s !== slug))}
        onClear={() => setCompareSlugs([])}
      />
    </div>
  );
}
