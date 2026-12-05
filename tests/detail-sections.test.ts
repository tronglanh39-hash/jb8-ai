/**
 * D 组详情页三区（2026-11-27，migration-012）实测：
 * 表结构约束 / DB 行读取与英文回退 / 类别共享模板 /
 * 平台个别覆盖 / GMGN 排除 / 覆盖行种子。
 * 内存 D1（node:sqlite）+ migration-012；只用 lib/detail-sections.ts
 * 的公开读取函数，不碰 /admin，不动线上 D1。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

const {
  DETAIL_SECTIONS,
  DETAIL_SECTION_TEMPLATES,
  getPlatformDetailSections,
  getDetailSectionsForPlatform,
  getTemplateSection,
} = await import("@/lib/detail-sections");
import type { Locale } from "@/lib/i18n";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;

function addPlatform(slug: string, name: string, category: string, sortOrder: number) {
  db.prepare(
    "INSERT INTO platforms (id, slug, name, category, official_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(`pl-${slug}`, slug, name, category, `https://example.com/${slug}`, sortOrder);
}

describe("详情页三区（migration-012，内存 D1 实测）", () => {
  beforeAll(() => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-012-detail-sections.sql"), "utf8"));
    for (const [slug, name] of [["cex", "CEX"], ["dex", "Chain DEX"], ["casino", "Crypto Casino"]] as const) {
      db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES (?, ?)").run(slug, name);
    }
    // 注意：platforms 有 UNIQUE(category, sort_order) 部分索引，同类平台须用不同 sort_order，
    // 否则 INSERT OR IGNORE 会静默丢行（曾导致 kraken / gmgn 行缺失）。
    addPlatform("binance", "Binance", "cex", 1);
    addPlatform("kraken", "Kraken", "cex", 2);
    addPlatform("gate-io", "Gate.io", "cex", 3);
    addPlatform("bc-game", "BC.GAME", "casino", 1);
    addPlatform("uniswap", "Uniswap", "dex", 1);
    addPlatform("gmgn", "GMGN", "dex", 2);
  });

  it("表结构：section CHECK 只接受三区；UNIQUE(platform_id, locale, section) 生效", () => {
    expect(() =>
      db.prepare(
        "INSERT INTO platform_detail_sections (id, platform_id, locale, section, body) VALUES ('ds-bad', 'pl-binance', 'en', 'terms', 'x')",
      ).run(),
    ).toThrow();
    db.prepare(
      "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES ('ds-binance-guide-en', 'pl-binance', 'en', 'guide', 'How to use', 'EN guide body.', 1, 'published')",
    ).run();
    expect(() =>
      db.prepare(
        "INSERT INTO platform_detail_sections (id, platform_id, locale, section, body) VALUES ('ds-dup', 'pl-binance', 'en', 'guide', 'dup')",
      ).run(),
    ).toThrow();
  });

  it("DB 行读取：当前语言优先，缺失只回退英文并标注；草稿不返回；未知平台返回空", async () => {
    db.prepare(
      "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES ('ds-binance-guide-zh-CN', 'pl-binance', 'zh-CN', 'guide', '操作指引', '中文指引正文。', 1, 'published')",
    ).run();
    // 草稿行不参与公开读取。
    db.prepare(
      "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES ('ds-binance-risk-zh-CN', 'pl-binance', 'zh-CN', 'risk', '风险披露', '草稿正文。', 2, 'draft')",
    ).run();
    const zh = await getPlatformDetailSections(d1, "binance", "zh-CN");
    expect(zh.map((s) => s.section)).toEqual(["guide"]);
    expect(zh[0].translation_status).toBe("native");
    expect(zh[0].machine_translated).toBe(false);
    expect(zh[0].source).toBe("db");
    // ja 无行 → 只回退 en，带标注，绝不是中文。
    const ja = await getPlatformDetailSections(d1, "binance", "ja");
    expect(ja.map((s) => s.section)).toEqual(["guide"]);
    expect(ja[0].locale).toBe("en");
    expect(ja[0].translation_status).toBe("fallback_en");
    expect(ja[0].fallback_locale).toBe("en");
    expect(ja[0].machine_translated).toBe(true);
    expect(ja[0].body).toBe("EN guide body.");
    // 无行的平台 → 空数组，不编造。
    expect(await getPlatformDetailSections(d1, "uniswap", "en")).toEqual([]);
    expect(await getPlatformDetailSections(d1, "no-such-platform", "en")).toEqual([]);
  });

  it("类别模板：无 DB 行的 DEX 平台九语言均有三区；ko 模板为原文非回退", async () => {
    const ko = await getDetailSectionsForPlatform(d1, "uniswap", "ko", "dex");
    expect(ko.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    expect(ko.every((s) => s.source === "template")).toBe(true);
    expect(ko.every((s) => s.translation_status === "native")).toBe(true);
    expect(ko[0].title).toBe("참여 조건");
    expect(ko[1].body).toContain("슬리피지");
    expect(ko[2].body).toContain("러그풀");
    // 未知语言 → en 模板。
    const xx = await getDetailSectionsForPlatform(d1, "uniswap", "xx", "dex");
    expect(xx.every((s) => s.locale === "en")).toBe(true);
  });

  it("DB 行优先于模板：binance 中文 guide 用 DB 行，其余两区用模板", async () => {
    const zh = await getDetailSectionsForPlatform(d1, "binance", "zh-CN", "cex");
    expect(zh.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    const guide = zh.find((s) => s.section === "guide");
    expect(guide?.source).toBe("db");
    expect(guide?.body).toBe("中文指引正文。");
    expect(zh.find((s) => s.section === "eligibility")?.source).toBe("template");
    expect(zh.find((s) => s.section === "risk")?.source).toBe("template");
  });

  it("平台覆盖：Kraken 中文参与条件写明 18+；ko 读韩文覆盖原文（G 组 2026-11-27 合并 patch-d 其余七语言译文）", async () => {
    const zh = await getDetailSectionsForPlatform(d1, "kraken", "zh-CN", "cex");
    const elig = zh.find((s) => s.section === "eligibility");
    expect(elig?.source).toBe("override");
    expect(elig?.body).toContain("18 岁");
    expect(elig?.body).toContain("Intermediate");
    const ko = await getDetailSectionsForPlatform(d1, "kraken", "ko", "cex");
    const koElig = ko.find((s) => s.section === "eligibility");
    expect(koElig?.source).toBe("override");
    expect(koElig?.locale).toBe("ko");
    expect(koElig?.translation_status).toBe("native");
    expect(koElig?.machine_translated).toBe(false);
    expect(koElig?.body).toContain("만 18세 이상");
    expect(koElig?.body).toContain("Intermediate");
    // Kraken 其余两区仍为 ko 模板原文。
    expect(ko.find((s) => s.section === "guide")?.source).toBe("template");
    expect(ko.find((s) => s.section === "guide")?.translation_status).toBe("native");
  });

  it("GMGN 已取消：无 DB 行时不渲染三区；有 DB 行时只返回该行", async () => {
    expect(await getDetailSectionsForPlatform(d1, "gmgn", "zh-CN", "dex")).toEqual([]);
    db.prepare(
      "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES ('ds-gmgn-risk-en', 'pl-gmgn', 'en', 'risk', 'Risk disclosure', 'GMGN DB row.', 2, 'published')",
    ).run();
    const rows = await getDetailSectionsForPlatform(d1, "gmgn", "zh-CN", "dex");
    expect(rows.map((s) => s.section)).toEqual(["risk"]);
    expect(rows[0].source).toBe("db");
  });

  it("覆盖行种子：2 行写入，Kraken 参与条件中英各 1；重复执行幂等（迁移 072 已删全部 guide/risk 行，种子只剩 eligibility）", async () => {
    const seed = fs.readFileSync(path.join(process.cwd(), "database/seed-detail-sections.sql"), "utf8");
    db.exec(seed);
    db.exec(seed);
    const count = db.prepare("SELECT COUNT(*) AS n FROM platform_detail_sections WHERE id LIKE 'ds-%'").get() as { n: number };
    // ds-binance-*（3 行）+ ds-gmgn-risk-en（1 行）+ 种子 2 行 = 6 行。
    expect(count.n).toBe(6);
    const seedCount = db.prepare(
      "SELECT COUNT(*) AS n FROM platform_detail_sections WHERE id IN ('ds-kraken-eligibility-zh-CN','ds-kraken-eligibility-en')",
    ).get() as { n: number };
    expect(seedCount.n).toBe(2);
    // 种子文件本身不含 GMGN。
    expect(seed).not.toContain("gmgn");
    // 种子写入后 DB 行优先于代码模板：Kraken 中文参与条件来自 DB，含 18 岁要求；英文同理。
    const krakenZh = await getDetailSectionsForPlatform(d1, "kraken", "zh-CN", "cex");
    const eligibilityZh = krakenZh.find((s) => s.section === "eligibility");
    expect(eligibilityZh?.source).toBe("db");
    expect(eligibilityZh?.body).toContain("18 岁");
    const krakenEn = await getDetailSectionsForPlatform(d1, "kraken", "en", "cex");
    const eligibilityEn = krakenEn.find((s) => s.section === "eligibility");
    expect(eligibilityEn?.source).toBe("db");
    expect(eligibilityEn?.body).toContain("18 or older");
  });

  it("模板完整性：六类 × 九语言 × 三区全部非空；标题与正文齐全", () => {
    for (const cat of ["cex", "dex", "casino", "adult-video", "sports-live", "vpn"] as const) {
      for (const locale of LOCALES as unknown as Locale[]) {
        for (const section of DETAIL_SECTIONS) {
          const got = getTemplateSection(cat, locale, section);
          expect(got, `${cat}/${locale}/${section}`).not.toBeNull();
          expect(got?.text.title.trim().length).toBeGreaterThan(0);
          expect(got?.text.body.trim().length).toBeGreaterThan(0);
        }
      }
    }
    expect(Object.keys(DETAIL_SECTION_TEMPLATES)).toEqual(["cex", "dex", "casino", "adult-video", "sports-live", "vpn"]);
  });

  it("D1 不可用时仍可用模板兜底：db=null 返回三区模板", async () => {
    const rows = await getDetailSectionsForPlatform(null, "binance", "zh-CN", "cex");
    expect(rows.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    expect(rows.every((s) => s.source === "template")).toBe(true);
    // 未知分类 + db=null → 空数组，不编造。
    expect(await getDetailSectionsForPlatform(null, "binance", "zh-CN", null)).toEqual([]);
  });
});
