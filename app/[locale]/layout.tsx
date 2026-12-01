import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import DeferredExtras from "@/components/DeferredExtras";
import Footer from "@/components/Footer";
import DocumentLocale from "@/components/DocumentLocale";
import { getDb } from "@/lib/d1";
import { getNavItems, getSiteTexts, getBrandThemeCached, getLanguageSettingsCached, brandCustomLogoUrl, resolveBrandAssetUrl, getSetting } from "@/lib/site-config";
import { seoDict } from "@/lib/seo";
import { resolveDismissDays, resolveFreqCap } from "@/lib/floating-ad";
import type { FloatingAdLabels } from "@/components/FloatingAd";
import {
  LOCALES,
  DEFAULT_LOCALE,
  normalizeLocale,
  getDictionary,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";
import { getPopupStrings } from "@/lib/apps-strings";
import { getLegalTitles } from "@/lib/legal-content";
import "./rtl.css";

// 语言路由布局：校验 locale（9 种语言），非法时兜底 zh-CN；
// 渲染 Header + children + Footer；布局级 metadata 只出 favicon，
// 各页 title/description/canonical/hreflang 由每页自有 generateMetadata
// 经 lib/seo.ts 生成（P0-1，2026-11-30），不再由布局统一下发。
// LOCALES / Locale / asLocale 由 lib/i18n 统一定义，此处再导出供
// 首页、分类页与 sitemap 复用，避免两处各自维护语言清单。
//
// 动态化（2026-11-25 整改）→ V3.2 短缓存：revalidate = 60，
// 全部前台页每 60 秒刷新一次 D1 内容，后台改动（平台/趣站/社区/资讯/广告
// 的分类、排序、上下架）最迟 60 秒内同步，无需重新部署；
// 写接口目前不做主动失效（见 app/[locale]/(home)/page.tsx 注释）。
// RTL（ar）：外层 div 带 lang + dir（SSR 首屏即生效）；DocumentLocale 再把
// dir/lang 同步到 <html>（根布局不在本次整改所有权内，见组件内注释）。

export { LOCALES };
export type { Locale };

export function asLocale(value: string): Locale {
  return normalizeLocale(value);
}

export const revalidate = 60;

// SITE_URL 单一来源：lib/seo.ts（与 pageAlternates 同源）；此处再导出供
// 文章页与 sitemap 复用（历史导入路径不变）。
export { SITE_URL } from "@/lib/seo";

/**
 * 布局级元数据（P0-1 收缩后）：只输出 favicon，不再输出 title /
 * description / canonical——此前布局级 title/description/canonical
 * 会被所有子页误继承（全站同一标题、canonical 全指首页）。各页自有
 * generateMetadata（见 lib/seo.ts pageSeo），首页的在
 * app/[locale]/(home)/page.tsx。非法语言仍在此重定向（与下方布局组件同口径）。
 */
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
  const theme = await getBrandThemeCached(getDb());
  // Favicon（G-5）：brand_theme.favicon_url 未配时用 /brand/favicon.svg
  //（本站无 public/favicon.ico，不设 icons 时浏览器标签页无图标）。
  const favicon = resolveBrandAssetUrl(theme.favicon_url, "/brand/favicon.svg");
  return { icons: { icon: favicon } };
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
  // 导航由 D1 nav_items 驱动（V3.8 最终 3 项）；社区入口只在首页取一次，
  // 本布局不再重复查 communities（原先 layout 与首页各查一次）。
  // 文案 Map 与 generateMetadata 共用同一请求缓存（getSiteTexts），
  // 本次渲染只查一次 site_texts；Footer 用它取 footer.copyright / risk_notice。
  // TTFB（B 轮 2026-11-28）：五路查询原来串行 await，改为 Promise.all 并行；
  // 各查询相互独立，site_texts / brand_theme / language_settings 走 React
  // cache，与 generateMetadata 与首页的同 key 调用去重，不多查。
  // getLegalTitles 失败时仍回退 undefined（与原 try/catch 同口径）。
  const [navItems, siteTexts, theme, legalTitles, languageSettings, dismissDaysRaw, freqCapRaw] = await Promise.all([
    getNavItems(getDb(), locale),
    getSiteTexts(getDb(), locale),
    getBrandThemeCached(getDb()),
    getLegalTitles(getDb(), locale).catch(() => null),
    getLanguageSettingsCached(getDb()),
    getSetting(getDb(), "floating_ad_dismiss_days").catch(() => null),
    getSetting(getDb(), "floating_ad_freq_cap_per_day").catch(() => null),
  ]);
  // AD-A 浮条关闭记忆（D-2）：system_settings.floating_ad_dismiss_days（1–30 天，
  // 未设/非法值回落默认 7 天，见 lib/floating-ad.ts resolveDismissDays）；
  // 浮条每日每用户上限（2026-11-30 第二阶段）：system_settings
  // .floating_ad_freq_cap_per_day（≥1，未设/非法值回落默认 3 次，见 resolveFreqCap）；
  // 赞助/收起/展开三标签走十语言词典（common.sponsored、leaderboard.collapse/expand）。
  const floatingDismissDays = resolveDismissDays(dismissDaysRaw);
  const floatingFreqCap = resolveFreqCap(freqCapRaw);
  const floatingLabels: FloatingAdLabels = {
    sponsored: seoDict(dict, "common", "sponsored", "Sponsored"),
    collapse: seoDict(dict, "leaderboard", "collapse", "Collapse"),
    expand: seoDict(dict, "leaderboard", "expand", "Expand"),
  };
  // F2 N13：页脚法律链接含后台新增的 legal 分类文章（getLegalTitles
  // 一次查询取回全部标题；查询失败时回退内置 7 页，由 Footer 兜底）。
  const legalLinks = legalTitles
    ? Object.entries(legalTitles).map(([slug, title]) => ({ slug, title }))
    : undefined;
  // 品牌主题（G1，2026-11-26）：后台 /admin/content 保存的 brand_theme
  // 在此读出并注入 CSS 变量 + data 属性，子组件（Logo、.btn-primary、
  // .card 等）按下文 globals.css 的变量取值；后台保存后由 settings 写接口
  // revalidatePath 失效布局缓存，下一请求即生效（另有 revalidate=60 兜底）。
  // 字体只在 sans/serif 时覆盖，system 保持 body 的默认系统字体栈。
  const logoUrl = brandCustomLogoUrl(theme);
  // 语言切换器只展示启用的语言（G2：language_settings.enabled_locales；
  // 当前语言即使被停用也保留在列表里——用户已保存的手动选择仍优先）。
  // 自定义 CSS 属性（--jb8-*）不是 CSSProperties 的已知属性，直接断言
  // `as React.CSSProperties` 会报 TS2352；改用“CSSProperties + --* 变量”
  // 的扩展类型承接，既保留标准属性的类型检查，又容纳主题变量。
  const themeStyle: React.CSSProperties & Record<`--${string}`, string> = {
    "--jb8-primary": theme.primary_color,
    "--jb8-radius": `${theme.radius}px`,
    "--jb8-logo-speed": `${theme.animation_speed_s}s`,
    ...(theme.font === "sans"
      ? { fontFamily: "Arial, Helvetica, sans-serif" }
      : theme.font === "serif"
        ? { fontFamily: "Georgia, 'Times New Roman', serif" }
        : {}),
  };
  return (
    <div
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#050914] text-slate-100"
      style={themeStyle}
      data-button-style={theme.button_style}
      data-logo-animation={theme.animation_enabled ? "on" : "off"}
      data-brand-font={theme.font}
    >
      <DocumentLocale locale={locale} />
      <Header locale={locale} dict={dict} navItems={navItems} logoUrl={logoUrl} enabledLocales={languageSettings.enabled_locales} />
      <main className="w-full min-w-0 flex-1">{children}</main>
      <Footer locale={locale} dict={dict} siteTexts={siteTexts} logoUrl={logoUrl} legalLinks={legalLinks} />
      <DeferredExtras popupStrings={getPopupStrings(dict as unknown as Dictionary)} dismissDays={floatingDismissDays} freqCapPerDay={floatingFreqCap} floatingLabels={floatingLabels} />
    </div>
  );
}
