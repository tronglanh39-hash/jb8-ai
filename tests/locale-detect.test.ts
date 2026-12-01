/**
 * A 组 B4：语言自适应（Accept-Language / Cookie 判定）回归测试。
 * 根路径 app/page.tsx 的判定逻辑：Cookie 手动选择优先，其次浏览器语言，
 * 再其次 en；不用 IP。覆盖 q 值排序、大小写、下划线、无效值与 Cookie 优先。
 */
import { describe, expect, it } from "vitest";
import {
  detectLocaleFromAcceptLanguage,
  localeFromBrowserLanguage,
  parseAcceptLanguage,
  resolveLocale,
} from "@/lib/i18n";

describe("parseAcceptLanguage", () => {
  it("按 q 值降序，默认 q=1", () => {
    expect(parseAcceptLanguage("en-US,en;q=0.9")).toEqual(["en-US", "en"]);
    expect(parseAcceptLanguage("zh-CN;q=0.5,en;q=0.9")).toEqual(["en", "zh-CN"]);
    expect(parseAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.8")).toEqual([
      "fr-FR",
      "fr",
      "en",
    ]);
  });

  it("空值、通配符与 q=0 被过滤", () => {
    expect(parseAcceptLanguage(null)).toEqual([]);
    expect(parseAcceptLanguage("")).toEqual([]);
    expect(parseAcceptLanguage("*;q=0.5,en;q=0.5")).toEqual(["en"]);
    expect(parseAcceptLanguage("en;q=0")).toEqual([]);
  });
});

describe("localeFromBrowserLanguage", () => {
  it("英文与其变体一律 en", () => {
    expect(localeFromBrowserLanguage("en-US")).toBe("en");
    expect(localeFromBrowserLanguage("EN-us")).toBe("en");
    expect(localeFromBrowserLanguage("en_US")).toBe("en");
    expect(localeFromBrowserLanguage("de-DE")).toBe("en");
  });

  it("繁体中文三地 → zh-TW，其余中文 → zh-CN", () => {
    expect(localeFromBrowserLanguage("zh-TW")).toBe("zh-TW");
    expect(localeFromBrowserLanguage("zh-HK")).toBe("zh-TW");
    expect(localeFromBrowserLanguage("zh-MO")).toBe("zh-TW");
    expect(localeFromBrowserLanguage("zh-CN")).toBe("zh-CN");
    expect(localeFromBrowserLanguage("zh-SG")).toBe("zh-CN");
    expect(localeFromBrowserLanguage("zh")).toBe("zh-CN");
  });

  it("十种语言各自映射", () => {
    expect(localeFromBrowserLanguage("ko-KR")).toBe("ko");
    expect(localeFromBrowserLanguage("ja-JP")).toBe("ja");
    expect(localeFromBrowserLanguage("ar-EG")).toBe("ar");
    expect(localeFromBrowserLanguage("th-TH")).toBe("th");
    expect(localeFromBrowserLanguage("es-ES")).toBe("es");
    expect(localeFromBrowserLanguage("fr-FR")).toBe("fr");
    expect(localeFromBrowserLanguage("ru-RU")).toBe("ru");
    expect(localeFromBrowserLanguage("ru-UA")).toBe("ru");
    expect(localeFromBrowserLanguage("ru-BY")).toBe("ru");
    expect(localeFromBrowserLanguage("ru-KZ")).toBe("ru");
    expect(localeFromBrowserLanguage("ru")).toBe("ru");
  });
});

describe("detectLocaleFromAcceptLanguage", () => {
  it("取 q 值最高的语言", () => {
    expect(detectLocaleFromAcceptLanguage("en-US,en;q=0.9")).toBe("en");
    expect(detectLocaleFromAcceptLanguage("zh-TW,zh;q=0.9,en;q=0.8")).toBe("zh-TW");
    expect(detectLocaleFromAcceptLanguage("zh-CN;q=0.5,en;q=0.9")).toBe("en");
    expect(detectLocaleFromAcceptLanguage(null)).toBe("en");
    expect(detectLocaleFromAcceptLanguage("")).toBe("en");
  });
});

describe("resolveLocale（Cookie 优先于浏览器语言）", () => {
  it("无 Cookie 时按浏览器语言", () => {
    expect(resolveLocale(null, "en-US,en;q=0.9")).toBe("en");
    expect(resolveLocale(undefined, "zh-TW,zh;q=0.9")).toBe("zh-TW");
    expect(resolveLocale("", "ko-KR")).toBe("ko");
  });

  it("有效 Cookie 永远优先", () => {
    expect(resolveLocale("zh-CN", "en-US")).toBe("zh-CN");
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(resolveLocale("ru", "en-US")).toBe("ru");
    expect(resolveLocale("ru", "ru-RU")).toBe("ru");
  });

  it("无效 Cookie（已下线 vi / 拼写错误）不覆盖浏览器语言", () => {
    expect(resolveLocale("vi", "en-US")).toBe("en");
    expect(resolveLocale("xx", "fr-FR")).toBe("fr");
  });
});
