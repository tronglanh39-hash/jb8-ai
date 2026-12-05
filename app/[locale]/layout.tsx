import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import DeferredExtras from "@/components/DeferredExtras";
import Footer from "@/components/Footer";
import DocumentLocale from "@/components/DocumentLocale";
import PageFade from "@/components/PageFade";
import MotionInit from "@/components/MotionInit";
import { geistSans, geistMono } from "@/lib/fonts";
import "../globals.css";
import { getCachedNavItems, getCachedSiteTexts, getCachedBrandTheme, getCachedLanguageSettings, getCachedSetting, brandCustomLogoUrl, resolveBrandAssetUrl } from "@/lib/site-config";
import { seoDict } from "@/lib/seo";
import { resolveDismissDays, resolveFreqCap } from "@/lib/floating-ad";
import type { FloatingAdLabels } from "@/components/FloatingAd";
import {
  LOCALES,
  invalidLocaleRedirectTarget,
  normalizeLocale,
  getDictionary,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";
import { getPopupStrings } from "@/lib/apps-strings";
import { getCachedLegalTitles } from "@/lib/legal-content";
import "./rtl.css";

// 语言路由布局：校验 locale（9 种语言），非法时兜底 zh-CN；
// 渲染 Header + children + Footer；布局级 metadata 只出 favicon，
// 各页 title/description/canonical/hreflang 由每页自有 generateMetadata
// 经 lib/seo.ts 生成（P0-1，2026-11-30），不再由布局统一下发。
// LOCALES / Locale / asLocale 由 lib/i18n 统一定义，此处再导出供
// 首页、分类页与 sitemap 复用，避免两处各自维护语言清单。
//
// 根布局（2026-12-02 lang 修复）：本布局即 [locale] 分支的根布局，
// 直接渲染 <html lang={locale}>。App Router 只允许根布局渲染 <html>，
// 而旧顶层 app/layout.tsx 不在 [locale] 段内、拿不到路由参数，只能按
// Cookie / Accept-Language 猜语言，导致 /zh-CN 等非英文页原始 HTML
// 全是 lang="en"（2026-12-02 生产 curl + 本地 dev 双实测）；headers()
// 里也没有请求路径（同日实测：只有 host / accept 等头），根布局无法
// 从请求头反推 URL locale。多根布局是 Next 官方模式（删顶层 layout，
// 各分支自带根布局）；admin 与根路径 /(root) 各有自己的根布局。
// DocumentLocale 保留：客户端切换语言时同步 <html>（双保险）。
//
// 动态化（2026-11-25 整改）→ V3.2 短缓存：revalidate = 60，
// 全部前台页每 60 秒刷新一次 D1 内容，后台改动（平台/趣站/社区/资讯/广告
// 的分类、排序、上下架）最迟 60 秒内同步，无需重新部署；
// 写接口目前不做主动失效（见 app/[locale]/(home)/page.tsx 注释）。
// RTL（ar）：<html> 与外层 div 都带 lang + dir（SSR 首屏即生效；
// CSS 的 [dir="rtl"] 选择器同时匹配 html 与该 div）。

export { LOCALES };
export type { Locale };

export function asLocale(value: string): Locale {
  return normalizeLocale(value);
}

export const revalidate = 60;

// 站点默认 viewport（2026-12-02 自旧顶层 app/layout.tsx 原样移入；
// title/description 默认值在下方 generateMetadata 内返回——
// 同文件不可同时导出 metadata 与 generateMetadata）。
// AD-A（2026-11-30，定稿 §6.4）：viewport-fit=cover 是 env(safe-area-*)
// 生效的前提；interactive-widget=resizes-content 让 Android 键盘弹出时
// 布局视口随之收缩（iOS 用 FloatingAdClient 的 visualViewport 回退）。
// 不设 maximumScale / userScalable=no（无障碍：不禁用用户缩放）。
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

// SITE_URL 单一来源：lib/seo.ts（与 pageAlternates 同源）；此处再导出供
// 树内文章页复用。注意（2026-12-02）：树外路由（robots/sitemap/api）
// 不得引自本布局模块——本布局为根布局、带 next/font 与 globals.css，
// 树外引用会把字体 CSS 拖进服务端模块图，导致 cf:build 的 esbuild
// 报 "No loader is configured for .woff2 files"；一律直接引 lib/seo。
export { SITE_URL } from "@/lib/seo";

/**
 * 布局级元数据（P0-1 收缩后）：只输出站点默认 title/description +
 * favicon，不再输出 canonical——此前布局级 canonical 会被所有子页
 * 误继承（全站 canonical 全指首页）。各页自有 generateMetadata
 *（见 lib/seo.ts pageSeo），首页的在 app/[locale]/(home)/page.tsx，
 *会覆盖此处 title/description。非法语言仍在此重定向（与下方布局组件同口径）。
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
    redirect(invalidLocaleRedirectTarget(raw));
  }
  const theme = await getCachedBrandTheme();
  // Favicon（G-5）：brand_theme.favicon_url 未配时用 /brand/favicon.svg
  //（本站无 public/favicon.ico，不设 icons 时浏览器标签页无图标）。
  const favicon = resolveBrandAssetUrl(theme.favicon_url, "/brand/favicon.svg");
  return {
    // 站点默认标题/描述（2026-12-02 自旧顶层 app/layout.tsx 原样移入）。
    title: "JB8.ai 全球 Web3 综合门户",
    description:
      "JB8.ai — 全球 Web3 综合门户：CEX、DEX 与 Crypto Casino 平台导航、多链区块链浏览器、趣站分享与资讯，覆盖十种语言。",
    icons: { icon: favicon },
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
    redirect(invalidLocaleRedirectTarget(raw));
  }
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Record<
    string,
    unknown
  >;
  // 导航由 D1 nav_items 驱动（V3.8 最终 3 项）；社区入口只在首页取一次，
  // 本布局不再重复查 communities（原先 layout 与首页各查一次）。
  // 文案 Map 与 generateMetadata 共用同一请求缓存（getCachedSiteTexts），
  // 本次渲染只查一次 site_texts；Footer 用它取 footer.copyright / risk_notice。
  // TTFB（B 轮 2026-11-28）：五路查询原来串行 await，改为 Promise.all 并行；
  // 各查询相互独立，site_texts / brand_theme / language_settings 走 React
  // cache，与 generateMetadata 与首页的同 key 调用去重，不多查。
  // 页面缓存（2026-12-01）：七路布局数据改走 unstable_cache 跨请求缓存
  // （60 秒，layout-data 标签；见 lib/site-config.ts 与 lib/legal-content.ts），
  // 动态页每次点 tab 不再重查 D1；后台保存后 revalidateHome() 内
  // revalidateTag("layout-data", { expire: 0 }) 立即失效，下一请求即见新值。
  // getCachedLegalTitles 失败时仍回退 undefined（与原 try/catch 同口径）。
  const [navItems, siteTexts, theme, legalTitles, languageSettings, dismissDaysRaw, freqCapRaw] = await Promise.all([
    getCachedNavItems(locale),
    getCachedSiteTexts(locale),
    getCachedBrandTheme(),
    getCachedLegalTitles(locale).catch(() => null),
    getCachedLanguageSettings(),
    getCachedSetting("floating_ad_dismiss_days").catch(() => null),
    getCachedSetting("floating_ad_freq_cap_per_day").catch(() => null),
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
  // F2 N13：页脚法律链接含后台新增的 legal 分类文章（getCachedLegalTitles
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
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen overflow-x-hidden bg-[#050914] text-slate-100">
        <div
          lang={locale}
          dir={locale === "ar" ? "rtl" : "ltr"}
          className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#050914] text-slate-100"
          style={themeStyle}
          data-button-style={theme.button_style}
          data-logo-animation={theme.animation_enabled ? "on" : "off"}
          data-motion={theme.animation_enabled ? "on" : "off"}
          data-brand-font={theme.font}
        >
          <DocumentLocale locale={locale} />
          <MotionInit />
          <Header locale={locale} dict={dict} navItems={navItems} logoUrl={logoUrl} enabledLocales={languageSettings.enabled_locales} />
          <main className="w-full min-w-0 flex-1"><PageFade>{children}</PageFade></main>
          <Footer locale={locale} dict={dict} siteTexts={siteTexts} logoUrl={logoUrl} legalLinks={legalLinks} />
          <DeferredExtras popupStrings={getPopupStrings(dict as unknown as Dictionary)} dismissDays={floatingDismissDays} freqCapPerDay={floatingFreqCap} floatingLabels={floatingLabels} />
        </div>
      </body>
    </html>
  );
}
