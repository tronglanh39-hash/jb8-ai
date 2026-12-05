/**
 * 评测内容译文落地实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：迁移 074 建表 + 72 行种子（无 fund_risk 行）+ 幂等重跑 →
 * getEvalTranslations（品牌/快照 scope、zh-CN 与缺表回空 Map）→
 * getPublishedDetail locale 覆盖（intro / 受限标签 / evidence，缺译文回中文）→
 * 管理 API GET 筛选 + PUT upsert（fund_risk 拒绝、非法语种拒绝、写审计）→
 * 词典 fundRisk* 10 语种齐全 + buildEvaluationLabels 映射。
 * 模式与 tests/evaluation-admin.test.ts 相同：共享 fake-d1 内存库 + 直接
 * 调用路由处理器。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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

const { db, cookieJar, makeD1 } = await import("./fake-d1");
import { getPublishedDetail } from "@/lib/evaluation";
import {
  getEvalTranslations,
  getBrandTranslation,
  getHistorySnapshotNote,
} from "@/lib/evaluation-translations";
import { buildEvaluationLabels } from "@/components/evaluation/labels";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "PUT") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
const readSql = (name: string) =>
  fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");

const P4 = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), "../data-files/six-dim-impl-20261201/eval-i18n-translations-20261201.json"),
    "utf8",
  ),
) as { P4_fund_risk_values: { values: Record<string, Record<string, string>> } };
const FUND_RISK_KEYS: Array<[string, string]> = [
  ["中低", "fundRiskLow"],
  ["中", "fundRiskMedium"],
  ["中高", "fundRiskMediumHigh"],
  ["高", "fundRiskHigh"],
  ["极高", "fundRiskVeryHigh"],
];
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

describe("评测内容译文落地（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(readSql("migration-063-six-dim-evaluation-20261201.sql"));
    db.exec(readSql("migration-064-six-dim-evaluation-meta-notes-20261201.sql"));
    db.exec(readSql("migration-074-evaluation-translations-20261202.sql"));
    // 最小 cex 模块 + binance 已发布行（中文原文），供 locale 覆盖测试。
    db.prepare(
      `INSERT OR REPLACE INTO evaluation_modules (module, name, dimensions_json, grade_scale_json, fund_ref_weights_json, status)
       VALUES ('cex', 'CEX', '[{"key":"license","name":"合规与牌照","weight":20},{"key":"funds","name":"资金安全","weight":20}]', '[{"grade":"A","min":85,"label":"A"}]', NULL, 'active')`,
    ).run();
    db.prepare(
      `INSERT INTO evaluation_meta (platform_slug, module, composite, grade, intro, fund_risk, status, published_version)
       VALUES ('binance', 'cex', 83.0, 'A-', '币安中文介绍', '中低', 'published', 1)`,
    ).run();
    db.prepare(
      `INSERT INTO evaluation_scores (platform_slug, module, dimension_key, score, evidence, source)
       VALUES ('binance', 'cex', 'license', 85, '中文证据 license', 'test'), ('binance', 'cex', 'funds', 80, '中文证据 funds', 'test')`,
    ).run();
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(
      setup.POST(
        req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" }) }),
      ),
    );
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(
      login.POST(
        req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", password: "Test1234" }) }),
      ),
    );
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("074：建表 + 72 行种子，无 fund_risk 行；重跑 0 变更", () => {
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations")).toBe(72);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'fund_risk'")).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'brand'")).toBe(63);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'history_snapshot'")).toBe(9);
    expect(
      count("SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'index' AND name = 'idx_eval_translations_lookup'"),
    ).toBe(1);
    db.exec(readSql("migration-074-evaluation-translations-20261202.sql"));
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations")).toBe(72);
  });

  it("getEvalTranslations：品牌 scope 取到种子；zh-CN 与未知品牌回空", async () => {
    const d1 = makeD1(db);
    const en = await getEvalTranslations(d1, "en", { kind: "brand", entityKey: "binance", module: "cex" });
    expect(en.size).toBe(1);
    expect(getBrandTranslation(en, "binance", "cex", "intro")).toContain("world's largest");
    const ja = await getEvalTranslations(d1, "ja", { kind: "brand", entityKey: "binance", module: "cex" });
    expect(getBrandTranslation(ja, "binance", "cex", "intro")).toContain("取引量世界最大");
    expect((await getEvalTranslations(d1, "zh-CN", { kind: "brand", entityKey: "binance", module: "cex" })).size).toBe(0);
    expect((await getEvalTranslations(d1, "en", { kind: "brand", entityKey: "okx", module: "cex" })).size).toBe(0);
    expect((await getEvalTranslations(null, "en", { kind: "brand", entityKey: "binance", module: "cex" })).size).toBe(0);
  });

  it("getEvalTranslations：快照 scope 取到 P6 note；缺表回空 Map 不抛错", async () => {
    const d1 = makeD1(db);
    const en = await getEvalTranslations(d1, "en", { kind: "history_snapshot", entityKey: "2026-11-30" });
    expect(getHistorySnapshotNote(en, "2026-11-30")).toContain("Baseline snapshot");
    const emptyDb = new DatabaseSync(":memory:");
    const emptyD1 = makeD1(emptyDb);
    expect(
      (await getEvalTranslations(emptyD1, "en", { kind: "brand", entityKey: "binance", module: "cex" })).size,
    ).toBe(0);
  });

  it("getPublishedDetail：locale=en 覆盖 intro；无 locale 与缺译文回中文", async () => {
    const d1 = makeD1(db);
    const en = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(en?.intro).toContain("world's largest");
    const zh = await getPublishedDetail(d1, "cex", "binance");
    expect(zh?.intro).toBe("币安中文介绍");
    // ko 有 intro 种子；fr 无 binance restricted_note 种子（本批只有 stake），回中文。
    const ko = await getPublishedDetail(d1, "cex", "binance", "ko");
    expect(ko?.intro).toContain("거래량 기준 세계 최대");
    expect(ko?.restrictedNote).toBeNull();
  });

  it("getPublishedDetail：evidence:<dimKey> 有种子即覆盖，无种子回中文", async () => {
    const d1 = makeD1(db);
    const before = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(before?.dimensions.find((d) => d.key === "license")?.evidence).toBe("中文证据 license");
    db.prepare(
      `INSERT INTO evaluation_translations (entity_type, entity_key, module, field, locale, text)
       VALUES ('brand', 'binance', 'cex', 'evidence:license', 'en', 'English evidence for license')`,
    ).run();
    const after = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(after?.dimensions.find((d) => d.key === "license")?.evidence).toBe("English evidence for license");
    expect(after?.dimensions.find((d) => d.key === "funds")?.evidence).toBe("中文证据 funds");
  });

  it("getPublishedDetail：license_note / rewards_note / market_share_note / fund_ref_note 有种子即覆盖，无种子回中文", async () => {
    const d1 = makeD1(db);
    db.prepare(
      `UPDATE evaluation_meta SET license_note = '中文牌照备注', rewards_note = '中文奖励备注', market_share_note = '中文市占备注', fund_ref_note = '中文资金备注' WHERE platform_slug = 'binance'`,
    ).run();
    const before = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(before?.licenseNote).toBe("中文牌照备注");
    expect(before?.rewardsNote).toBe("中文奖励备注");
    expect(before?.marketShareNote).toBe("中文市占备注");
    expect(before?.fundRefNote).toBe("中文资金备注");
    db.prepare(
      `INSERT INTO evaluation_translations (entity_type, entity_key, module, field, locale, text)
       VALUES ('brand', 'binance', 'cex', 'license_note', 'en', 'English license note'),
              ('brand', 'binance', 'cex', 'rewards_note', 'en', 'English rewards note'),
              ('brand', 'binance', 'cex', 'market_share_note', 'en', 'English market share note'),
              ('brand', 'binance', 'cex', 'fund_ref_note', 'en', 'English fund ref note')`,
    ).run();
    const after = await getPublishedDetail(d1, "cex", "binance", "en");
    expect(after?.licenseNote).toBe("English license note");
    expect(after?.rewardsNote).toBe("English rewards note");
    expect(after?.marketShareNote).toBe("English market share note");
    expect(after?.fundRefNote).toBe("English fund ref note");
  });

  it("管理 API GET：列表 + locale/entityType 筛选 + 分页", async () => {
    const route = await import("@/app/api/admin/evaluation/translations/route");
    const all = await call(route.GET(req("/api/admin/evaluation/translations?page=1&limit=20")));
    expect(all.status).toBe(200);
    const d = all.body.data as { total: number; items: unknown[]; pages: number };
    expect(d.total).toBe(count("SELECT COUNT(*) AS c FROM evaluation_translations"));
    expect(d.items.length).toBe(Math.min(20, d.total));
    const en = await call(route.GET(req("/api/admin/evaluation/translations?locale=en&page=1&limit=100")));
    const de = en.body.data as { total: number; items: Array<Record<string, unknown>> };
    expect(de.total).toBe(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE locale = 'en'"));
    expect(de.items.every((r) => r.locale === "en")).toBe(true);
    const brand = await call(route.GET(req("/api/admin/evaluation/translations?entityType=history_snapshot&page=1&limit=100")));
    expect((brand.body.data as { total: number }).total).toBe(9);
  });

  it("管理 API PUT：新建 + 修改 + 写审计；fund_risk 与非法语种拒绝", async () => {
    const route = await import("@/app/api/admin/evaluation/translations/route");
    const created = await call(
      route.PUT(
        json({ entityType: "brand", entityKey: "okx", module: "cex", field: "intro", locale: "en", text: "OKX intro EN" }),
      ),
    );
    expect(created.status).toBe(200);
    expect((created.body.data as { created: boolean }).created).toBe(true);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_key = 'okx'")).toBe(1);
    const updated = await call(
      route.PUT(
        json({ entityType: "brand", entityKey: "okx", module: "cex", field: "intro", locale: "en", text: "OKX intro EN v2", status: "reviewed" }),
      ),
    );
    expect(updated.status).toBe(200);
    expect((updated.body.data as { created: boolean }).created).toBe(false);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_key = 'okx'")).toBe(1);
    const row = db.prepare("SELECT text, status FROM evaluation_translations WHERE entity_key = 'okx'").get() as { text: string; status: string };
    expect(row.text).toBe("OKX intro EN v2");
    expect(row.status).toBe("reviewed");
    expect(
      count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'translation_upsert'"),
    ).toBe(2);
    const fundRisk = await call(
      route.PUT(
        json({ entityType: "fund_risk", entityKey: "中低", module: "", field: "label", locale: "en", text: "Low" }),
      ),
    );
    expect(fundRisk.status).toBe(400);
    const badLocale = await call(
      route.PUT(
        json({ entityType: "brand", entityKey: "okx", module: "cex", field: "intro", locale: "zh-CN", text: "x" }),
      ),
    );
    expect(badLocale.status).toBe(400);
    const badField = await call(
      route.PUT(
        json({ entityType: "brand", entityKey: "okx", module: "cex", field: "licenseText", locale: "en", text: "x" }),
      ),
    );
    expect(badField.status).toBe(400);
    const noteOk = await call(
      route.PUT(
        json({ entityType: "brand", entityKey: "okx", module: "cex", field: "license_note", locale: "en", text: "OKX license note EN" }),
      ),
    );
    expect(noteOk.status).toBe(200);
  });

  it("词典 fundRisk*：10 语种各 5 key，值与 P4 JSON 一致", () => {
    for (const locale of LOCALES) {
      const dict = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8"),
      ) as { evaluation: Record<string, string> };
      // 113 = 104 + 9（评测标签 lane 新增：replay / viewFullReview / dataSource /
      // sourcePublic / sourceThirdParty / sourceUserFeedback / updatedAt /
      // currentDimension / compositeScore；components/evaluation/labels.ts 的
      // buildEvaluationLabels 消费，10 语种均为 113 key）。
      expect(Object.keys(dict.evaluation).length).toBe(113);
      for (const [cn, key] of FUND_RISK_KEYS) {
        expect(dict.evaluation[key]).toBe(P4.P4_fund_risk_values.values[cn][locale]);
      }
    }
  });

  it("buildEvaluationLabels：fundRiskValues 映射（en / zh-CN）", () => {
    const pickEn = (p: string, fb: string) => {
      const dict = JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", "en.json"), "utf8")) as Record<string, Record<string, string>>;
      const [group, key] = p.split(".");
      return dict[group]?.[key] ?? fb;
    };
    const enLabels = buildEvaluationLabels(pickEn);
    expect(enLabels.fundRiskValues["中低"]).toBe("Low");
    expect(enLabels.fundRiskValues["中高"]).toBe("Medium-High");
    expect(enLabels.fundRiskValues["极高"]).toBe("Very High");
    const pickZh = (p: string, fb: string) => {
      const dict = JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", "zh-CN.json"), "utf8")) as Record<string, Record<string, string>>;
      const [group, key] = p.split(".");
      return dict[group]?.[key] ?? fb;
    };
    const zhLabels = buildEvaluationLabels(pickZh);
    expect(zhLabels.fundRiskValues["中低"]).toBe("中低");
    expect(zhLabels.fundRiskValues["极高"]).toBe("极高");
  });
});
