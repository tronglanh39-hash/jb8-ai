"use client";

/**
 * 受限 / 支持国家旗标（圆形自托管 SVG，缺失回退 ISO 文字，绝不破图）。
 * 默认一行可横向滑动 + “+” 展开为按大洲分组的全量网格 + 搜索；红色边框 = 明确受限。
 * 不用 emoji 国旗做 UI 元素。颜色只用站点原紫色 token + 语义红，不写死色值。
 */
import { useState } from "react";
import { flagPath } from "@/lib/evaluation-flags";
import { ISO_TO_CONTINENT, type Continent } from "@/lib/evaluation-continents";
import type { CountryEntry } from "@/lib/evaluation";
import { groupCountriesByContinent } from "./evaluation-helpers";

function FlagChip({
  iso,
  name,
  restricted,
}: {
  iso: string;
  name: string;
  restricted: boolean;
}) {
  return (
    <span
      title={`${name} (${iso.toUpperCase()})`}
      className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border ${
        restricted ? "border-red-400/70" : "border-white/20"
      }`}
      style={{ background: "var(--color-panel)" }}
    >
      <span className="text-[9px] font-bold text-slate-300">{iso.toUpperCase()}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={flagPath(iso)}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
        loading="lazy"
        decoding="async"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    </span>
  );
}

function FlagWithName({
  entry,
  restricted,
}: {
  entry: CountryEntry;
  restricted: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-2.5 text-xs text-slate-200">
      <FlagChip iso={entry.iso} name={entry.name} restricted={restricted} />
      <span className="truncate">{entry.name}</span>
    </span>
  );
}

export default function CountryFlags({
  restricted,
  supported,
  restrictedCountLabel,
  restrictedNote,
  supportedNote,
  continentNames,
  labels,
}: {
  restricted: CountryEntry[];
  supported: CountryEntry[];
  restrictedCountLabel: string | null;
  restrictedNote: string | null;
  supportedNote: string | null;
  continentNames: Record<Continent, string>;
  labels: {
    restrictedTitle: string;
    supportedTitle: string;
    noSupportedList: string;
    notRestrictedNote: string;
    expand: string;
    collapse: string;
    searchPlaceholder: string;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const match = (e: CountryEntry) =>
    !q || e.name.toLowerCase().includes(q) || e.iso.toLowerCase().includes(q);
  const restrictedFiltered = restricted.filter(match);
  const supportedFiltered = supported.filter(match);
  const groups = groupCountriesByContinent(restrictedFiltered, (iso) => ISO_TO_CONTINENT[iso.toUpperCase()]);
  const supportedGroups = groupCountriesByContinent(supportedFiltered, (iso) => ISO_TO_CONTINENT[iso.toUpperCase()]);
  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1" role="list" aria-label={labels.restrictedTitle}>
          {restricted.map((e) => (
            <span key={e.iso} role="listitem" className="shrink-0">
              <FlagChip iso={e.iso} name={e.name} restricted />
            </span>
          ))}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-bold leading-none"
            style={{
              background: "var(--jb8-primary, var(--color-lilac))",
              color: "var(--color-mist)",
            }}
            aria-label={expanded ? labels.collapse : labels.expand}
          >
            {expanded ? "−" : "+"}
          </button>
        </div>
        {restrictedCountLabel ? (
          <span className="shrink-0 text-xs text-slate-400">{restrictedCountLabel}</span>
        ) : null}
      </div>
      {restrictedNote ? <p className="mt-2 text-xs leading-relaxed text-slate-400">{restrictedNote}</p> : null}
      {expanded ? (
        <div className="mt-4">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            className="w-full rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />
          {groups.map(({ continent, entries }) => (
            <div key={continent} className="mt-4">
              <h4 className="text-sm font-semibold text-slate-100">
                {continentNames[continent] ?? continent}
                <span className="ml-2 text-xs font-normal text-slate-400">({entries.length})</span>
              </h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {entries.map((e) => (
                  <FlagWithName key={e.iso} entry={e} restricted />
                ))}
              </div>
            </div>
          ))}
          {supported.length > 0 ? (
            <div className="mt-6">
              <h4 className="text-sm font-semibold text-slate-100">{labels.supportedTitle}</h4>
              {supportedNote ? (
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{supportedNote}</p>
              ) : null}
              {supportedGroups.map(({ continent, entries }) => (
                <div key={continent} className="mt-3">
                  <h5 className="text-xs font-semibold text-slate-300">
                    {continentNames[continent] ?? continent}
                    <span className="ml-2 font-normal text-slate-400">({entries.length})</span>
                  </h5>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {entries.map((e) => (
                      <FlagWithName key={e.iso} entry={e} restricted={false} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-xs leading-relaxed text-slate-400">
              {labels.noSupportedList}。{labels.notRestrictedNote}。
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
