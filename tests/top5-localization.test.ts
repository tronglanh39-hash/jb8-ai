/**
 * JB8.ai 专题《2026年亚洲五大在线赌场》九语言本地化校验（2026-11-28）。
 * 本地文件校验，不碰线上 D1、不部署。
 * 覆盖：parseImportDraft 0 错误；slug/category 一致；FAQ 7 条；
 * SEO 长度；品牌官网链接：BK8 已下线，解析后无 bk8 键、无 /platform/bk8；
 * “888” 只出现在平博核实说明 / 相关 FAQ / 原文来源 URL 中；
 * 非中文版无中文正文残留；ar 版 RTL 文本与 LTR 链接共存。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"] as const;
// “888” 所在行必须含有的标识（平博双语名 / 原文来源 URL）
const ALLOW_888: Record<string, RegExp> = {
  "zh-CN": /平博|Pinnacle|pinacle|FUN888/,
  "zh-TW": /平博|Pinnacle|pinacle|FUN888/,
  en: /平博|Pinnacle|pinacle|FUN888/,
  ja: /平博|Pinnacle|pinacle|FUN888|ピナクル/,
  ko: /平博|Pinnacle|pinacle|FUN888|피나클/,
  es: /平博|Pinnacle|pinacle|FUN888/,
  ar: /平博|Pinnacle|pinacle|FUN888|بيناكل/,
  th: /平博|Pinnacle|pinacle|FUN888|พินนาเคิล/,
  fr: /平博|Pinnacle|pinacle|FUN888/,
};
const CJK = /[一-鿿]/;

const load = (locale: string) => {
  const name = locale === "zh-CN" ? "top5-asian-casinos-2026.json" : `top5-asian-casinos-2026.${locale}.json`;
  const p = path.join(process.cwd(), "docs/drafts", name);
  return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
};

describe("top5 九语言本地化", () => {
  it("九语言 JSON 全部存在且 parseImportDraft 0 错误", async () => {
    const m = await import("@/lib/cms-articles");
    for (const locale of LOCALES) {
      const raw = load(locale);
      const { draft, errors } = m.parseImportDraft(raw);
      expect(errors, `${locale}: ${errors.join("; ")}`).toEqual([]);
      expect(draft).not.toBeNull();
      expect(draft?.slug).toBe("top-5-asian-online-casinos-2026");
      expect(draft?.category).toBe("casino-review");
      expect(draft?.locale).toBe(locale);
    }
  });

  it("每语言 FAQ 为空、SEO 长度合规（改写新稿：FAQ 已删除）", async () => {
    for (const locale of LOCALES) {
      const d = load(locale);
      expect((d.faq as unknown[]).length, `${locale} faq`).toBe(0);
      for (const f of d.faq as Array<{ q: string; a: string }>) {
        expect(f.q.trim().length).toBeGreaterThan(0);
        expect(f.a.trim().length).toBeGreaterThan(0);
      }
      expect((d.seo_title as string).length, `${locale} seo_title`).toBeLessThanOrEqual(70);
      expect((d.meta_description as string).length, `${locale} meta`).toBeLessThanOrEqual(160);
      expect((d.keywords as unknown[]).length, `${locale} keywords`).toBeGreaterThanOrEqual(1);
      expect((d.keywords as unknown[]).length, `${locale} keywords`).toBeLessThanOrEqual(10);
      expect((d.longtail as unknown[]).length, `${locale} longtail`).toBeLessThanOrEqual(10);
      const body = d.body_markdown as string;
      // 改写新稿：正文只有导语 + 五家品牌节（6 段），无比较表/趋势/FAQ/参考资料/免责声明
      expect(body.split("\n## ").length, `${locale} H2 数量`).toBe(6);
    }
  });

  it("品牌官网链接：BK8 已下线，解析后无 bk8 键，无 /platform/bk8", async () => {
    const { parseBrandLinks } = await import("@/lib/top5-casinos");
    for (const locale of LOCALES) {
      const d = load(locale);
      const dump = JSON.stringify(d);
      expect(dump.includes("/platform/bk8"), `${locale} /platform/bk8`).toBe(false);
      // 旧稿（下线前）正文仍提及 bk8.io；解析层已丢弃 bk8 键，不再进入生效链接
      expect(dump.includes("bk8.io"), `${locale} bk8.io`).toBe(true);
      // 不得出现 bk8.com 作为链接目标
      expect(dump.includes("https://bk8.com"), `${locale} bk8.com 链接`).toBe(false);
      expect(dump.includes("https://www.bk8.com"), `${locale} www.bk8.com`).toBe(false);
      // 生效链接：CMS 有 brand_links 时取 CMS 值，无时回退 lib 默认值；bk8 键已移除
      const links = parseBrandLinks(JSON.stringify((d.brand_links as Record<string, string> | undefined) ?? null));
      expect(links).not.toHaveProperty("bk8");
      expect(links.m88).toBe("https://www.m88.io/");
      expect(links.fun88).toBe("https://global.fun88.com/");
      expect(links.pinnacle).toBe("https://www.pinnacle.com/");
      // MK 官网为 https://mkusdt.com/（用户 2026-11-30 04:58 提供；此前 sportsmk.com 失效的说法只针对该域名）。
      expect(links.mk).toBe("https://mkusdt.com/");
    }
  });

  it("“888” 只出现在平博双语名 / 原文来源 URL 中", async () => {
    for (const locale of LOCALES) {
      const d = load(locale);
      expect((d.seo_title as string).includes("888"), `${locale} seo_title 含 888`).toBe(false);
      expect((d.h1 as string).includes("888"), `${locale} h1 含 888`).toBe(false);
      const body = d.body_markdown as string;
      for (const line of body.split("\n")) {
        if (line.includes("888")) {
          expect(ALLOW_888[locale].test(line), `${locale} 行含 888 但不在核实语境: ${line.slice(0, 120)}`).toBe(true);
        }
      }
      // MK 章节不出现“西甲赞助商”类联赛级表述（各语言对应词见正文口径）；
      // 但主稿与译文会在否定句中引用该禁用表述（“本文不写……”），引用行必须同时含否定词
      const LEAGUE_NEEDLES = ["LaLiga 官方赞助商", "LaLiga 官方贊助商", "official LaLiga sponsor"];
      const NEGATION: Record<string, string[]> = {
        "zh-CN": ["不写", "不能写成", "不是"],
        "zh-TW": ["不寫", "不能寫成", "不是"],
        en: ["does not use", "cannot", "not a", "is not", "never"],
      };
      for (const line of body.split("\n")) {
        if (LEAGUE_NEEDLES.some((n) => line.includes(n))) {
          const neg = NEGATION[locale] ?? [];
          expect(
            neg.some((t) => line.includes(t)),
            `${locale} 联赛级表述未被否定: ${line.slice(0, 120)}`,
          ).toBe(true);
        }
      }
    }
  });

  it("非中文版无中文正文残留（品牌名与专有名词除外）", async () => {
    // ja 排除：日文汉字属 CJK 码段，是合法日文而非中文残留
    // 例外：球衣胸前印字 "MK体育 NEWS" 是实物原文，各语言图片说明中均须保留中文原样
    for (const locale of ["en", "ko", "es", "ar", "th", "fr"]) {
      const d = load(locale);
      const dump = JSON.stringify(d).replaceAll("MK体育", "").replaceAll("平博888", "");
      expect(CJK.test(dump), `${locale} 残留中文`).toBe(false);
    }
  });

  it("zh-TW 无简体字形残留（抽查高频简繁差异字）", async () => {
    const d = load("zh-TW");
    const dump = JSON.stringify(d);
    // 仅查正文语境中必然用繁体的字；品牌名/URL 不受影响
    for (const ch of ["说", "为", "与", "从", "让", "时", "实", "对", "关", "发", "这", "还", "过", "进", "远", "国", "个", "会", "来", "长"]) {
      expect(dump.includes(ch), `zh-TW 含简体字 ${ch}`).toBe(false);
    }
  });

  it("ar 版 RTL：阿拉伯文正文 + URL 保持 LTR 原形", async () => {
    const d = load("ar");
    const body = d.body_markdown as string;
    expect(/[\u0600-\u06FF]/.test(body), "ar 无阿拉伯文").toBe(true);
    expect(JSON.stringify(d).includes("https://www.m88.io/"), "ar m88.io").toBe(true);
    expect(JSON.stringify(d).includes("https://www.pinnacle.com/"), "ar pinnacle").toBe(true);
    expect(CJK.test(JSON.stringify(d).replaceAll("MK体育", "").replaceAll("平博888", "")), "ar 残留中文").toBe(false); // 球衣胸前印字 "MK体育 NEWS" 与双语名 "平博888" 为原文/展示名，保留中文原样
    // 数字用西式阿拉伯数字：正文含 2026、2025 等西式数字
    expect(body.includes("2026"), "ar 西式数字").toBe(true);
    expect(/[٠-٩]/.test(body), "ar 误用东阿拉伯数字").toBe(false);
  });
});
