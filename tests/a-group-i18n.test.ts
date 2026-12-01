/**
 * A 组（V3.8 本地化修复，第二批）回归测试。
 *
 * 上一批已补齐 /apps 页体、分类页、榜单、卡片与平台描述翻译；本批修复
 * 复验仍能在原始 HTML 里 grep 到的中文残留——无 D1 时的导航中文大字、
 * 顶栏铃铛写死中文、404/错误页写死中文（嵌进每页 RSC 载荷），以及
 * getDictionary 一律回退 zh-CN 的静默漏翻通道。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { LOCALES, getDictionary, type Locale } from "@/lib/i18n";
import { getNavItems } from "@/lib/site-config";
import type { D1Like } from "@/lib/d1";
import { ERROR_STRINGS } from "@/lib/error-strings";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const CJK = /[\u4e00-\u9fff]/;

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("词典回退不再向非中文页面漏中文", () => {
  it("en/ko/th/es/fr/ar/ru 词典里没有任何中文字符", async () => {
    for (const locale of ["en", "ko", "th", "es", "fr", "ar", "ru"] as const) {
      const dict = await getDictionary(locale);
      for (const [section, entries] of Object.entries(dict)) {
        for (const [key, value] of Object.entries(entries)) {
          // 合法例外：evaluation.methodology 是用户决定的方法论声明原文
          // （D7，2026-11-30 18:16：一字不改，各语种均展示中文原文），
          // 不是回退漏中文，故不在此断言内。
          if (section === "evaluation" && key === "methodology") continue;
          expect(
            CJK.test(value),
            `${locale}.${section}.${key} 不应含中文: ${value}`,
          ).toBe(false);
        }
      }
    }
  });

  it("notifications 组 9 语言齐全、键一致、无空值", async () => {
    const dicts = await Promise.all(LOCALES.map((l) => getDictionary(l)));
    const keys = Object.keys(dicts[0].notifications ?? {}).sort();
    expect(keys).toEqual([
      "deleteRequestBody",
      "deleteRequestTitle",
      "label",
      "markAllRead",
      "newSessionBody",
      "newSessionTitle",
      "noNotifications",
      "passwordChangedBody",
      "passwordChangedTitle",
      "title",
      "typeBan",
      "typeDemotion",
      "typeModeration",
      "typeReply",
      "typeSystem",
      "unreadBadge",
      "unreadWithCount",
      "viewAll",
      "welcomeBody",
      "welcomeTitle",
    ]);
    for (const d of dicts) {
      expect(Object.keys(d.notifications ?? {}).sort()).toEqual(keys);
      for (const v of Object.values(d.notifications ?? {})) {
        expect(typeof v).toBe("string");
        expect(v.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("导航默认值按语言取，不再返回中文大字", () => {
  it("无 D1 时各语言导航大字与字典 nav 组一致", async () => {
    for (const locale of LOCALES) {
      const items = await getNavItems(null, locale);
      expect(items.map((i) => i.id)).toEqual(["home", "community", "apps", "explorer"]);
      const dict = await getDictionary(locale);
      expect(items[0].label).toBe(dict.nav.home);
      expect(items[1].label).toBe(dict.nav.community);
      expect(items[2].label).toBe("Web3 App");
      expect(items[3].label).toBe(dict.nav.explorer);
      for (const item of items) {
        expect(item.labelEn).not.toMatch(CJK);
      }
    }
  });

  it("D1 行缺某语言 label 时非中文语言回退 en，不回退 zh-CN", async () => {
    const db = {
      prepare: () => ({
        all: async () => ({
          results: [
            {
              id: "home",
              labels: JSON.stringify({ "zh-CN": "首页", en: "Home" }),
              href: "/",
              sort_order: 0,
              visible: 1,
              devices: "all",
              auth_state: "all",
            },
            {
              id: "community",
              labels: JSON.stringify({ "zh-CN": "趣社区" }),
              href: "/community",
              sort_order: 1,
              visible: 1,
              devices: "all",
              auth_state: "all",
            },
            {
              id: "apps",
              labels: JSON.stringify({ "zh-CN": "Web3 App", en: "Web3 App" }),
              href: "/apps",
              sort_order: 2,
              visible: 1,
              devices: "all",
              auth_state: "all",
            },
          ],
        }),
      }),
      batch: async () => [],
    } as unknown as D1Like;
    const ko = await getNavItems(db, "ko");
    expect(ko[0].label).toBe("Home");
    expect(ko[1].label).toBe("펀 커뮤니티");
    expect(ko.map((i) => i.label).join("")).not.toMatch(CJK);
    const zh = await getNavItems(db, "zh-CN");
    expect(zh[0].label).toBe("首页");
    expect(zh[1].label).toBe("趣社区");
  });
});

describe("404 / 错误页文案与字典一致", () => {
  it("lib/error-strings.ts 与各语言字典 error 组逐项一致", () => {
    for (const locale of LOCALES) {
      const file = JSON.parse(
        read(`locales/${locale}.json`),
      ) as Record<string, Record<string, string>>;
      const s = ERROR_STRINGS[locale as Locale];
      for (const key of [
        "title",
        "body",
        "retry",
        "notFoundTitle",
        "notFoundBody",
        "backHome",
      ] as const) {
        expect(s[key], `${locale}.error.${key}`).toBe(file.error[key]);
      }
    }
  });

  it("404/错误页与铃铛、价格板源码（去注释后）无硬编码中文", () => {
    for (const p of [
      "app/[locale]/not-found.tsx",
      "app/not-found.tsx",
      "app/[locale]/error.tsx",
      "app/error.tsx",
      "components/NotificationBell.tsx",
      "components/PriceBoard.tsx",
    ]) {
      const code = stripComments(read(p));
      expect(CJK.test(code), `${p} 去注释后不应含中文`).toBe(false);
    }
  });
});
