import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import AdminShell from "./AdminShell";
import { geistSans, geistMono } from "@/lib/fonts";
import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n";
import "../globals.css";

// 后台根布局（2026-12-02 lang 修复）：顶层 app/layout.tsx 删除后，
// /admin 分支自带根布局（多根布局，Next 官方模式），直接渲染 <html>。
// 后台无 URL 语言段，lang 沿用旧根布局口径：手动选择 Cookie
//（jb8-locale）> 浏览器语言（Accept-Language）> en。
export const metadata: Metadata = {
  title: "JB8.ai 全球 Web3 综合门户",
  description:
    "JB8.ai — 全球 Web3 综合门户：CEX、DEX 与 Crypto Casino 平台导航、多链区块链浏览器、趣站分享与资讯，覆盖十种语言。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
