import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/d1";
import {
  LOCALE_COOKIE, detectLocaleFromAcceptLanguage, isLocale, type Locale,
} from "@/lib/i18n";
import { getLanguageSettings } from "@/lib/site-config";

// 根路径语言自适应（V3.8 §4.1 + G2 统一，F 组 2026-11-26）：
//  1. 手动选择（Cookie jb8-locale）永远优先；
//  2. 自动适配关（language_settings.auto_adapt=false）时直接去 default_locale；
//  3. 浏览器语言（Accept-Language），zh-TW/zh-HK/zh-MO → zh-TW，其他 zh → zh-CN；
//     该语言不在 language_settings.enabled_locales 内时去 fallback_locale；
//  4. 以上都没有 → default_locale（无信号时浏览器语言判定回 en，再按第 3 条走回退）。
// 不用 IP 判断语言。proxy.ts 已删除（OpenNext 中间件带 Cookie 即崩溃），
// 根路径重定向由本页承担。无 D1 或配置损坏时按默认设置走（全部语言启用、
// 自动适配开、默认/回退均为 en，与旧行为一致）。
export default async function RootPage() {
  const cookieStore = await cookies();
  const saved = cookieStore.get(LOCALE_COOKIE)?.value ?? null;
  const acceptLanguage = (await headers()).get("accept-language");
  const settings = await getLanguageSettings(getDb());
  const savedLocale: Locale | null = saved && isLocale(saved) ? saved : null;
  let target: Locale;
  if (savedLocale) {
    // 手动选择优先（即使该语言已被管理员停用，也尊重用户已保存的选择）。
    target = savedLocale;
  } else if (!settings.auto_adapt) {
    target = settings.default_locale;
  } else {
    const detected = detectLocaleFromAcceptLanguage(acceptLanguage);
    target = settings.enabled_locales.includes(detected)
      ? detected
      : settings.fallback_locale;
  }
  redirect(`/${target}`);
}
