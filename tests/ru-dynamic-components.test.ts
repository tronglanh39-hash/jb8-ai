/**
 * 俄语轮回归：直接 import 词典的客户端组件必须把 ru 写进 DICTS 表。
 * 2026-11-30 线上复验发现 SearchBox / CommunityBar 的 DICTS 只有九语言，
 * ru 走 `DICTS[locale] ?? DICTS["zh-CN"]` 兜底在 /ru 首页显示中文
 *（搜索框“搜索/自动识别/链/全站搜索”、社区栏“仅展示官方社区入口。”）。
 * ru.json 里 search.* 与 community.note 齐全，缺的只是这两张表。
 *
 * 2026-12-02 前端 P1：SearchBox 不再静态 import 词典（十语言约 628KB
 * 打进首页包），改由首页服务端经 strings 传入 search.* 六条；ru 正确
 * 显示的保证改为“父级传对 + ru.json 六条齐全”，DICTS 断言只留给
 * CommunityBar（仍直接 import 词典）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("动态组件词典表含 ru（SearchBox / CommunityBar）", () => {
  it("SearchBox：不再静态 import 词典，文案由服务端父级经 strings 传入；ru.json search 六条齐全", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "components/SearchBox.tsx"), "utf8");
    expect(src).not.toContain("@/locales/");
    expect(src).not.toContain("DICTS");
    expect(src).toContain("SearchBoxStrings");
    const home = fs.readFileSync(
      path.join(process.cwd(), "app/[locale]/(home)/page.tsx"),
      "utf8",
    );
    expect(home).toContain("strings={{");
    for (const k of ["button", "placeholder", "chain", "auto", "siteSearch", "ambiguousEthBsc"]) {
      expect(home).toContain(`search.${k}`);
    }
    const ru = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "locales/ru.json"), "utf8"),
    ) as Record<string, Record<string, string>>;
    expect(Object.keys(ru.search ?? {}).length).toBeGreaterThan(0);
    for (const k of ["button", "placeholder", "chain", "auto", "siteSearch"]) {
      expect(ru.search[k]).toBeTruthy();
    }
  });

  it("components/CommunityBar.tsx：import ru.json 且 DICTS 含 ru；ru.json 有 community 文案", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "components/CommunityBar.tsx"), "utf8");
    expect(src).toContain('import ruDict from "@/locales/ru.json"');
    expect(src).toContain("ru: ruDict");
    const ru = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "locales/ru.json"), "utf8"),
    ) as Record<string, Record<string, string>>;
    expect(Object.keys(ru.community ?? {}).length).toBeGreaterThan(0);
    expect(ru.community.note).toBeTruthy();
  });
});

describe("趣社区签到卡片加载文案走词典（common.loading）", () => {
  it("十语言 common.loading 齐全非空；社区页不再用 en/中文三元兜底", () => {
    const locales = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
    for (const locale of locales) {
      const dict = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), `locales/${locale}.json`), "utf8"),
      ) as Record<string, Record<string, string>>;
      expect(dict.common?.loading, `${locale}.common.loading`).toBeTruthy();
      // zh-CN/zh-TW 用汉字、ja 用汉字假名混写，均属合法；其余语言不应含 CJK 字符。
      if (locale !== "zh-CN" && locale !== "zh-TW" && locale !== "ja") {
        expect(/[\u4e00-\u9fff]/.test(dict.common.loading), `${locale} common.loading 不应含中文`).toBe(false);
      }
      if (locale === "ru") expect(dict.common.loading).toBe("Загрузка…");
    }
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/[locale]/community/page.tsx"),
      "utf8",
    );
    expect(src).not.toContain('locale === "en" ? "Loading…" : "加载中…"');
    expect(src).toContain("dictionary.common?.loading");
  });
});
