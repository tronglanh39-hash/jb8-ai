import Link from "next/link";

import { ERROR_STRINGS } from "@/lib/error-strings";

// 根级 404 页（V3.8 新增）：无语言前缀的未知路径由此页承接，
// “返回首页”走根路径语言自适应重定向（Cookie 优先，其次浏览器语言）。
// 本地化（A 组，V3.8 修复）：根级没有语言上下文，旧实现写死中文；
// 现用英文（本站无语言偏好时的默认语言，见 lib/i18n.ts resolveLocale）。
const s = ERROR_STRINGS.en;

export default function RootNotFound() {
  return (
    <div className="mx-auto flex min-h-screen w-full flex-col items-center justify-center bg-[#050914] px-4 py-16 text-center text-slate-100 sm:px-6">
      <p className="text-5xl font-bold">404</p>
      <h1 className="mt-4 text-2xl font-bold">{s.notFoundTitle}</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-400">
        {s.notFoundBody}
      </p>
      <Link href="/" className="btn-primary mt-6 inline-flex">
        {s.backHome}
      </Link>
    </div>
  );
}
