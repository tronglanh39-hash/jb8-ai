import Link from "next/link";
import { ADMIN_MENU } from "@/lib/admin";

/**
 * 后台布局：左侧一级菜单 + 顶部栏。
 * 演示后台：不做真实鉴权。生产必须接 Supabase Auth + RLS，
 * 见 docs/ADMIN_INIT.md；未登录用户不得进入 /admin。
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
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
            {ADMIN_MENU.map((item) => (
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
          演示后台 · 未接真实鉴权
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-zinc-800 bg-[#0d1428] px-5 py-3">
          <div>
            <h1 className="text-base font-semibold">JB8.ai 后台 / 管理员演示</h1>
            <p className="text-xs text-zinc-400">后台动态管理：接 Supabase 后替换为 API 数据</p>
          </div>
          <Link
            href="/"
            className="shrink-0 rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800"
          >
            ← 返回前台
          </Link>
        </header>

        <div className="border-b border-amber-500/40 bg-amber-500/10 px-5 py-2.5 text-sm text-amber-200">
          演示后台：生产需接 Supabase Auth + RLS，见 docs/ADMIN_INIT.md。当前不做真实鉴权，任何人可打开本页，不得用于生产。
        </div>

        {/* 移动端菜单：横向滚动的一级菜单 */}
        <nav className="overflow-x-auto border-b border-zinc-800 bg-[#0d1428] px-3 py-2 md:hidden">
          <ul className="flex gap-2">
            {ADMIN_MENU.map((item) => (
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

        <main className="flex-1 px-5 py-6">{children}</main>
      </div>
    </div>
  );
}
