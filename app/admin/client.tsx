"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { IS_STAGING_BUILD } from "@/lib/staging";
import { getAdminSharedDict } from "@/lib/admin-i18n";
import { ConfirmDialog, INPUT } from "./ui";

/** 后台共用的 API 调用与表单组件（真实 CRUD 界面用）。视觉已统一为后台设计系统。 */

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  // Staging 只读展示（Logo 替换轮 B 组）：后台一切写操作（POST/PATCH/PUT/
  // DELETE）在客户端即拦截，不发请求、不写生产 D1；仅放行登录（登录只记
  // 一条 admin.login 审计行，且无登录则无法查看后台预览）。
  const method = (init?.method ?? "GET").toUpperCase();
  if (
    IS_STAGING_BUILD &&
    ["POST", "PATCH", "PUT", "DELETE"].includes(method) &&
    path !== "/api/admin/auth/login"
  ) {
    throw new Error(getAdminSharedDict().shared.stagingReadOnly);
  }
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  let body: { ok?: boolean; data?: T; error?: { code?: string; message?: string } } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    throw new Error(getAdminSharedDict().shared.requestFailed(res.status));
  }
  if (!res.ok || body.ok === false) {
    throw new Error(body.error?.message ?? getAdminSharedDict().shared.requestFailed(res.status));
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
      setErr(e instanceof Error ? e.message : getAdminSharedDict().shared.operationFailed);
      return null;
    }
  }, []);
  return { err, setErr, run };
}

export function isHttpUrl(value: string): boolean {
  if (!value.trim()) return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]/60 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97]";

export function Btn({
  children, onClick, kind = "primary", disabled, type = "button", className = "", title,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "ghost" | "danger" | "subtle";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
  title?: string;
}) {
  const cls =
    kind === "primary"
      ? "bg-[#7C5CFF] text-white shadow-[0_4px_16px_rgba(124,92,255,0.35)] hover:brightness-110"
      : kind === "danger"
        ? "bg-red-600/90 text-white hover:bg-red-500"
        : kind === "subtle"
          ? "border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]"
          : "border border-white/10 text-zinc-200 hover:bg-white/5";
  return (
    <button type={type} disabled={disabled} title={title} onClick={onClick} className={`${BTN} ${cls}${className ? ` ${className}` : ""}`}>
      {children}
    </button>
  );
}

export function Err({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200">
      <span aria-hidden className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-500/25 text-[11px] font-bold">!</span>
      <span>{text}</span>
    </p>
  );
}

export function Ok({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-200">
      <span aria-hidden className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/25"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
      <span>{text}</span>
    </p>
  );
}

function FieldWrap({
  label, required, hint, error, children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm text-zinc-300">
      <span className="font-medium text-zinc-200">
        {label}
        {required ? <span className="ml-0.5 text-red-400">*</span> : null}
      </span>
      <span className="mt-1 block">{children}</span>
      {hint && !error ? <span className="mt-1 block text-xs text-zinc-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs text-red-300">{error}</span> : null}
    </label>
  );
}

export function Field({
  label, value, onChange, placeholder, type = "text", required, hint, error, autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  /** 直传给 input 的 autoComplete（如 new-password；F 组 2026-11-26 密码重置表单用）。 */
  autoComplete?: string;
}) {
  return (
    <FieldWrap label={label} required={required} hint={hint} error={error}>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        className={`min-h-11 ${INPUT} ${error ? "border-red-500/60 focus:border-red-400 focus:ring-red-500/30" : ""}`}
      />
    </FieldWrap>
  );
}

export function Area({
  label, value, onChange, rows = 3, placeholder, hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <FieldWrap label={label} hint={hint}>
      <textarea
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT}
      />
    </FieldWrap>
  );
}

export function SelectField({
  label, value, onChange, options, hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  hint?: string;
}) {
  return (
    <FieldWrap label={label} hint={hint}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${INPUT} appearance-none`}>
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#0d1428]">
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrap>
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
    <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-[#7C5CFF]" />
      {label}
    </label>
  );
}

/** 启停开关（带文字状态）。无 label 时 aria-label 取词典；开/关后缀取词典（含冒号）。 */
export function Toggle({
  label, checked, onChange, disabled,
}: {
  label?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const t = getAdminSharedDict().shared;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ?? t.toggleSwitch}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex shrink-0 items-center gap-2 disabled:opacity-50"
    >
      <span
        className={`relative h-6 w-11 rounded-full transition-colors ${
          checked ? "bg-[#7C5CFF] shadow-[0_0_12px_rgba(124,92,255,0.5)]" : "bg-zinc-700"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
      {label ? <span className="text-sm text-zinc-300">{checked ? t.toggleOn(label) : t.toggleOff(label)}</span> : null}
    </button>
  );
}

/** 列表搜索框（带清除按钮）。placeholder 不传时取词典默认值。 */
export function SearchInput({
  value, onChange, placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const t = getAdminSharedDict().shared;
  const displayPlaceholder = placeholder ?? t.searchPlaceholder;
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-500">{<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>}</span>
      <input
        type="search"
        value={value}
        placeholder={displayPlaceholder}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT} pr-8 pl-9`}
      />
      {value ? (
        <button
          type="button"
          aria-label={t.clearSearch}
          onClick={() => onChange("")}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          ×
        </button>
      ) : null}
    </div>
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
  const safePages = Math.max(pages, 1);
  const t = getAdminSharedDict().shared;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-zinc-400">
      <Btn kind="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{t.prevPage}
      </Btn>
      <span>
        {t.pageInfo(page, safePages, total)}
      </span>
      <Btn kind="ghost" disabled={page >= safePages} onClick={() => onPage(page + 1)}>
        {t.nextPage}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
      </Btn>
    </div>
  );
}

/**
 * 离开未保存提醒：dirty 时刷新/关闭页面前弹浏览器确认（beforeunload，行为不变）。
 * 另返回页内守卫：`guard(action)` 在 dirty 时先弹共享 ConfirmDialog 确认，
 * 确认后才执行 action（切 Tab、切平台/语言、点取消/放弃、关弹窗等页内操作用）；
 * `discardDialog` 元素须在页内渲染一次（如表单根部 `{discardDialog}`）。
 * 不用本 hook 的页不受影响；只读 dirty 的旧调用 `useDirtyGuard(dirty)` 保持可用。
 */
export function useDirtyGuard(dirty: boolean) {
  const [pending, setPending] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const guard = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setPending(() => action);
    },
    [dirty],
  );

  const t = getAdminSharedDict().shared;
  const discardDialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t.unsavedTitle}
      desc={t.unsavedDesc}
      confirmLabel={t.discardChanges}
      onConfirm={() => {
        const action = pending;
        setPending(null);
        action?.();
      }}
      onCancel={() => setPending(null)}
    />
  );

  return { guard, discardDialog };
}

/** 把对象数组下载为 CSV（UTF-8 BOM，Excel 可直接打开）。 */
export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>, headers: string[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = ["\uFEFF" + headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** 解析简单 CSV（逗号分隔、双引号转义）为对象数组；表头即字段名。 */
export function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else inQ = false;
        } else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === ",") {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
    out.push(cur);
    return out;
  };
  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = splitLine(line);
    return Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""]));
  });
}
