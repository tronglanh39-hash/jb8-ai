import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Next.js 16：middleware 已废弃并改名为 proxy，本文件即为该约定。
// 只做 locale 校验与根路径重定向，不做鉴权、不读共享模块。
// 与 app/page.tsx 的 redirect("/zh-CN") 二选一时以 proxy 为准，
// app/page.tsx 仅作兜底（proxy 未生效时仍能跳转）。
export const LOCALES = [
  "zh-CN",
  "en",
  "ja",
  "ko",
  "zh-TW",
  "th",
  "es",
  "fr",
  "vi",
] as const;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // RSC 数据请求（/_next/data/*）即使被 matcher 排除也会经过 proxy，
  // 必须放行，否则客户端路由会被误重定向。
  if (pathname.startsWith("/_next/")) {
    return NextResponse.next();
  }

  // public/ 下的静态资源（/platforms/*.svg、/brand/*.svg 等带扩展名的路径）
  // 必须放行，否则会被误重定向到 /zh-CN/... 导致 404。
  if (/\.[a-z0-9]+$/i.test(pathname)) {
    return NextResponse.next();
  }

  // 根路径 -> 默认语言站。
  if (pathname === "/") {
    return NextResponse.redirect(new URL("/zh-CN", request.url));
  }

  // 首段不是 9 种语言之一时，补上默认语言前缀并保留其余路径。
  const first = pathname.split("/")[1];
  if (first && !(LOCALES as readonly string[]).includes(first)) {
    return NextResponse.redirect(new URL(`/zh-CN${pathname}`, request.url));
  }

  return NextResponse.next();
}

export const config = {
  // 排除 API、后台、静态资源与元数据文件。
  matcher: [
    "/((?!api|admin|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
