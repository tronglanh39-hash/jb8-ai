/**
 * 国家列表编辑器：受限 / 支持两列，ISO + 中文名 + 备注。
 * ISO 用 lib/evaluation-continents 的 161 映射即时校验（未知 ISO 标红，不提交）。
 */
"use client";

import { useState } from "react";
import { ISO_TO_CONTINENT } from "@/lib/evaluation-continents";
import { Btn } from "../../client";
import type { CountryItem } from "./types";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

export function CountriesEditor({
  title,
  desc,
  items,
  onChange,
}: {
  title: string;
  desc: string;
  items: CountryItem[];
  onChange: (next: CountryItem[]) => void;
}) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
  const [iso, setIso] = useState("");
  const [nameZh, setNameZh] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    const code = iso.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      setError(t.countries.errIsoFormat);
      return;
    }
    if (!ISO_TO_CONTINENT[code]) {
      setError(t.countries.errIsoUnknown(code));
      return;
    }
    if (items.some((i) => i.iso === code)) {
      setError(t.countries.errIsoDup(code));
      return;
    }
    if (!nameZh.trim()) {
      setError(t.countries.errNameRequired);
      return;
    }
    onChange([...items, { iso: code, nameZh: nameZh.trim(), note: null, source: null }]);
    setIso("");
    setNameZh("");
    setError("");
  };

  return (
    <div>
      <p className="text-sm font-medium text-white">
        {t.countries.countTitle(title, items.length)}
      </p>
      <p className="mt-0.5 text-xs text-zinc-500">{desc}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item.iso}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-200"
          >
            <span className="font-mono font-semibold">{item.iso}</span>
            <span>{item.nameZh}</span>
            <button
              type="button"
              aria-label={t.countries.removeAria(item.iso)}
              className="ml-0.5 text-zinc-500 hover:text-red-300"
              onClick={() => onChange(items.filter((i) => i.iso !== item.iso))}
            >
              ×
            </button>
          </span>
        ))}
        {items.length === 0 ? <span className="text-xs text-zinc-500">{t.countries.empty}</span> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          value={iso}
          onChange={(e) => setIso(e.target.value.toUpperCase().slice(0, 2))}
          placeholder={t.countries.isoPlaceholder}
          aria-label={t.countries.isoAria}
          className="w-24 rounded-lg border border-white/10 bg-bg px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
        />
        <input
          value={nameZh}
          onChange={(e) => setNameZh(e.target.value)}
          placeholder={t.countries.namePlaceholder}
          aria-label={t.countries.nameAria}
          className="w-32 rounded-lg border border-white/10 bg-bg px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
        />
        <Btn kind="subtle" onClick={add}>
          {t.countries.add}
        </Btn>
        {error ? <span className="text-xs text-red-300">{error}</span> : null}
      </div>
    </div>
  );
}
