"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import Avatar from "@/components/Avatar";
import FlagIcon from "@/components/FlagIcon";
import NotificationBell from "@/components/NotificationBell";
import { parseMeResponse, type HeaderUser } from "@/lib/header-auth";
import { LANGUAGES, LOCALE_COOKIE, replaceLocaleInPath, type Locale } from "@/lib/i18n";
import type { NavItem } from "@/lib/site-config";

// 顶部导航（V3.8 P0-1 + P0-5，见 docs/ULTIMATE_RECTIFICATION_PLAN_V3.8.md §5 / V3.7 §2）。
//  - 最终 3 项（首页 Home / JB8 游戏 JB8 Games / Web3 App），由 D1 nav_items
//    驱动（layout 服务端取数后经 navItems 传入）；D1 不可用时回退内置 3 项。
//  - 单语导航（AD-6，2026-11-30）：除“Web3 App”外只显示当前语言，不再叠加英文小字；
//    当前项底线高亮，不用胶囊描边。
//  - 单行头：56px（md 起 64px）、sticky，滚动加阴影与背景模糊；H5 单行 + 折叠菜单。
//  - 语言切换（P1 L-4）：带语言名的下拉——按钮显示当前语言国旗 + 自称，
//    点开为逐行列表（国旗 + 自称 + 当前项 ✓），不再是只有国旗的九宫格；
//    语言清单唯一来源是 lib/i18n.ts LANGUAGES（加一语言即可扩展，
//    俄语 ru 另轮接入时只改该配置 + 词典 + 国旗文件）；
//    切换保留当前路径与查询串（lib/i18n.ts replaceLocaleInPath），
//    详情页/文章页/分类页切换语言后仍在原页，不跳回首页。
//  - 无障碍文案全部走词典（nav.menuOpen/menuClose/switchLanguage），
//    不再写死中文；登录按钮为克制样式（深色底 + 细边框 + 小尺寸）。

// 语言清单唯一来源：lib/i18n.ts LANGUAGES；此处再导出供旧调用方复用。
export { LANGUAGES };

type Dict = Record<string, unknown>;

