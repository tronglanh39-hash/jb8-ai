import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n";

const geistSans = Geist({
  variable: "--font-geist-sans",
  // 2026-11-30 俄语轮：加 cyrillic 子集，俄语不再只靠系统字体回退。
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "JB8.ai 全球 Web3 综合门户",
  description:
    "JB8.ai — 全球 Web3 综合门户：CEX、DEX 与 Crypto Casino 平台导航、多链区块链浏览器、趣站分享与资讯，覆盖十种语言。",
};

// AD-A（2026-11-30，定稿 §6.4）：viewport-fit=cover 是 env(safe-area-*)
// 生效的前提；interactive-widget=resizes-content 让 Android 键盘弹出时
// 布局视口随之收缩（iOS 用 FloatingAdClient 的 visualViewport 回退）。
// 不设 maximumScale / userScalable=no（无障碍：不禁用用户缩放）。
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // P1 遗留 4：<html lang> 不再写死 zh-CN。根布局拿不到 [locale] 路由
  // 参数（App Router 只允许根布局渲染 <html>），故按以下优先级推断：
  // 手动选择 Cookie（jb8-locale）> 浏览器语言（Accept-Language）> en。
  // 注意：URL 首段不参与判定。AD-7（2026-11-30）曾用 proxy.ts 把 URL
  // 首段置为最高优先级，但任何中间件文件都会让 OpenNext 1.20.18 的
  // 转换层在带 Cookie 请求时崩溃（cookie.default.parse 未定义），致使
  // 第二次 staging 部署 ab5b3674 上全部已登录 /api/* 500，故 proxy.ts
  // 已删除、永不再建；URL 语言由 [locale]/layout 的外层 div（SSR 首屏
  // 即生效）与 DocumentLocale（挂载后同步 <html>）承担。
  const cookieStore = await cookies();
  const headerStore = await headers();
  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerStore.get("accept-language"),
  );
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen overflow-x-hidden bg-[#050914] text-slate-100">
        {children}
      </body>
    </html>
  );
}
