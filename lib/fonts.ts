import { Geist, Geist_Mono } from "next/font/google";

// 共享字体（2026-12-02 lang 修复：根布局按 [locale] 拆为多根布局后，
// [locale] / admin / (root) 三个根布局与 global-not-found 各需 Geist
// 变量；抽到一处，避免四份重复定义。globals.css 用 --font-geist-sans /
// --font-geist-mono 作 body 字体，见 app/globals.css:31-32,82。
export const geistSans = Geist({
  variable: "--font-geist-sans",
  // 2026-11-30 俄语轮：加 cyrillic 子集，俄语不再只靠系统字体回退。
  subsets: ["latin", "cyrillic"],
});

export const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
});