function t(dict: Dict | undefined, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

function navHref(locale: string, href: string): string {
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}

/** 记住手动语言选择：localStorage + Cookie（服务端根路径重定向读取）。 */
function persistLocaleChoice(next: string): void {
  try {
    window.localStorage.setItem(LOCALE_COOKIE, next);
    document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // 隐私模式等场景下记不住选择也不阻塞切换。
  }
}

export default function Header({
  locale,
  dict,
  navItems,
  /** 自定义 Logo 地址（后台品牌主题）：非空时 Logo 用图片替代动态星轨。 */
  logoUrl = null,
  /** 语言切换器展示的语言（后台 language_settings.enabled_locales）；未传时全开。 */
  enabledLocales,
}: {
  locale: string;
  dict?: Dict;
  navItems?: NavItem[];
  logoUrl?: string | null;
  enabledLocales?: readonly string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  // 顶栏会话状态（社区会话 jb8-user，与管理端 jb8_admin_session 完全分开）：
  // 挂载时读一次 GET /api/auth/me，与 NotificationBell 的客户端 fetch
  // 模式一致；layout 不读 cookies()，否则全站布局强制动态、丢 60s 缓存。
  // 未登录 / 401 / 失败一律当未登录，仍显示"登录"。登录与退出都整页
  // reload，Header 重新挂载时再读，不需要跨组件状态同步。
  const [me, setMe] = useState<HeaderUser | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive) setMe(parseMeResponse(j));
      })
      .catch(() => {
        // 未登录或网络失败都当未登录处理，不阻塞顶栏。
      });
    return () => {
      alive = false;
    };
  }, []);
  const langRef = useRef<HTMLDivElement>(null);
  // 切换器只列启用的语言；当前语言即使被停用也保留（用户已保存的手动选择）。
  const visibleLanguages = enabledLocales
    ? LANGUAGES.filter((lang) => enabledLocales.includes(lang.code) || lang.code === locale)
    : LANGUAGES;

  // 滚动加阴影 / 背景加深。
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // 语言宫格：点外部或按 Escape 关闭。
  useEffect(() => {
    if (!langOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLangOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen]);

  // 导航 3 项全部走 D1 nav_items（首页 / JB8 游戏 / Web3 App；
  // 2026-12-05 趣社区下架：community 行改 JB8 游戏、explorer 行删；
  // P1 E-7 的硬编码追加已拆除）。
  // 后台导航编辑可见可改；桌面与移动端共用本数组。
  const nav = (navItems ?? []).map((item) => ({
    ...item,
    href: navHref(locale, item.href),
  }));

  function isActive(item: { id: string; href: string }): boolean {
    const path = pathname ?? "";
    if (item.id === "home") return path === item.href;
    return path === item.href || path.startsWith(`${item.href}/`);
  }

  function changeLocale(next: string) {
    if (next === locale) {
      setLangOpen(false);
      return;
    }
    try {
      persistLocaleChoice(next);
    } catch {
      // 隐私模式等场景下记不住选择也不阻塞切换。
    }
    setLangOpen(false);
    // 保留当前路径其余部分，只替换首段 locale；同时保留查询串
    //（如分类页 ?sort=latest&q=…），切换语言与返回时排序/搜索不丢失。
    const nextPath = replaceLocaleInPath(pathname ?? `/${locale}`, next);
    const search = typeof window !== "undefined" ? window.location.search : "";
    router.push(`${nextPath}${search}`);
  }

  const currentLang =
    LANGUAGES.find((lang) => lang.code === locale) ?? LANGUAGES[0];

  const menuOpenLabel = t(dict, "nav.menuOpen", "Open menu");
  const menuCloseLabel = t(dict, "nav.menuClose", "Close menu");
  const switchLanguageLabel = t(dict, "nav.switchLanguage", "Switch language");

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b border-white/10 backdrop-blur transition-shadow ${
        scrolled
          ? "bg-[#050914]/95 shadow-[0_4px_24px_rgb(0_0_0/0.45)]"
          : "bg-[#050914]/90"
      }`}
    >
      <div className="mx-auto flex h-14 w-full max-w-7xl min-w-0 items-center gap-2 px-4 sm:gap-4 sm:px-6 md:h-16">
        <Link
          href={`/${locale}`}
          className="flex shrink-0 items-center"
          aria-label="JB8.ai"
        >
          <Logo size={40} logoUrl={logoUrl} />
        </Link>

        {/* PC 导航：单行单语（AD-6：除“Web3 App”外只显示当前语言），当前项底部指示线 + 加亮文字 */}
        <nav
          aria-label={t(dict, "nav.main", "Main navigation")}
          className="hidden min-w-0 flex-1 items-center gap-1 whitespace-nowrap md:flex"
        >
          {nav.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex shrink-0 items-center justify-center rounded-md px-3 py-1 leading-tight transition hover:bg-white/5 hover:text-white ${
                  active ? "font-semibold text-white" : "text-slate-300"
                }`}
              >
                <span className="text-sm">{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#7cc4ff]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ms-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {/* 语言切换（P1 L-4）：当前语言国旗 + 自称按钮，下拉为逐行列表 */}
          <div ref={langRef} className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((open) => !open)}
              aria-haspopup="true"
              aria-expanded={langOpen}
              aria-label={`${switchLanguageLabel}: ${currentLang.label}`}
              title={currentLang.label}
              className={`flex items-center gap-1.5 rounded-full py-1 pe-2 ps-1 text-sm text-slate-200 transition hover:bg-white/5 ${
                langOpen ? "bg-white/5 ring-1 ring-[#7c5cff]" : "ring-1 ring-white/25 hover:ring-white/50"
              }`}
            >
              <FlagIcon code={currentLang.code} size={24} />
              <span className="hidden max-w-24 truncate sm:inline">{currentLang.label}</span>
              <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true" className={`shrink-0 transition-transform ${langOpen ? "rotate-180" : ""}`}>
                <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {langOpen && (
              <div
                role="menu"
                aria-label={switchLanguageLabel}
                className="absolute end-0 top-[calc(100%+10px)] z-50 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#0e1730] py-1.5 shadow-2xl shadow-black/50"
              >
                {visibleLanguages.map((lang) => {
                  const current = lang.code === locale;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={current}
                      onClick={() => changeLocale(lang.code)}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm transition hover:bg-white/5 ${
                        current ? "bg-white/5 font-semibold text-white" : "text-slate-200"
                      }`}
                    >
                      <FlagIcon code={lang.code} size={22} />
                      <span className="min-w-0 flex-1 truncate" lang={lang.code}>
                        {lang.label}
                      </span>
                      {current && (
                        <span aria-hidden="true" className="shrink-0 text-[#7cc4ff]"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <NotificationBell locale={locale} dict={dict} />

          {/* 登录态：已登录显示账号入口（头像 + 显示名，进用户中心），
              未登录显示"登录"。首屏挂载时 /me 未返回前先显示"登录"
             （匿名占多数，不做占位闪烁；登录后整页 reload 再读即切换）。 */}
          {me ? (
            <Link
              href={`/${locale}/account`}
              aria-label={me.displayName || undefined}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/20 bg-white/[0.06] py-1.5 pe-3 ps-1.5 text-sm font-medium whitespace-nowrap text-slate-100 transition hover:border-white/40 hover:bg-white/10 active:scale-[0.98]"
            >
              <Avatar name={me.displayName} src={me.avatarUrl || null} size={24} />
              {me.displayName ? (
                <span className="hidden max-w-24 truncate sm:inline">{me.displayName}</span>
              ) : null}
            </Link>
          ) : (
            <Link
              href={`/${locale}/login`}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/[0.06] px-3.5 py-1.5 text-sm font-medium whitespace-nowrap text-slate-100 transition hover:border-white/40 hover:bg-white/10 active:scale-[0.98]"
            >
              {t(dict, "nav.login", "Log in")}
            </Link>
          )}

          {/* H5 折叠菜单按钮 */}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? menuCloseLabel : menuOpenLabel}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-slate-200 transition hover:bg-white/5 md:hidden"
          >
            {menuOpen ? (
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M3 3 L15 15 M15 3 L3 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M2 4.5 H16 M2 9 H16 M2 13.5 H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* H5 折叠导航：下拉展开，头部本身仍只占一行高 */}
      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label={t(dict, "nav.main", "Main navigation")}
          className="border-t border-white/10 bg-[#050914]/95 backdrop-blur md:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col px-4 py-2 sm:px-6">
            {nav.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`relative rounded-md px-3 py-2.5 text-sm transition hover:bg-white/5 hover:text-white ${
                    active ? "font-semibold text-white" : "text-slate-300"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 -start-1 h-5 w-0.5 -translate-y-1/2 rounded-full bg-[#7cc4ff]"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}

// 供旧调用方复用的语言清单（Header 入参已改为 navItems；
// 其他组如需语言清单请直接 import { LANGUAGES }）。
export type { Locale };
