import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DocumentLocale from "@/components/DocumentLocale";
import { getCommunities } from "@/lib/content";
import {
  LOCALES,
  DEFAULT_LOCALE,
  normalizeLocale,
  getDictionary,
  type Locale,
} from "@/lib/i18n";
import "./rtl.css";

// 语言路由布局：校验 locale（9 种语言），非法时兜底 zh-CN；
// 渲染 Header + children + Footer；metadata 含 9 语言 hreflang alternates。
// LOCALES / Locale / asLocale 由 lib/i18n 统一定义，此处再导出供
// 首页、分类页与 sitemap 复用，避免两处各自维护语言清单。
//
// 动态化（2026-11-25 整改）：force-dynamic，全部前台页每请求实时读 D1，
// 后台改动（平台/趣站/社区/资讯/广告的分类、排序、上下架）无需重新部署即可同步。
// RTL（ar）：外层 div 带 lang + dir（SSR 首屏即生效）；DocumentLocale 再把
// dir/lang 同步到 <html>（根布局不在本次整改所有权内，见组件内注释）。

export { LOCALES };
export type { Locale };

export function asLocale(value: string): Locale {
  return normalizeLocale(value);
}

export const dynamic = "force-dynamic";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  // 非法语言（含已下线的 vi）重定向到默认语言首页。proxy.ts 已删除：
  // OpenNext 1.20.18 的中间件转换层在请求带 Cookie 时崩溃（cookie.default.parse
  // 未定义，线上任意带 Cookie 请求均 500），而 worker 入口对所有请求都先过
  // 中间件，故不能再用 proxy 做语言重定向；语言校验改由本布局承担。
  if (!(LOCALES as readonly string[]).includes(raw)) {
    redirect(`/${DEFAULT_LOCALE}`);
  }
  const locale = asLocale(raw);
  const languages: Record<string, string> = {};
  for (const l of LOCALES) languages[l] = `${SITE_URL}/${l}`;
  return {
    title: "JB8.ai 全球 Web3 综合门户",
    description:
      "JB8.ai — 全球 Web3 综合门户：CEX、DEX 与 Crypto Casino 平台导航、多链区块链浏览器、趣站分享与资讯，覆盖九种语言。",
    alternates: {
      canonical: `${SITE_URL}/${locale}`,
      languages,
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!(LOCALES as readonly string[]).includes(raw)) {
    redirect(`/${DEFAULT_LOCALE}`);
  }
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Record<
    string,
    unknown
  >;
  // 社区入口由 D1 驱动（后台配置链接与启用状态），经 Footer 展示。
  const communities = await getCommunities();
  return (
    <div
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#050914] text-slate-100"
    >
      <DocumentLocale locale={locale} />
      <Header locale={locale} dict={dict} />
      <main className="w-full min-w-0 flex-1">{children}</main>
      <Footer locale={locale} dict={dict} communities={communities} />
    </div>
  );
}
