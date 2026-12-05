"use client";

import { useEffect } from "react";

// 把当前语言同步到 <html> 的 lang / dir（ar 时 dir="rtl"）。
// 说明：2026-12-02 起 [locale]/layout 即根布局，SSR 首屏的 <html>
// lang/dir 已由路由参数直接输出；本组件保留作客户端切换语言时的
// 同步（双保险）。首屏 RTL 排版不依赖本组件执行、无闪烁。
export default function DocumentLocale({ locale }: { locale: string }) {
  useEffect(() => {
    const el = document.documentElement;
    el.lang = locale;
    el.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  return null;
}
