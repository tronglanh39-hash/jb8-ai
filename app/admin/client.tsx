"use client";

import { useCallback, useState, type ReactNode } from "react";

/** 后台各页共用的 API 调用与表单小组件（真实 CRUD 界面用）。 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  let body: { ok?: boolean; data?: T; error?: { code?: string; message?: string } } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    throw new Error(`请求失败（HTTP ${res.status}）`);
  }
  if (!res.ok || body.ok === false) {
    throw new Error(body.error?.message ?? `请求失败（HTTP ${res.status}）`);
  }
  return body.data as T;
}

export interface PageData<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export function useErr() {
  const [err, setErr] = useState("");
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setErr("");
    try {
      return await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "操作失败");
      return null;
    }
  }, []);
  return { err, setErr, run };
}

const BTN =
  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50";

export function Btn({
  children, onClick, kind = "primary", disabled, type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "ghost" | "danger" | "subtle";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const cls =
    kind === "primary"
      ? "bg-sky-600 text-white hover:bg-sky-500"
      : kind === "danger"
        ? "bg-red-600/90 text-white hover:bg-red-500"
        : kind === "subtle"
          ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800";
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`${BTN} ${cls}`}>
      {children}
    </button>
  );
}

export function Err({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
      {text}
    </p>
  );
}

export function Ok({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
      {text}
    </p>
  );
}

export function Field({
  label, value, onChange, placeholder, type = "text", required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm text-zinc-300">
      {label}
      {required ? <span className="text-red-400"> *</span> : null}
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-sky-500"
      />
    </label>
  );
}

export function Area({
  label, value, onChange, rows = 3, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm text-zinc-300">
      {label}
      <textarea
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-sky-500"
      />
    </label>
  );
}

export function SelectField({
  label, value, onChange, options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-sm text-zinc-300">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-sky-500"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Check({
  label, checked, onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-zinc-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-sky-500" />
      {label}
    </label>
  );
}

export function Pager({
  page, pages, total, onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="mt-4 flex items-center gap-3 text-sm text-zinc-400">
      <Btn kind="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        上一页
      </Btn>
      <span>
        第 {page} / {pages} 页，共 {total} 条
      </span>
      <Btn kind="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        下一页
      </Btn>
    </div>
  );
}
