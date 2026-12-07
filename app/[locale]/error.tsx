"use client";

import { useParams } from "next/navigation";

import { getErrorStrings } from "@/lib/error-strings";

// 语言路由错误页（V3.8）：错误提示 + 重试按钮。
// 本地化（A 组，V3.8 修复）：旧实现写死中文 + 英文小字；现按 URL 语言
// 取 lib/error-strings.ts 的文案（与 locales/*.json 的 `error` 组同值，
// 见该文件注释与 tests/a-group-i18n.test.ts 的一致性断言）。
export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams();
  const s = getErrorStrings(
    typeof params?.locale === "string" ? params.locale : null,
  );
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-16 text-center sm:px-6">
      <p className="text-5xl" aria-hidden="true">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block"><path d="M21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>
      </p>
      <h1 className="mt-4 text-2xl font-bold text-slate-100">{s.title}</h1>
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
