/**
 * 六维英文残留收尾 lane 定向测试（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖两处未闭环：
 *  ① supported_note 译文覆盖 — getPublishedDetail 取 supported_note 译文
 *   （duelbits / stake 的 58 字中文残留根因：此前只有 restricted_note 覆盖）；
 *  ② 国家名本地化 — getPublishedDetail 按 locale 用 Intl.DisplayNames
 *    本地化 evaluation_countries.country_name（译文表 entity_type CHECK
 *    只含 brand / fund_risk / history_snapshot，国家名走译文表需改表 +
 *    迁移，故不用译文表）；zh-CN / 无 locale 回中文原名，无效 ISO 回退。
 * 源值一律不改：中文页国家名与 supportedNote 逐字不变。
 * 模式与 tests/en-detail-cjk-code.test.ts 相同：共享 fake-d1 内存库。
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

const readSql = (name: string) =>
  fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");

const SUPPORTED_NOTE_ZH =
  "持牌本地站市场（独立本地站，非 stake.com 本身；这六国正因有本地站才列入受限名单，请勿误读）";
const SUPPORTED_NOTE_EN =
  "Licensed local-site markets (independent local sites, not stake.com itself; these six countries appear on this site's restricted list precisely because they have local sites - do not misread this)";
const RESTRICTED_NOTE_ZH = "中文受限备注";
const RESTRICTED_NOTE_EN = "English restricted note";

const CJK = /[\u4e00-\u9fff]/;

describe("六维英文残留收尾（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(readSql("migration-063-six-dim-evaluation-20261201.sql"));
    db.exec(readSql("migration-064-six-dim-evaluation-meta-notes-20261201.sql"));
    db.exec(readSql("migration-074-evaluation-translations-20261202.sql"));
    db.prepare(
      `INSERT OR REPLACE INTO evaluation_modules (module, name, dimensions_json, grade_scale_json, fund_ref_weights_json, status)
       VALUES ('betting', 'Betting', '[{"key":"license","name":"合规与牌照","weight":20}]', '[{"grade":"A","min":85,"label":"A"}]', NULL, 'active')`,
    ).run();
    db.prepare(
      `INSERT INTO evaluation_meta (platform_slug, module, composite, grade, intro, restricted_note, supported_note, status, published_version)
       VALUES ('stake', 'betting', 84.6, 'A-', 'Stake 中文介绍', ?, ?, 'published', 1)`,
    ).run(RESTRICTED_NOTE_ZH, SUPPORTED_NOTE_ZH);
    db.prepare(
      `INSERT INTO evaluation_countries (platform_slug, module, country_iso, country_name, status, note, source, version_date)
       VALUES ('stake', 'betting', 'US', '美国', 'restricted', NULL, NULL, '2026-11-30'),
              ('stake', 'betting', 'GB', '英国', 'restricted', NULL, NULL, '2026-11-30'),
              ('stake', 'betting', 'CW', '库拉索', 'restricted', NULL, NULL, '2026-11-30'),
              ('stake', 'betting', 'CA', '加拿大', 'supported', NULL, NULL, '2026-11-30'),
              ('stake', 'betting', 'ZZ', '未知地区', 'restricted', NULL, NULL, '2026-11-30')`,
    ).run();
    for (const [field, text] of [
      ["restricted_note", RESTRICTED_NOTE_EN],
      ["supported_note", SUPPORTED_NOTE_EN],
    ] as const) {
      db.prepare(
        `INSERT OR IGNORE INTO evaluation_translations (entity_type, entity_key, module, field, locale, text, status, source)
         VALUES ('brand', 'stake', 'betting', ?, 'en', ?, 'published', 'six-dim-en-20261203')`,
      ).run(field, text);
    }
  });

  it("① supported_note：en 取译文，zh-CN 与无 locale 回中文原文", async () => {
    const d1 = makeD1(db);
    const en = await getPublishedDetail(d1, "betting", "stake", "en");
    expect(en?.supportedNote).toBe(SUPPORTED_NOTE_EN);
    // restricted_note en 取 074 种子行（本测试 INSERT OR IGNORE 被种子挡住，
    // 与生产行为一致）；只断言取到英文种子，不逐字写死长文案。
    expect(en?.restrictedNote).toContain("Includes Ontario and Alberta");
    const zh = await getPublishedDetail(d1, "betting", "stake", "zh-CN");
    expect(zh?.supportedNote).toBe(SUPPORTED_NOTE_ZH);
    expect(zh?.restrictedNote).toBe(RESTRICTED_NOTE_ZH);
    const noLocale = await getPublishedDetail(d1, "betting", "stake");
    expect(noLocale?.supportedNote).toBe(SUPPORTED_NOTE_ZH);
    expect(noLocale?.restrictedNote).toBe(RESTRICTED_NOTE_ZH);
  });

  it("② 国家名：en 按语种本地化，CJK 为 0；无效 ISO 回退中文原名", async () => {
    const d1 = makeD1(db);
    const en = await getPublishedDetail(d1, "betting", "stake", "en");
    expect(en).not.toBeNull();
    const restrictedByIso = new Map((en?.restricted ?? []).map((e) => [e.iso, e.name]));
    expect(restrictedByIso.get("US")).toBe("United States");
    expect(restrictedByIso.get("GB")).toBe("United Kingdom");
    expect(restrictedByIso.get("CW")).toBe("Curaçao");
    // 无效 ISO：回退中文原名，不输出 Unknown Region。
    expect(restrictedByIso.get("ZZ")).toBe("未知地区");
    const supportedByIso = new Map((en?.supported ?? []).map((e) => [e.iso, e.name]));
    expect(supportedByIso.get("CA")).toBe("Canada");
    for (const e of [...(en?.restricted ?? []), ...(en?.supported ?? [])]) {
      // ZZ 是故意留的无效 ISO 回退用例，中文原名是预期行为，不纳入 CJK 断言。
      if (e.iso === "ZZ") continue;
      expect(e.name).not.toMatch(CJK);
    }
    expect(en?.supportedNote).not.toMatch(CJK);
  });

  it("② 国家名：ko 同样本地化；zh-CN 与无 locale 逐字不变", async () => {
    const d1 = makeD1(db);
    const ko = await getPublishedDetail(d1, "betting", "stake", "ko");
    const koByIso = new Map(
      [...(ko?.restricted ?? []), ...(ko?.supported ?? [])].map((e) => [e.iso, e.name]),
    );
    expect(koByIso.get("US")).toBe("미국");
    expect(koByIso.get("GB")).toBe("영국");
    const zh = await getPublishedDetail(d1, "betting", "stake", "zh-CN");
    const zhByIso = new Map(
      [...(zh?.restricted ?? []), ...(zh?.supported ?? [])].map((e) => [e.iso, e.name]),
    );
    expect(zhByIso.get("US")).toBe("美国");
    expect(zhByIso.get("GB")).toBe("英国");
    expect(zhByIso.get("CW")).toBe("库拉索");
    expect(zhByIso.get("CA")).toBe("加拿大");
    const noLocale = await getPublishedDetail(d1, "betting", "stake");
    const noLocaleByIso = new Map(
      [...(noLocale?.restricted ?? []), ...(noLocale?.supported ?? [])].map((e) => [e.iso, e.name]),
    );
    expect(noLocaleByIso.get("US")).toBe("美国");
    expect(noLocaleByIso.get("CW")).toBe("库拉索");
  });
});
