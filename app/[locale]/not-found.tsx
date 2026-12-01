import Link from "next/link";

import { getDictionary } from "@/lib/i18n";
import { asLocale } from "./layout";

// 语言路由 404 页（V3.8）：分类/平台/资讯等不存在时由 notFound() 触发。
// 本地化（A 组，V3.8 修复）：文案走 locales/*.json 的 `error` 组
// （notFoundTitle / notFoundBody / backHome），按 URL 语言渲染。
// 旧实现写死中文 + 英文小字，且该组件会被嵌进每个页面的 RSC 载荷，
// 导致 /en、/ko 等页面的原始 HTML 里也能 grep 到中文。
// params 由 Next 在渲染 not-found 边界时传入；拿不到时回退英文。
export default async function LocaleNotFound({
  params,
}: {
  params?: Promise<{ locale: string }>;
}) {
  let locale = "en";
  if (params) {
    try {
      const { locale: raw } = await params;
      if (raw) locale = asLocale(raw);
    } catch {
      // 拿不到语言参数也不阻塞 404 渲染。
    }
  }
  const dict = await getDictionary(asLocale(locale));
  const err = (dict.error ?? {}) as Record<string, string>;
  const t = (key: string, fallback: string): string =>
    typeof err[key] === "string" && err[key] ? err[key] : fallback;
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-16 text-center sm:px-6">
      <p className="text-5xl font-bold text-slate-100">404</p>
      <h1 className="mt-4 text-2xl font-bold text-slate-100">
        {t("notFoundTitle", "Page not found")}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-400">
        {t(
          "notFoundBody",
          "Sorry, the page you visited doesn't exist or has been removed. Please return to the home page.",
        )}
      </p>
      <Link href={`/${locale}`} className="btn-primary mt-6 inline-flex">
        {t("backHome", "Back to home")}
      </Link>
    </div>
  );
}
