"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_MENU, hasPermission, type AdminMenuItem, type Role } from "@/lib/admin";
import {
  getAdminDict,
  resolveAdminLocale,
  setAdminLocale,
  type AdminDict,
  type AdminLocale,
} from "@/lib/admin-i18n";
import Logo from "@/components/Logo";
import { LUMINOUS_LOGO_ICON_URL } from "@/lib/brand-assets";

/**
 * V3.8 新增后台模块（F 组）：内容编辑、点击榜单、弹窗广告。
 * lib/admin.ts 不在 F 组所有权内，故在此合并，不改共享菜单定义。
 * 趣社区下架阶段 2（2026-12-05）：趣社区管理（/admin/community）与站内通知
 * （/admin/notifications）两页已随 A lane 删除，菜单项同步移除。
 */
const V38_MENU: AdminMenuItem[] = [
  { slug: "content", label: "内容编辑", href: "/admin/content", icon: "文", description: "全站文案、导航、排布、品牌主题", perm: "translations" },
  { slug: "games", label: "JB8 游戏", href: "/admin/games", icon: "游", description: "游戏管理、分类、供应商、上下架与展示配置", perm: "games" },
  { slug: "reviews", label: "评价审核", href: "/admin/reviews", icon: "评", description: "平台评价审核、官方回复、举报处理", perm: "platforms" },
  { slug: "display-overrides", label: "数据调整", href: "/admin/display-overrides", icon: "数", description: "平台展示数据手动改值与改回自动", perm: ["platforms", "communities"] },
  { slug: "leaderboard", label: "点击榜单", href: "/admin/leaderboard", icon: "榜", description: "榜单显示、数量、置顶/隐藏/排除" },
  { slug: "popup", label: "弹窗广告", href: "/admin/popup", icon: "弹", description: "一条弹窗广告，中央/右下角二选一", perm: "ads" },
  { slug: "platform-rewards", label: "奖励与平台内容", href: "/admin/platforms/rewards", icon: "奖", description: "奖励卡、FAQ、平台公告（按平台、按语言）", perm: "platforms" },
  { slug: "tags", label: "标签管理", href: "/admin/tags", icon: "标", description: "平台标签：九语言名称、打标与筛选", perm: "platforms" },
];
const FULL_MENU: AdminMenuItem[] = [...ADMIN_MENU.slice(0, 3), ...V38_MENU, ...ADMIN_MENU.slice(3)];

interface Me {
  id: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
  /** 超级管理员未绑定 MFA 时为 true：须先去设置页绑定。 */
  mfaSetupRequired?: boolean;
}

interface Notice {
  funSitesPending: number;
  auditRecent: Array<{ id: string; actor_email: string; action: string; entity: string; created_at: string }>;
}

