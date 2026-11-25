"use client";

import { useEffect } from "react";

// 把当前语言同步到 <html> 的 lang / dir（ar 时 dir="rtl"）。
// 说明：App Router 只允许根布局渲染 <html>，根布局 app/layout.tsx
// 不在本次整改所有权内、且拿不到 locale 参数，因此语言布局用本组件
// 在客户端同步 documentElement；SSR 首屏的 dir 由 [locale]/layout 的
// 外层 div 携带（CSS 的 [dir="rtl"] 选择器同时匹配 html 与该 div），
// 首屏 RTL 排版不依赖本组件执行、无闪烁。
export default function DocumentLocale({ locale }: { locale: string }) {
  useEffect(() => {
    const el = document.documentElement;
    el.lang = locale;
    el.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  return null;
}
