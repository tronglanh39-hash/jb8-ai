/**
 * JB8.ai — 国际化（i18n）
 *
 * 10 种语言：zh-CN（默认）、en、ja、ko、zh-TW、th、es、fr、ar（阿拉伯语，2026-11-25 整改加入，完整 RTL）、ru（俄语，2026-11-30 接入，AI 初稿词典待母语审校）。
 * 字典文件位于 locales/*.json；缺失的 key 按语系兜底（中文→zh-CN，
 * 其他语言→en），永不返回空字符串，也永不向非中文页面漏出中文。
 * vi（越南语）已于 2026-11-25 下线：locales/vi.json 保留在仓库但不再列入 LOCALES，
 * /vi 与 /vi/* 由 app/[locale]/layout.tsx 重定向到 /zh-CN（proxy.ts 已删除，
 * 见该布局文件注释：OpenNext 中间件转换层带 Cookie 即崩溃）。
 */

import { cache } from "react";

export const LOCALES = [
  'zh-CN',
  'en',
  'ja',
  'ko',
  'zh-TW',
  'th',
  'es',
  'fr',
  'ar',
  'ru',
] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'zh-CN';

/**
 * 非法语言段的重定向目标（2026-12-05 行情统一修复 E，2026-12-05 全局兜底
 * 跟进推广）。裸 /explorer 会被 [locale] 段捕获为 locale="explorer"：
 * 按原规则应跳到 /zh-CN 首页，但用户/爬虫要的是浏览器页，故对已知顶级
 * 路由名保留路径跳到 /<默认语言>/<路由>；其余非法语言仍跳默认语言首页。
 * 覆盖全部有首页的顶级 slug（account、apps、articles、brand、evaluation、
 * explorer、games、globe、login、search）；community 亦在其中——趣社区已下架，
 * /community 由 next.config 301 至 /articles，故裸 /community 经
 * /<默认语言>/community 再跳 /articles；无首页的 category/sites/legal/platform/
 * news 同样跳首页（跳到对应路径会 404）。
 */
const TOP_LEVEL_ROUTES = new Set([
  "account",
  "apps",
  "articles",
  "brand",
  "community",
  "evaluation",
  "explorer",
  "games",
  "globe",
  "login",
  "search",
]);

export function invalidLocaleRedirectTarget(raw: string): string {
  return TOP_LEVEL_ROUTES.has(raw) ? `/${DEFAULT_LOCALE}/${raw}` : `/${DEFAULT_LOCALE}`;
}

/**
 * 语言切换器配置（P1 L-4：唯一来源，Header 与各处共用）。
 * - label 为该语言的自称（native name），切换器下拉逐行展示
 *   国旗 + 自称，不再是只有国旗的九宫格。
 * - 扩展语言只需加一行（俄语 ru 于 2026-11-30 接入：LOCALES 加 'ru'、
 *   此处加 { code: 'ru', label: 'Русский' }、locales/ru.json、
 *   public/flags/ru.svg；切换器、路由、hreflang 均读此配置，
 *   无需改切换器逻辑）。
 */
export const LANGUAGES = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'th', label: 'ไทย' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
  { code: 'ru', label: 'Русский' },
] as const;

/** 语言自称（切换器下拉 / 帖子语言徽标共用；未知语言回退代码本身）。 */
export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

/**
 * CJK 语言（zh-CN / zh-TW / ja / ko）：括号等标点用全角；其余语言用半角。
 * 2026-12-04 社区页 “Current language（English）” 全角括号修复：括号样式
 * 按页面语言走，不再写死全角（非 CJK 页也用全角括号是错的）。
 */
export function isCjkLocale(code: string): boolean {
  return code === "zh-CN" || code === "zh-TW" || code === "ja" || code === "ko";
}

/**
 * 切换语言时保留当前路径（P1 L-4）：只替换首段 locale，
 * 其余路径与查询参数由调用方保留（Header 用 router.push 时另拼
 * window.location.search；服务端用 safeNextPath 拼 ?next= 时另行编码）。
 * 非 /<locale>/… 形态的路径回退到 /<next> 首页。
 */
export function replaceLocaleInPath(pathname: string, nextLocale: string): string {
  const parts = (pathname || '/').split('/');
  if (parts.length >= 2 && isLocale(parts[1])) {
    parts[1] = nextLocale;
    return parts.join('/') || `/${nextLocale}`;
  }
  return `/${nextLocale}`;
}

/**
 * 登录回跳地址校验（P1 C-1）：只接受本站同语言路径
 * （/<locale>/…，如 /zh-CN/account），拒绝 //、反斜杠、
 * 协议、站外地址与非本站 locale 前缀；非法时返回 null，
 * 调用方回退首页。next 值须为未解码的原始查询值，内部先解码一次。
 */
export function safeNextPath(value: string | null | undefined, locale: string): string | null {
  if (!value) return null;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (!decoded.startsWith('/')) return null;
  if (decoded.startsWith('//') || decoded.includes('\\')) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)) return null;
  const first = decoded.split('/')[1];
  if (first !== locale) return null;
  if (decoded.length > 500) return null;
  // 回跳到登录页/后台本身会循环：只接受前台内容页。
  const pathOnly = decoded.split('?')[0].split('#')[0];
  const second = pathOnly.split('/')[2] ?? '';
  if (second === 'login' || second === 'admin') return null;
  return decoded;
}

/** 手动语言选择：localStorage 与 Cookie 共用同一键名，服务端只读 Cookie。 */
export const LOCALE_COOKIE = 'jb8-locale';

