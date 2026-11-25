/**
 * JB8.ai — 国际化（i18n）
 *
 * 9 种语言：zh-CN（默认）、en、ja、ko、zh-TW、th、es、fr、vi（越南语，2026-11-25 补充）。
 * 字典文件位于 locales/*.json；缺失的 key 一律用 zh-CN 兜底，永不返回空字符串。
 */

export const LOCALES = [
  'zh-CN',
  'en',
  'ja',
  'ko',
  'zh-TW',
  'th',
  'es',
  'fr',
  'vi',
] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'zh-CN';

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
 * 按语言加载字典；缺失的 key 用 zh-CN 兜底。
 * 若目标语言文件本身加载失败，也整体回退到 zh-CN。
 */
export async function getDictionary(locale: Locale): Promise<Dictionary> {
  const fallback = await loadDictionary(DEFAULT_LOCALE);
  if (locale === DEFAULT_LOCALE) {
    return fallback;
  }
  try {
    const localeDict = await loadDictionary(locale);
    return mergeDictionaries(fallback, localeDict);
  } catch {
    return fallback;
  }
}
