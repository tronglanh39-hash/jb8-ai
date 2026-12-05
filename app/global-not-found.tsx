import type { Metadata } from "next";
import Link from "next/link";

import { ERROR_STRINGS } from "@/lib/error-strings";
import { geistSans, geistMono } from "@/lib/fonts";
import "./globals.css";

// 全局 404 页（2026-12-02 lang 修复：顶层 app/layout.tsx 删除、多根
// 布局后，旧根级 app/not-found.tsx 无根布局可依，改按 Next 官方模式
// 用 global-not-found（需 next.config.ts 开 experimental.globalNotFound）。
// 本文件绕过正常渲染，必须自带完整 <html>/<body>、全局样式与字体。
// 无语言前缀的未知路径由此页承接，“返回首页”走根路径语言自适应重定向
//（Cookie 优先，其次浏览器语言）。
// 本地化（A 组，V3.8 修复）：根级没有语言上下文，旧实现写死中文；
// 现用英文（本站无语言偏好时的默认语言，见 lib/i18n.ts resolveLocale）。
const s = ERROR_STRINGS.en;

export const metadata: Metadata = {
  title: "404 - Page Not Found",
  description: s.notFoundBody,
};

export default function GlobalNotFound() {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen overflow-x-hidden bg-[#050914] text-slate-100">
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
      </body>
    </html>
  );
}
