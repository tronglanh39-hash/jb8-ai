"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

// 顶部导航。语言切换需要客户端路由跳转，故为 Client Component。
// Logo 为文字品牌标识 "JB8.ai" + 星芒符号 "✦"，不使用任何图片 Logo。

export const LANGUAGES = [
  { code: "zh-CN", label: "简体中文" },
  { code: "en", label: "English" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "zh-TW", label: "繁體中文" },
  { code: "th", label: "ไทย" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "vi", label: "Tiếng Việt" },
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
    { href: `/${locale}`, label: t(dict, "nav.home", "首页") },
    { href: `/${locale}/category/cex`, label: t(dict, "nav.cex", "CEX") },
    { href: `/${locale}/category/dex`, label: t(dict, "nav.dex", "DEX") },
    { href: `/${locale}/category/casino`, label: t(dict, "nav.casino", "Casino") },
    { href: `/${locale}/explorer`, label: t(dict, "nav.explorer", "浏览器") },
    { href: `/${locale}/sites`, label: t(dict, "nav.sites", "趣站") },
    { href: `/${locale}/news`, label: t(dict, "nav.news", "资讯") },
  ];

  function changeLocale(next: string) {
    if (next === locale) return;
    // 保留当前路径其余部分，只替换首段 locale。
    const parts = (pathname ?? `/${locale}`).split("/");
    parts[1] = next;
    router.push(parts.join("/") || `/${next}`);
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#050914]/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-6">
        <Link
          href={`/${locale}`}
          className="flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-slate-100"
          aria-label="JB8.ai 首页"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-icon.svg" alt="" aria-hidden="true" className="h-8 w-8" />
          JB8.ai
          <span className="text-base text-[#7cc4ff]" aria-hidden="true">
            ✦
          </span>
        </Link>

        <nav
          aria-label="主导航"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap text-sm sm:gap-2"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full px-3 py-1.5 text-slate-300 transition hover:bg-white/5 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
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
