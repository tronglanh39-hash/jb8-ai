import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "./lib/auth";

/**
 * 后台登录门禁（2026-12-10 admin-flash-fix）：
 * 未登录直接访问 /admin 时，旧流程先在服务端渲染出完整后台外壳
 * （侧栏 + “管理员”菜单 + Loading 占位），数秒后客户端 /me 检查
 * 才跳登录页——未登录闪现后台结构。
 *
 * 本文件在渲染前拦截：无会话 Cookie 的 /admin* 请求由服务端直接
 * 307 到 /admin/login，不返回任何外壳 HTML。公开页 /admin/login 与
 * /admin/setup 不拦截（登录/建号入口）。
 *
 * 按 Next 官方鉴权指南，Proxy 只做乐观检查（读 Cookie，不查库）：
 * Proxy 也会在预取请求上跑，DB 检查会放大读量。完整会话校验仍在
 * 后台 API guard（lib/auth requireAdmin）与 AdminShell 的 /me 检查
 * 里做——持过期/伪造 Cookie 者仍会被客户端检查踢回登录页（残留
 * 极窄场景：仅过期 Cookie 持有者仍可能短暂看到外壳）。
 */

const PUBLIC_ADMIN_PATHS = new Set(["/admin/login", "/admin/setup"]);

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_ADMIN_PATHS.has(pathname)) return NextResponse.next();
  if (!req.cookies.get(SESSION_COOKIE)?.value) {
    return NextResponse.redirect(new URL("/admin/login", req.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