/** 后台外壳：左侧主导航（可折叠）+ 顶部搜索/通知/管理员菜单 + 主内容区；H5 导航收进抽屉。 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const publicPage = pathname === "/admin/login" || pathname === "/admin/setup";
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!publicPage);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [noticeErr, setNoticeErr] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  // 后台语言（框架 + 菜单先行）：默认中文，偏好存 cookie。惰性初始化读
  // cookie（服务端渲染时 document 不存在，resolveAdminLocale 回退 zh）。
  const [adminLocale, setAdminLocaleState] = useState<AdminLocale>(() => resolveAdminLocale());
  const dict: AdminDict = getAdminDict(adminLocale);

  function switchLocale(next: AdminLocale) {
    setAdminLocale(next);
    setAdminLocaleState(next);
  }

  /** 菜单文案取词典（无译文回退菜单自带中文）。 */
  const menuText = useCallback(
    (item: AdminMenuItem): { label: string; description: string } => {
      const t = dict.menu[item.slug];
      return t ?? { label: item.label, description: item.description };
    },
    [dict],
  );

  useEffect(() => {
    if (publicPage) return;
    let alive = true;
    fetch("/api/admin/auth/me")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unauth"))))
      .then((b: { data: { user: Me; mfaSetupRequired?: boolean } }) => {
        if (alive) setMe({ ...b.data.user, mfaSetupRequired: b.data.mfaSetupRequired });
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

  useEffect(() => {
    if (publicPage || !me) return;
    fetch("/api/admin/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (b?.data) setNotice({ funSitesPending: b.data.funSitesPending ?? 0, auditRecent: b.data.auditRecent ?? [] });
        else setNoticeErr(true);
      })
      .catch(() => setNoticeErr(true));
  }, [publicPage, me]);

  // 超级管理员强制 MFA：未绑定时只允许留在设置页绑定（会话已建立，绑定
  // 入口才可达；已在设置页时不跳转，避免循环）。
  useEffect(() => {
    if (publicPage || !me?.mfaSetupRequired) return;
    if (pathname !== "/admin/settings") router.replace("/admin/settings");
  }, [me, pathname, publicPage, router]);

  // 导航变化时关闭抽屉与下拉（在导航点击处同步关闭，不用 effect 同步 setState）。
  function closeOverlays() {
    setDrawer(false);
    setShowSearch(false);
    setShowNotice(false);
    setShowAdmin(false);
  }

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  // 先按角色过滤（无权限的菜单不显示，analyst/editor 不再看到点进去才 403
  // 的入口；无 perm 的菜单读接口用裸 guard()，全体可见），再按搜索词过滤。
  // me 未加载前不过滤，避免闪烁。服务端 403 仍是最终防线。
  const roleMenu = useMemo(() => {
    if (!me) return FULL_MENU;
    return FULL_MENU.filter((m) => {
      if (!m.perm) return true;
      const perms = Array.isArray(m.perm) ? m.perm : [m.perm];
      return perms.some((p) => hasPermission(me.role as Role, p));
    });
  }, [me]);

  const filteredMenu = useMemo(() => {
    const q = query.trim();
    if (!q) return roleMenu;
    const lower = q.toLowerCase();
    return roleMenu.filter((m) => {
      const t = menuText(m);
      return (
        m.label.includes(q) ||
        m.description.includes(q) ||
        m.slug.includes(q) ||
        t.label.toLowerCase().includes(lower) ||
        t.description.toLowerCase().includes(lower)
      );
    });
  }, [query, roleMenu, menuText]);

  function goFirstMatch() {
    if (filteredMenu.length > 0) {
      closeOverlays();
      router.push(filteredMenu[0].href);
    }
  }

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  const navList = (inDrawer: boolean) => (
    <ul className="space-y-1">
      {filteredMenu.map((item) => {
        const active = isActive(item.href);
        const text = menuText(item);
        return (
          <li key={item.slug}>
            <Link
              href={item.href}
              title={collapsed && !inDrawer ? `${text.label} — ${text.description}` : undefined}
              onClick={closeOverlays}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-150 ${
                active
                  ? "bg-[#7C5CFF]/15 text-white shadow-[inset_2px_0_0_#7C5CFF]"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <span
                aria-hidden
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-all ${
                  active
                    ? "bg-[#7C5CFF] text-white shadow-[0_0_14px_rgba(124,92,255,0.55)]"
                    : "bg-white/[0.06] text-[#7cc4ff] group-hover:bg-white/10"
                }`}
              >
                {item.icon}
              </span>
              {collapsed && !inDrawer ? null : (
                <span className="min-w-0">
                  <span className="block leading-tight font-medium">{text.label}</span>
                  <span className="block truncate text-[11px] leading-tight text-zinc-500">
                    {text.description}
                  </span>
                </span>
              )}
              {active && !collapsed ? (
                <span aria-hidden className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#7cc4ff]" />
              ) : null}
            </Link>
            {/* 文章 CMS 为独立顶层菜单（2026-11-28 合并），趣站资讯不再设子标签 */}
          </li>
        );
      })}
      {filteredMenu.length === 0 ? (
        <li className="px-3 py-4 text-sm text-zinc-500">{dict.shell.noMatch(query)}</li>
      ) : null}
    </ul>
  );

  if (publicPage) {
    return <div className="min-h-screen bg-[#050914] text-zinc-100">{children}</div>;
  }

  const pending = notice?.funSitesPending ?? 0;

  return (
    <div className="flex min-h-screen bg-[#050914] text-zinc-100">
      {/* 桌面侧栏 */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-white/10 bg-[#0d1428] transition-all duration-200 md:flex ${
          collapsed ? "w-[76px]" : "w-60"
        }`}
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
          <Logo size={36} showWordmark={false} logoUrl={LUMINOUS_LOGO_ICON_URL} />
          {collapsed ? null : (
            <Link href="/" className="min-w-0">
              <span className="block text-base leading-tight font-bold tracking-tight text-white">
                JB8.ai <span className="text-sm font-medium text-[#7cc4ff]">{adminLocale === "en" ? "Admin" : "后台"}</span>
              </span>
              <span className="block truncate text-[11px] text-zinc-500">{dict.shell.adminSubtitle}</span>
            </Link>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={dict.shell.navLabel}>
          {navList(false)}
        </nav>
        <div className="border-t border-white/10 px-3 py-3">
          <button
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? dict.shell.expandNav : dict.shell.collapseNav}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-2 py-2 text-xs text-zinc-300 hover:bg-white/5"
          >
            {collapsed ? "›" : `‹ ${dict.shell.collapseNav}`}
          </button>
          {collapsed ? null : me ? (
            <div className="mt-3 px-1 text-xs text-zinc-500">
              <p className="truncate font-medium text-zinc-300">{me.display_name || me.email}</p>
              <p className="truncate">{me.email}</p>
              <p className="mt-0.5">{dict.shell.role}：{dict.roles[me.role] ?? me.role}</p>
            </div>
          ) : (
            <p className="mt-3 px-1 text-xs text-zinc-500">{dict.shell.adminTitle}</p>
          )}
        </div>
      </aside>

      {/* H5 抽屉导航 */}
      {drawer ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={dict.shell.navLabel}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeOverlays} />
          <div className="absolute top-0 left-0 flex h-full w-72 flex-col bg-[#0d1428] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <span className="flex items-center gap-2">
                <Logo size={30} showWordmark={false} logoUrl={LUMINOUS_LOGO_ICON_URL} />
                <span className="font-bold text-white">{dict.shell.adminTitle}</span>
              </span>
              <button
                onClick={closeOverlays}
                aria-label={dict.shell.closeNav}
                className="rounded-lg px-2.5 py-1 text-lg text-zinc-300 hover:bg-white/10"
              >
                ×
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={dict.shell.navLabelMobile}>
              {navList(true)}
            </nav>
            <div className="border-t border-white/10 px-4 py-3 text-xs text-zinc-500">
              {me ? `${me.display_name || me.email} · ${dict.roles[me.role] ?? me.role}` : dict.shell.adminTitle}
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 顶部栏：全局搜索 / 通知 / 管理员菜单 */}
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-white/10 bg-[#0d1428]/90 px-4 py-3 backdrop-blur md:px-5">
          <button
            onClick={() => setDrawer(true)}
            aria-label={dict.shell.openNav}
            className="rounded-xl border border-white/10 px-3 py-1.5 text-lg text-zinc-200 hover:bg-white/5 md:hidden"
          >
            {<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><line x1="4" x2="20" y1="6" y2="6" /><line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="18" y2="18" /></svg>}
          </button>
          <div className="relative min-w-0 flex-1 md:max-w-md">
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-500">
              {<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>}
            </span>
            <input
              ref={searchRef}
              value={query}
              placeholder={dict.shell.searchPlaceholder}
              aria-label={dict.shell.searchPlaceholder}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSearch(true);
              }}
              onFocus={() => setShowSearch(true)}
              onBlur={() => setTimeout(() => setShowSearch(false), 150)}
              onKeyDown={(e) => {
                if (e.key === "Enter") goFirstMatch();
                if (e.key === "Escape") {
                  setQuery("");
                  setShowSearch(false);
                }
              }}
              className="w-full rounded-xl border border-white/10 bg-[#050914] py-2 pr-3 pl-9 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/30"
            />
            {showSearch && query.trim() ? (
              <div className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-white/10 bg-[#0d1428] shadow-2xl">
                {filteredMenu.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-zinc-500">{dict.shell.noMatch(query)}</p>
                ) : (
                  filteredMenu.map((m) => {
                    const text = menuText(m);
                    return (
                      <Link
                        key={m.slug}
                        href={m.href}
                        onClick={() => {
                          setQuery("");
                          setShowSearch(false);
                        }}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-zinc-200 hover:bg-[#7C5CFF]/15"
                      >
                        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.06] text-[11px] font-bold text-[#7cc4ff]">
                          {m.icon}
                        </span>
                        {text.label}
                        <span className="truncate text-xs text-zinc-500">{text.description}</span>
                      </Link>
                    );
                  })
                )}
              </div>
            ) : null}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* 语言切换（后台双语框架）：中文 / EN，只切外壳与菜单，页面内文案后续 lane 迁移。 */}
            <button
              onClick={() => switchLocale(adminLocale === "en" ? "zh" : "en")}
              aria-label={dict.shell.language}
              title={dict.shell.language}
              className="rounded-xl border border-white/10 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-white/5"
            >
              {adminLocale === "en" ? "中文" : "EN"}
            </button>
            {/* 通知：待审趣站 + 最新审计动态（真实 D1 数据） */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotice((v) => !v);
                  setShowAdmin(false);
                }}
                aria-label={`${dict.shell.notifications}${pending > 0 ? `，${pending} 条待审` : ""}`}
                aria-expanded={showNotice}
                className="relative rounded-xl border border-white/10 px-3 py-2 text-sm text-zinc-200 hover:bg-white/5"
              >
                🔔
                {pending > 0 ? (
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e8b64c] px-1 text-[11px] font-bold text-[#050914]">
                    {pending}
                  </span>
                ) : null}
              </button>
              {showNotice ? (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1428] shadow-2xl">
                  <p className="border-b border-white/10 px-4 py-2.5 text-sm font-semibold text-white">{dict.shell.notifications}</p>
                  {notice ? (
                    <div className="max-h-80 overflow-y-auto py-1 text-sm">
                      <Link
                        href="/admin/sites?tab=fun"
                        onClick={() => setShowNotice(false)}
                        className="block px-4 py-2.5 hover:bg-white/5"
                      >
                        <span className="text-zinc-200">
                          {dict.shell.pendingFunSitesPrefix}<b className="text-[#e8b64c]">{pending}</b>{dict.shell.pendingFunSitesSuffix}
                        </span>
                        <span className="block text-xs text-zinc-500">{dict.shell.pendingFunSitesSource}</span>
                      </Link>
                      {notice.auditRecent.slice(0, 5).map((a) => (
                        <div key={a.id} className="border-t border-white/5 px-4 py-2.5">
                          <p className="text-zinc-200">
                            {a.action} · {a.entity}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {a.actor_email} · {a.created_at.slice(0, 19).replace("T", " ")}
                          </p>
                        </div>
                      ))}
                      {notice.auditRecent.length === 0 ? (
                        <p className="px-4 py-2.5 text-xs text-zinc-500">{dict.shell.noAuditRecords}</p>
                      ) : null}
                    </div>
                  ) : noticeErr ? (
                    <p role="alert" className="px-4 py-2.5 text-xs text-red-300">{dict.shell.noticeLoadFailed}</p>
                  ) : (
                    <p className="px-4 py-2.5 text-xs text-zinc-500">{dict.shell.loadingNotice}</p>
                  )}
                </div>
              ) : null}
            </div>

            {/* 管理员菜单 */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowAdmin((v) => !v);
                  setShowNotice(false);
                }}
                aria-label={dict.shell.adminMenu}
                aria-expanded={showAdmin}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#7C5CFF]/10 px-3 py-2 text-sm text-zinc-100 hover:bg-[#7C5CFF]/20"
              >
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-[#7C5CFF] text-xs font-bold text-white">
                  {(me?.display_name || me?.email || "管")?.slice(0, 1)}
                </span>
                <span className="hidden max-w-32 truncate sm:block">{me?.display_name || me?.email || "管理员"}</span>
                <span aria-hidden className="text-zinc-500"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
              </button>
              {showAdmin ? (
                <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1428] shadow-2xl">
                  <div className="border-b border-white/10 px-4 py-3">
                    <p className="truncate text-sm font-medium text-white">{me?.display_name || me?.email}</p>
                    <p className="truncate text-xs text-zinc-500">{me?.email}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{dict.shell.role}：{me ? (dict.roles[me.role] ?? me.role) : "—"}</p>
                  </div>
                  <div className="py-1 text-sm">
                    <Link href="/" className="block px-4 py-2.5 text-zinc-200 hover:bg-white/5">
                      {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{dict.shell.backToSite}
                    </Link>
                    <Link href="/admin/audit" className="block px-4 py-2.5 text-zinc-200 hover:bg-white/5">
                      {dict.shell.viewAuditLog}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
                    </Link>
                    <button onClick={logout} className="block w-full px-4 py-2.5 text-left text-red-300 hover:bg-white/5">
                      {dict.shell.logout}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
          {checking ? (
            <div className="space-y-4" aria-label={dict.shell.checking}>
              <div className="h-8 w-48 animate-pulse rounded-xl bg-white/[0.06]" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/[0.06]" />
                ))}
              </div>
            </div>
          ) : (
            children
          )}
        </main>
        <footer className="border-t border-white/5 px-5 py-3 text-center text-xs text-zinc-600">
          {dict.shell.footer}
        </footer>
      </div>
    </div>
  );
}
