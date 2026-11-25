"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

// 顶部导航。语言切换需要客户端路由跳转，故为 Client Component。
// Logo 为品牌图标（public/brand/logo-icon.svg）+ 文字字标 "JB8.ai" + 星芒 "✦"。
//
// H5 横向滑动修复（2026-11-25 整改）：
// 根因——旧版 nav 只有 overflow-x-auto，缺三样东西：
//   1. 无 touch-action: pan-x：触屏上横向拖动易被浏览器当作纵向滚动/
//      手势而吞掉，手指滑不动；
//   2. 无 -webkit-overflow-scrolling: touch：iOS Safari 无惯性滚动，
//      拖动生涩、松手即停；
//   3. 滚动条未隐藏且无 overscroll-behavior-x: contain，视觉上像溢出而非可滑区域。
// 修复：nav 用 .h-scroll（见 app/[locale]/rtl.css）：overflow-x-auto +
// touch-action: pan-x + -webkit-overflow-scrolling: touch +
// overscroll-behavior-x: contain + 隐藏滚动条 + scroll-behavior: smooth；
// 并保留 min-w-0 + flex-1，保证 flex 行内 nav 能收缩出可滚动宽度。
// 当前栏目按 pathname 高亮（aria-current="page"）。

export const LANGUAGES = [
  { code: "zh-CN", label: "简体中文" },
  { code: "en", label: "English" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "zh-TW", label: "繁體中文" },
  { code: "th", label: "ไทย" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "ar", label: "العربية" },
] as const;

type Dict = Record<string, unknown>;

function t(dict: Dict | undefined, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

export default function Header({
  locale,
  dict,
}: {
  locale: string;
  dict?: Dict;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const nav = [
    { href: `/${locale}`, label: t(dict, "nav.home", "首页"), match: "exact" },
    { href: `/${locale}/category/cex`, label: t(dict, "nav.cex", "CEX"), match: "prefix" },
    { href: `/${locale}/category/dex`, label: t(dict, "nav.dex", "DEX"), match: "prefix" },
    { href: `/${locale}/category/casino`, label: t(dict, "nav.casino", "Casino"), match: "prefix" },
    { href: `/${locale}/explorer`, label: t(dict, "nav.explorer", "浏览器"), match: "prefix" },
    { href: `/${locale}/sites`, label: t(dict, "nav.sites", "趣站"), match: "prefix" },
    { href: `/${locale}/news`, label: t(dict, "nav.news", "资讯"), match: "prefix" },
  ] as const;

  function isActive(item: (typeof nav)[number]): boolean {
    const path = pathname ?? "";
    if (item.match === "exact") return path === item.href;
    return path === item.href || path.startsWith(`${item.href}/`);
  }

  function changeLocale(next: string) {
    if (next === locale) return;
    // 保留当前路径其余部分，只替换首段 locale。
    const parts = (pathname ?? `/${locale}`).split("/");
    parts[1] = next;
    router.push(parts.join("/") || `/${next}`);
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#050914]/90 backdrop-blur">
      {/* H5 两行布局：窄屏时导航独占第二行通栏（旧版单行挤压下 nav 只剩约 50px 宽，
          看着像滑不动）；桌面端恢复单行。ms-auto 让右侧控件贴边，RTL 下自动翻转。 */}
      <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:gap-6 sm:px-6">
        <Link
          href={`/${locale}`}
          className="flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-slate-100"
          aria-label="JB8.ai 首页"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-icon.svg" alt="" aria-hidden="true" className="h-8 w-8 shrink-0" />
          JB8.ai
          <span className="text-base text-[#7cc4ff]" aria-hidden="true">
            ✦
          </span>
        </Link>

        <nav
          aria-label="主导航"
          className="h-scroll order-3 flex w-full min-w-0 basis-full items-center gap-1 text-sm whitespace-nowrap sm:order-none sm:w-auto sm:basis-auto sm:flex-1 sm:gap-2"
        >
          {nav.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-full px-3 py-1.5 transition ${
                  active
                    ? "bg-[#7cc4ff]/15 text-white shadow-[inset_0_0_0_1px_rgb(124_196_255/0.5)]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ms-auto flex shrink-0 items-center gap-2 sm:ms-0 sm:gap-3">
          <label className="sr-only" htmlFor="locale-select">
            语言 / Language
          </label>
          <select
            id="locale-select"
            value={locale}
            onChange={(e) => changeLocale(e.target.value)}
            className="max-w-28 rounded-full border border-white/15 bg-[#0e1730] px-2 py-1.5 text-sm text-slate-200 sm:max-w-none"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
          <Link
            href={`/${locale}/login`}
            className="btn-primary px-4 py-1.5 text-sm"
          >
            {t(dict, "nav.login", "登录")}
          </Link>
        </div>
      </div>
    </header>
  );
}
