"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ADMIN_MENU } from "@/lib/admin";

/** 角色权限（与 lib/auth.ts ROLE_PERMISSIONS 对应，前端仅用于菜单隐藏；服务端仍逐接口校验）。 */
const ROLE_PERMS: Record<string, string[]> = {
  super_admin: ["*"],
  operator: ["platforms", "fun_sites", "ads", "communities", "articles", "translations", "chains", "settings", "audit:read", "dashboard"],
  ad_operator: ["ads", "affiliate", "dashboard"],
  editor: ["fun_sites", "articles", "translations", "dashboard"],
  analyst: ["dashboard"],
};

const MENU_PERM: Record<string, string> = {
  overview: "dashboard",
  users: "dashboard",
  platforms: "platforms",
  communities: "communities",
  sites: "fun_sites",
  ads: "ads",
  affiliate: "affiliate",
  chains: "chains",
  seo: "translations",
  audit: "audit:read",
  settings: "settings",
};

function canSee(role: string, slug: string): boolean {
  if (slug === "users") return role === "super_admin" || role === "operator";
  const perms = ROLE_PERMS[role] ?? [];
  if (perms.includes("*")) return true;
  return perms.includes(MENU_PERM[slug] ?? "");
}

interface Me {
  id: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const publicPage = pathname === "/admin/login" || pathname === "/admin/setup";
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!publicPage);

  useEffect(() => {
    if (publicPage) return;
    let alive = true;
    fetch("/api/admin/auth/me")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unauth"))))
      .then((b: { data: { user: Me } }) => {
        if (alive) setMe(b.data.user);
      })
      .catch(() => {
        if (alive) router.replace("/admin/login");
      })
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [pathname, publicPage, router]);

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  const menu = me ? ADMIN_MENU.filter((item) => canSee(me.role, item.slug)) : ADMIN_MENU;

  return (
    <div className="flex min-h-screen bg-[#0a0f1e] text-zinc-100">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-800 bg-[#0d1428] md:flex">
        <div className="border-b border-zinc-800 px-5 py-4">
          <Link href="/" className="text-lg font-bold tracking-tight">
            JB8.ai <span className="text-sm font-normal text-sky-400">后台</span>
          </Link>
          <p className="mt-1 text-xs text-zinc-400">全球 Web3 综合门户 · 管理端</p>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {menu.map((item) => (
              <li key={item.slug}>
                <Link
                  href={item.href}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-white"
                >
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-800 text-xs font-bold text-sky-300"
                  >
                    {item.icon}
                  </span>
                  <span>
                    <span className="block leading-tight">{item.label}</span>
                    <span className="block text-[11px] leading-tight text-zinc-500">
                      {item.description}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-zinc-800 px-5 py-3 text-xs text-zinc-500">
          {me ? (
            <>
              <p className="truncate text-zinc-300">{me.display_name || me.email}</p>
              <p className="truncate">{me.email}</p>
              <p>角色：{me.role}</p>
              <button onClick={logout} className="mt-2 rounded-lg border border-zinc-700 px-2 py-1 text-zinc-200 hover:bg-zinc-800">
                退出登录
              </button>
            </>
          ) : (
            "JB8.ai 管理后台"
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-zinc-800 bg-[#0d1428] px-5 py-3">
          <div>
            <h1 className="text-base font-semibold">JB8.ai 后台</h1>
            <p className="text-xs text-zinc-400">数据来自 D1，全部写操作记审计日志</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {me ? (
              <button
                onClick={logout}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 md:hidden"
              >
                退出
              </button>
            ) : null}
            <Link
              href="/"
              className="shrink-0 rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800"
            >
              ← 返回前台
            </Link>
          </div>
        </header>

        <nav className="overflow-x-auto border-b border-zinc-800 bg-[#0d1428] px-3 py-2 md:hidden">
          <ul className="flex gap-2">
            {menu.map((item) => (
              <li key={item.slug} className="shrink-0">
                <Link
                  href={item.href}
                  className="block rounded-lg bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <main className="flex-1 px-5 py-6">
          {checking && !publicPage ? (
            <p className="text-sm text-zinc-400">正在验证登录状态…</p>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
