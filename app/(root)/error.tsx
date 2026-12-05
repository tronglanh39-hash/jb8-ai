"use client";

import { ERROR_STRINGS } from "@/lib/error-strings";

// 根级错误页（V3.8 新增）：捕获根布局/根路径重定向之外的错误。
// 本地化（A 组，V3.8 修复）：根级没有语言上下文，旧实现写死中文；
// 现用英文（本站无语言偏好时的默认语言，见 lib/i18n.ts resolveLocale）。
const s = ERROR_STRINGS.en;

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-screen w-full flex-col items-center justify-center bg-[#050914] px-4 py-16 text-center text-slate-100 sm:px-6">
      <p className="text-5xl" aria-hidden="true">
        ⚠
      </p>
      <h1 className="mt-4 text-2xl font-bold">{s.title}</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-400">
        {s.body}
      </p>
      {error?.digest ? (
        <p className="mt-2 text-xs text-slate-500">
          {s.digest}
          {error.digest}
        </p>
      ) : null}
      <button type="button" onClick={() => reset()} className="btn-primary mt-6">
        {s.retry}
      </button>
    </div>
  );
}
