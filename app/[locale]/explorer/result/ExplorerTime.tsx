"use client";

import { useSyncExternalStore } from "react";

// P1 L-3（explorer 部分）：浏览器时间显示时区切换（默认 UTC）。
// 服务端始终渲染 UTC（确定性、无 hydration 偏差）；客户端通过
// useSyncExternalStore 同步 localStorage（jb8-explorer-timezone，
// "utc" | "local"）与 jb8-explorer-tz 事件，本页全部 <ExplorerTime>
// 与切换器共用同一外部状态。时间格式与旧 formatDateTime 一致
// （本地语言 + 年月日时分秒），仅追加时区名（UTC / GMT+8 等），
// 便于核对两种显示是否一致。

export type ExplorerTz = "utc" | "local";

const STORAGE_KEY = "jb8-explorer-timezone";
export const EXPLORER_TZ_EVENT = "jb8-explorer-tz";

export function getStoredTz(): ExplorerTz {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "local" ? "local" : "utc";
  } catch {
    return "utc";
  }
}

function subscribeTz(onChange: () => void): () => void {
  window.addEventListener(EXPLORER_TZ_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EXPLORER_TZ_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getTzSnapshot(): ExplorerTz {
  return getStoredTz();
}

function getTzServerSnapshot(): ExplorerTz {
  return "utc";
}

/** 当前时区（外部存储同步；服务端恒为 utc）。 */
export function useExplorerTz(): ExplorerTz {
  return useSyncExternalStore(subscribeTz, getTzSnapshot, getTzServerSnapshot);
}

function formatWithTz(value: string | number, locale: string, tz: ExplorerTz): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    timeZone: tz === "utc" ? "UTC" : undefined,
    timeZoneName: "short",
  }).format(date);
}

export default function ExplorerTime({
  value,
  locale,
}: {
  value: string | number;
  locale: string;
}) {
  const tz = useExplorerTz();
  const iso = typeof value === "number" ? new Date(value).toISOString() : value;
  return <time dateTime={iso}>{formatWithTz(value, locale, tz)}</time>;
}

export function TimezoneToggle({
  timezoneLabel,
  utcLabel,
  localLabel,
}: {
  timezoneLabel: string;
  utcLabel: string;
  localLabel: string;
}) {
  const tz = useExplorerTz();
  function pick(next: ExplorerTz) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 隐私模式等场景下记不住选择也不阻塞切换。
    }
    window.dispatchEvent(new CustomEvent(EXPLORER_TZ_EVENT, { detail: next }));
  }
  const btn = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs transition ${
      active ? "bg-violet-500/90 text-white" : "text-slate-300 hover:bg-white/5"
    }`;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 p-0.5" role="group" aria-label={timezoneLabel}>
      <span className="px-2 text-xs text-slate-400">{timezoneLabel}</span>
      <button type="button" onClick={() => pick("utc")} aria-pressed={tz === "utc"} className={btn(tz === "utc")}>
        {utcLabel}
      </button>
      <button type="button" onClick={() => pick("local")} aria-pressed={tz === "local"} className={btn(tz === "local")}>
        {localLabel}
      </button>
    </span>
  );
}
