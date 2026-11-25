import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import {
  LOCALES,
  normalizeLocale,
  getDictionary,
  type Locale,
} from "@/lib/i18n";

// 语言路由布局：校验 locale（9 种语言），非法时兜底 zh-CN；
// 渲染 Header + children + Footer；metadata 含 8 语言 hreflang alternates。
// LOCALES / Locale / asLocale 由 lib/i18n 统一定义，此处再导出供
// 首页、分类页与 sitemap 复用，避免两处各自维护语言清单。

export { LOCALES };
export type { Locale };

export function asLocale(value: string): Locale {
  return normalizeLocale(value);
}

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai";

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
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
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Record<
    string,
    unknown
  >;  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#050914] text-slate-100">
      <Header locale={locale} dict={dict} />
      <main className="w-full min-w-0 flex-1">{children}</main>
      <Footer locale={locale} dict={dict} />
    </div>
  );
}