/**
 * 浏览器语言 → Locale（V3.8 §4.1：唯一自动判定依据，不用 IP）。
 * zh-TW / zh-HK / zh-MO → zh-TW；其他 zh → zh-CN；
 * ko / ja / ar / th / es / fr 各自映射；其余 → en。
 */
export function localeFromBrowserLanguage(value: string | null | undefined): Locale {
  if (!value) return 'en';
  const tag = value.trim().toLowerCase().replace(/_/g, '-');
  if (!tag) return 'en';
  const primary = tag.split('-')[0];
  if (primary === 'zh') {
    if (tag === 'zh-tw' || tag === 'zh-hk' || tag === 'zh-mo') return 'zh-TW';
    return 'zh-CN';
  }
  if (primary === 'ko') return 'ko';
  if (primary === 'ja') return 'ja';
  if (primary === 'ar') return 'ar';
  if (primary === 'th') return 'th';
  if (primary === 'es') return 'es';
  if (primary === 'fr') return 'fr';
  if (primary === 'ru') return 'ru';
  return 'en';
}

/** 解析 Accept-Language，按 q 值降序返回语言标签（navigator.language 只有一个值时同样适用）。 */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      let q = 1;
      for (const p of params) {
        const m = p.trim().match(/^q=([0-9.]+)$/);
        if (m) q = Number.parseFloat(m[1]);
      }
      return { tag: tag.trim(), q: Number.isNaN(q) ? 0 : q };
    })
    .filter((x) => x.tag && x.tag !== '*' && x.q > 0)
    .sort((a, b) => b.q - a.q)
    .map((x) => x.tag);
}

/** 只按浏览器语言判定（Accept-Language 首选语言）。 */
export function detectLocaleFromAcceptLanguage(
  header: string | null | undefined,
): Locale {
  const tags = parseAcceptLanguage(header);
  if (tags.length === 0) return 'en';
  return localeFromBrowserLanguage(tags[0]);
}

/**
 * 语言判定总入口（V3.8 §4.1 优先级）：
 * 1. 用户已保存的手动选择（Cookie jb8-locale）永远优先；
 * 2. 浏览器语言（Accept-Language / navigator.language）；
 * 3. 以上都没有 → en。
 *
 * 注意：URL 首段不参与判定。AD-7（2026-11-30）曾用 proxy.ts 把 URL
 * 首段置为最高优先级，但任何中间件文件都会让 OpenNext 1.20.18 的
 * 转换层在带 Cookie 请求时崩溃（cookie.default.parse 未定义），致使
 * 第二次 staging 部署 ab5b3674 上全部已登录 /api/* 500，故 proxy.ts
 * 已删除、永不再建；URL 语言由 [locale]/layout 的外层 div（SSR 首屏
 * 即生效）与 DocumentLocale（挂载后同步 <html>）承担。
 */
export function resolveLocale(
  saved: string | null | undefined,
  acceptLanguage: string | null | undefined,
): Locale {
  if (saved && isLocale(saved)) return saved;
  return detectLocaleFromAcceptLanguage(acceptLanguage);
}

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (value && isLocale(value)) {
    return value;
  }
  return DEFAULT_LOCALE;
}

/** 字典为两层嵌套对象：{ section: { key: string } }。 */
export type Dictionary = Record<string, Record<string, string>>;

type DictionaryModule = { default: Dictionary };

async function loadDictionary(locale: Locale): Promise<Dictionary> {
  const dictModule = (await import(`../locales/${locale}.json`)) as DictionaryModule;
  return dictModule.default;
}

/** 深合并两层字典：以 fallback 为底，locale 的同名 key 覆盖它。 */
function mergeDictionaries(
  fallback: Dictionary,
  localeDict: Dictionary,
): Dictionary {
  const merged: Dictionary = {};
  for (const section of Object.keys(fallback)) {
    merged[section] = { ...fallback[section] };
  }
  for (const section of Object.keys(localeDict)) {
    merged[section] = { ...(merged[section] ?? {}), ...localeDict[section] };
  }
  return merged;
}

/**
 * 按语言加载字典；缺失的 key 用同语系语言兜底，永不静默漏出中文：
 * 中文语言（zh-CN / zh-TW）缺 key 时回退 zh-CN；其他语言缺 key 时
 * 回退 en（A 组，V3.8 本地化修复：旧实现一律回退 zh-CN，任意 key
 * 漏翻都会让 /en、/ko 等页面出现中文）。若目标语言文件本身加载
 * 失败，也整体回退到同一兜底语言。
 *
 * 包一层 React cache()（2026-12-10 getdictionary-cache-fix）：
 * 同请求内 generateMetadata + 页面组件 + layout 各调一次，
 * 未缓存时每次都要加载+解析 56KB 字典（非中文 locale 还要合并），
 * 是 Cloudflare Workers 免费版 10ms CPU 上限下间歇性 1102 的
 * 贡献项之一；缓存后每请求每语言只加载解析一次。字典是静态
 * JSON、结果纯由 locale 决定，缓存无正确性风险；getSiteTexts
 *（lib/site-config.ts）已是同款写法。
 */
export const getDictionary = cache(
  async (locale: Locale): Promise<Dictionary> => {
    const fallbackLocale: Locale = locale.startsWith("zh") ? DEFAULT_LOCALE : "en";
    const fallback = await loadDictionary(fallbackLocale);
    if (locale === fallbackLocale) {
      return fallback;
    }
    try {
      const localeDict = await loadDictionary(locale);
      return mergeDictionaries(fallback, localeDict);
    } catch {
      return fallback;
    }
  },
);
