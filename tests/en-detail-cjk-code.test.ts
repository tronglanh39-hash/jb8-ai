/**
 * 英文详情页 8 处 CJK 翻译覆盖代码 lane 定向测试（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖 8 个逻辑来源：
 *  ① operator / ④ license_text / ⑥ fund_risk_note —
 *    getPublishedDetail 译文覆盖（en 取译文、zh-CN 与无 locale 回中文原文）；
 *  ⑤ license_status / ⑧ grade scale D label —
 *    前端词典映射（10 语齐全；ko/th/es/fr/ar/ru 值无 CJK，与 i18n-keys 同口径）；
 *  ② source_name — translations_json en.sourceName 合并 + 逐字段回退；
 *  ③ account handle — listPublishedUpdates locale 覆盖 + 回退；
 *  ⑦ history dataSource — 静态 JSON dataSourceI18n + localizedDataSource 回退。
 * 源值一律不改：中文页 8 处逐字不变（zh-CN / 无 locale 断言即覆盖）。
 * 模式与 tests/evaluation-translations.test.ts 相同：共享 fake-d1 内存库。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, makeD1 } = await import("./fake-d1");
import { getPublishedDetail } from "@/lib/evaluation";
import { buildEvaluationLabels } from "@/components/evaluation/labels";
import { localizedDataSource } from "@/components/evaluation/history-labels";
import { getBrandHistory } from "@/lib/evaluation-history";
import { listPublishedUpdates } from "@/lib/evaluation-updates";
import { listPublishedMajorEvents, localizeSourceName } from "@/lib/platform-events";

const readSql = (name: string) =>
  fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;

const OPERATOR_ZH = "Nest Exchange Ltd（ADGM 监管结构）";
const OPERATOR_EN = "Nest Exchange Ltd (ADGM regulatory structure)";
const LICENSE_TEXT_ZH = "阿布扎比 ADGM FSRA 监管；另 15 个司法辖区注册/牌照";
const LICENSE_TEXT_EN =
  "Regulated by ADGM FSRA in Abu Dhabi; registered/licensed in 15 other jurisdictions";
const FUND_RISK_NOTE_ZH =
  "规模最大、PoR 与 SAFU 俱全，但 2026 年 10 月热钱包被盗约 63 亿美元，风险主要来自监管与安全事件。";
const FUND_RISK_NOTE_EN =
  "The largest by scale, with PoR and SAFU both in place, but about $6.3B was stolen from hot wallets in October 2026; risks mainly come from regulatory and security incidents.";
const HANDLE_ZH = "Binance 公告、Binance Academy、Binance Research";
const HANDLE_EN = "Binance Announcements, Binance Academy, Binance Research";
const SOURCE_NAME_ZH = "美国司法部";
const SOURCE_NAME_EN = "U.S. Department of Justice";
const DATA_SOURCE_ZH =
  "公开信息与宣传资料：JB8.ai 网络信息收集 PLATFORM_INFO.md（2026-12-01），cex-a.md、cex-b.md";
const DATA_SOURCE_EN =
  "Public information and promotional materials: JB8.ai web intelligence collection, PLATFORM_INFO.md (2026-12-01), cex-a.md, cex-b.md";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const CJK = /[\u4e00-\u9fff]/;
const DICT_KEYS = [
  "licenseStatusVerifiable",
  "licenseStatusPartiallyVerifiable",
  "licenseStatusQuestionable",
  "licenseStatusPending",
  "licenseStatusNotFound",
  "gradeBelow60",
];

describe("英文详情页 8 处 CJK 翻译覆盖（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(readSql("migration-063-six-dim-evaluation-20261201.sql"));
    db.exec(readSql("migration-064-six-dim-evaluation-meta-notes-20261201.sql"));
    db.exec(readSql("migration-066-evaluation-updates-20261201.sql"));
    db.exec(readSql("migration-071-platform-major-events-20261201.sql"));
    db.exec(readSql("migration-074-evaluation-translations-20261202.sql"));
    db.exec(readSql("migration-076-major-events-translations-20261202.sql"));
    // 最小 cex 模块：D 档 label 保持中文原文「60以下」（源值不改，词典层映射）。
    db.prepare(
      `INSERT OR REPLACE INTO evaluation_modules (module, name, dimensions_json, grade_scale_json, fund_ref_weights_json, status)
       VALUES ('cex', 'CEX', '[{"key":"license","name":"合规与牌照","weight":20},{"key":"funds","name":"资金安全","weight":20}]', '[{"grade":"A","min":85,"label":"85+"},{"grade":"B","min":70,"label":"70-74.9"},{"grade":"C","min":60,"label":"60-64.9"},{"grade":"D","min":0,"label":"60以下"}]', NULL, 'active')`,
    ).run();
    db.prepare(
      `INSERT INTO evaluation_meta (platform_slug, module, composite, grade, intro, operator, license_text, license_status, fund_risk, fund_risk_note, status, published_version)
       VALUES ('binance', 'cex', 83.0, 'A-', '币安中文介绍', '${OPERATOR_ZH}', '${LICENSE_TEXT_ZH}', '部分可核验', '中低', '${FUND_RISK_NOTE_ZH}', 'published', 1)`,
    ).run();
    db.prepare(
      `INSERT INTO evaluation_scores (platform_slug, module, dimension_key, score, evidence, source)
       VALUES ('binance', 'cex', 'license', 85, '中文证据 license', 'test'), ('binance', 'cex', 'funds', 80, '中文证据 funds', 'test')`,
    ).run();
    // binance/en 三字段 + 账号 handle 译文行（与生产写库同一批值）。
    for (const [field, text] of [
      ["operator", OPERATOR_EN],
      ["license_text", LICENSE_TEXT_EN],
      ["fund_risk_note", FUND_RISK_NOTE_EN],
      ["account_handle:1", HANDLE_EN],
    ] as const) {
      db.prepare(
        `INSERT OR IGNORE INTO evaluation_translations (entity_type, entity_key, module, field, locale, text, status, source)
         VALUES ('brand', 'binance', 'cex', ?, 'en', ?, 'published', 'en-detail-cjk-20261202')`,
      ).run(field, text);
    }
    // 账号 1（binance blog）+ 3 条已发布动态（生产 id 65/83/88 同口径）。
    db.prepare(
      `INSERT INTO evaluation_accounts (id, platform_slug, module, channel, handle, url, display_name)
       VALUES (1, 'binance', 'cex', 'blog', ?, 'https://www.binance.com/blog', ?)`,
    ).run(HANDLE_ZH, HANDLE_ZH);
    for (const [id, at] of [
      [65, "2026-12-01T10:00:00Z"],
      [83, "2026-12-01T11:00:00Z"],
      [88, "2026-12-01T12:00:00Z"],
    ] as const) {
      db.prepare(
        `INSERT INTO evaluation_updates (id, platform_slug, module, account_id, channel, kind, title, summary, url, published_at, status, sort_order, is_pinned)
         VALUES (?, 'binance', 'cex', 1, 'blog', 'official', ?, '摘要', ?, ?, 'published', 0, 0)`,
      ).run(id, `动态${id}`, `https://www.binance.com/blog/${id}`, at);
    }
    // 重大事件 id 13：translations_json 含 en.sourceName（与生产写库后一致）。
    db.prepare(
      `INSERT INTO platform_major_events (id, platform_slug, title, summary, event_type, source_name, source_url, published_at, status, sort_order, is_pinned, translations_json)
       VALUES (13, 'binance', '币安认罪和解', '中文摘要', 'regulatory', ?, 'https://www.justice.gov/binance', '2023-11-21T00:00:00Z', 'published', 0, 0, ?)`,
    ).run(
      SOURCE_NAME_ZH,
      JSON.stringify({
        en: {
          title: "Binance pleads guilty and reaches $4.3B settlement with U.S. DOJ",
          summary: "Binance admitted to violating the Bank Secrecy Act.",
          sourceName: SOURCE_NAME_EN,
        },
      }),
    );
  });

  it("①④⑥ getPublishedDetail：en 取三字段译文，源值仍为中文枚举/原文", async () => {
    const d1 = makeD1(db);
    const en = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(en?.operator).toBe(OPERATOR_EN);
    expect(en?.licenseText).toBe(LICENSE_TEXT_EN);
    expect(en?.fundRiskNote).toBe(FUND_RISK_NOTE_EN);
    // license_status 是枚举、走词典不在数据层：数据层仍为中文原值。
    expect(en?.licenseStatus).toBe("部分可核验");
    // grade scale D label 源值仍为中文（词典层映射，不改库）。
    expect(en?.moduleDef.gradeScale.find((g) => g.grade === "D")?.label).toBe("60以下");
  });

  it("①④⑥ getPublishedDetail：zh-CN 与无 locale 时 8 处中文原文逐字不变", async () => {
    const d1 = makeD1(db);
    const zh = await getPublishedDetail(d1, "cex", "binance", "zh-CN");
    expect(zh?.operator).toBe(OPERATOR_ZH);
    expect(zh?.licenseText).toBe(LICENSE_TEXT_ZH);
    expect(zh?.fundRiskNote).toBe(FUND_RISK_NOTE_ZH);
    expect(zh?.licenseStatus).toBe("部分可核验");
    const noLocale = await getPublishedDetail(d1, "cex", "binance");
    expect(noLocale?.operator).toBe(OPERATOR_ZH);
    expect(noLocale?.licenseText).toBe(LICENSE_TEXT_ZH);
    expect(noLocale?.fundRiskNote).toBe(FUND_RISK_NOTE_ZH);
  });

  it("⑤⑧ 词典映射：en/zh-CN 的 licenseStatusValues 与 gradeScaleLabels", () => {
    const pickFrom = (locale: string) => (path: string, fallback: string) => {
      const [section, key] = path.split(".");
      return readJson(locale)[section]?.[key] ?? fallback;
    };
    const en = buildEvaluationLabels(pickFrom("en"));
    expect(en.licenseStatusValues["部分可核验"]).toBe("Partially verifiable");
    expect(en.licenseStatusValues["可核验"]).toBe("Verifiable");
    expect(en.licenseStatusValues["存疑"]).toBe("Questionable");
    expect(en.licenseStatusValues["待核验"]).toBe("Pending verification");
    expect(en.licenseStatusValues["未查到"]).toBe("Not found");
    expect(en.gradeScaleLabels["60以下"]).toBe("Below 60");
    // fundRisk 映射回归：不受本次改动影响。
    expect(en.fundRiskValues["中低"]).toBe("Low");
    const zh = buildEvaluationLabels(pickFrom("zh-CN"));
    expect(zh.licenseStatusValues["部分可核验"]).toBe("部分可核验");
    expect(zh.gradeScaleLabels["60以下"]).toBe("60以下");
    expect(zh.fundRiskValues["中低"]).toBe("中低");
  });

  it("⑤⑧ 词典 10 语齐全：6 键全在，ko/th/es/fr/ar/ru 值无 CJK", () => {
    for (const locale of LOCALES) {
      const ev = readJson(locale).evaluation;
      for (const key of DICT_KEYS) {
        expect(ev[key], `${locale}.evaluation.${key} 缺 key`).toBeTruthy();
      }
    }
    for (const locale of ["ko", "th", "es", "fr", "ar", "ru"] as const) {
      const ev = readJson(locale).evaluation;
      for (const key of DICT_KEYS) {
        expect(CJK.test(ev[key]), `${locale}.evaluation.${key} 不应含汉字: ${ev[key]}`).toBe(false);
      }
    }
    // 缺 key 时英文兜底：pick 回 fallback，映射仍为英文值。
    const labels = buildEvaluationLabels((_path, fallback) => fallback);
    expect(labels.licenseStatusValues["部分可核验"]).toBe("Partially verifiable");
    expect(labels.gradeScaleLabels["60以下"]).toBe("Below 60");
  });

  it("② localizeSourceName：en 取 sourceName，缺译文/非法 JSON 回中文原文", () => {
    const withName = JSON.stringify({ en: { title: "T", summary: "S", sourceName: SOURCE_NAME_EN } });
    expect(localizeSourceName(SOURCE_NAME_ZH, withName, "en")).toBe(SOURCE_NAME_EN);
    expect(localizeSourceName(SOURCE_NAME_ZH, withName, "zh-CN")).toBe(SOURCE_NAME_ZH);
    expect(localizeSourceName(SOURCE_NAME_ZH, withName, null)).toBe(SOURCE_NAME_ZH);
    const withoutName = JSON.stringify({ en: { title: "T", summary: "S" } });
    expect(localizeSourceName(SOURCE_NAME_ZH, withoutName, "en")).toBe(SOURCE_NAME_ZH);
    expect(localizeSourceName(SOURCE_NAME_ZH, JSON.stringify({ ko: { sourceName: "미 법무부" } }), "en")).toBe(
      SOURCE_NAME_ZH,
    );
    expect(localizeSourceName(SOURCE_NAME_ZH, "{nope", "en")).toBe(SOURCE_NAME_ZH);
  });

  it("② listPublishedMajorEvents：en 取 sourceName 译文，zh-CN 回原文", async () => {
    const d1 = makeD1(db);
    const en = await listPublishedMajorEvents(d1, { brand: "binance", limit: 5, locale: "en" });
    expect(en.items).toHaveLength(1);
    expect(en.items[0].sourceName).toBe(SOURCE_NAME_EN);
    expect(en.items[0].title).toBe("Binance pleads guilty and reaches $4.3B settlement with U.S. DOJ");
    const zh = await listPublishedMajorEvents(d1, { brand: "binance", limit: 5, locale: "zh-CN" });
    expect(zh.items[0].sourceName).toBe(SOURCE_NAME_ZH);
    expect(zh.items[0].title).toBe("币安认罪和解");
  });

  it("③ listPublishedUpdates：en 取 handle 译文，zh-CN 与无 locale 回中文原文", async () => {
    const d1 = makeD1(db);
    const en = await listPublishedUpdates(d1, { brand: "binance", module: "cex", limit: 5, locale: "en" });
    expect(en.items).toHaveLength(3);
    for (const item of en.items) expect(item.accountHandle).toBe(HANDLE_EN);
    const zh = await listPublishedUpdates(d1, { brand: "binance", module: "cex", limit: 5, locale: "zh-CN" });
    for (const item of zh.items) expect(item.accountHandle).toBe(HANDLE_ZH);
    const noLocale = await listPublishedUpdates(d1, { brand: "binance", module: "cex", limit: 5 });
    for (const item of noLocale.items) expect(item.accountHandle).toBe(HANDLE_ZH);
  });

  it("③ listPublishedUpdates：无译文语种回中文原文（ko 无 account_handle 行）", async () => {
    const d1 = makeD1(db);
    const ko = await listPublishedUpdates(d1, { brand: "binance", module: "cex", limit: 5, locale: "ko" });
    expect(ko.items).toHaveLength(3);
    for (const item of ko.items) expect(item.accountHandle).toBe(HANDLE_ZH);
  });

  it("⑦ history dataSource：cex binance 有 en 译文，缺语种回中文原文", () => {
    const entries = getBrandHistory("cex", "binance");
    expect(entries.length).toBeGreaterThan(0);
    const brand = entries[0].brand;
    expect(brand.dataSource).toBe(DATA_SOURCE_ZH);
    expect(brand.dataSourceI18n?.en).toBe(DATA_SOURCE_EN);
    expect(localizedDataSource(brand, "en")).toBe(DATA_SOURCE_EN);
    expect(localizedDataSource(brand, "zh-CN")).toBe(DATA_SOURCE_ZH);
    expect(localizedDataSource(brand, "ko")).toBe(DATA_SOURCE_ZH);
    expect(localizedDataSource(brand, null)).toBe(DATA_SOURCE_ZH);
    // betting stake 现已有 en 译文（en-detail-cjk-residuals lane 补齐），取英文；
    // 缺语种仍回中文原文。无 i18n 回退路径由 ko/null 断言覆盖。
    const stake = getBrandHistory("betting", "stake")[0].brand;
    expect(stake.dataSourceI18n?.en).toBe("PDF: 17 Crypto Casinos 6D In-Depth Review v3 (2026-11-30)");
    expect(localizedDataSource(stake, "en")).toBe(
      "PDF: 17 Crypto Casinos 6D In-Depth Review v3 (2026-11-30)",
    );
    expect(localizedDataSource(stake, "ko")).toBe(stake.dataSource);
  });
});
