/**
 * 删除迁移 072 实测（vitest + node:sqlite 内存库）。
 * 覆盖：建表插 29 行样例（guide 18 + risk 11，按真实构成：ESLive guide 9 /
 * risk 9、Gate.io guide 7、BC.GAME risk 2）+ 11 行 eligibility（ESLive 9、
 * Kraken 2）→ 应用迁移 072 → guide/risk 0 残留、eligibility 11 行完好 →
 * 重跑幂等（第二次删 0 行）→ ROLLBACK 文件为空操作说明（含恢复备份指引，
 * 无可执行语句）。
 * 不碰生产 D1、不改任何已应用迁移文件。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const MIGRATION = fs.readFileSync(
  path.join(process.cwd(), "database/migration-072-delete-detail-sections-guide-risk-20261201.sql"),
  "utf8",
);
const ROLLBACK = fs.readFileSync(
  path.join(process.cwd(), "database/migration-072-delete-detail-sections-guide-risk-20261201-ROLLBACK.sql"),
  "utf8",
);
const SCHEMA_012 = fs.readFileSync(
  path.join(process.cwd(), "database/migration-012-detail-sections.sql"),
  "utf8",
);

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"];

function seed(db: DatabaseSync) {
  // 表结构取 migration-012 原文 + migration-029 加的 expires_at 列，与现行生产结构一致。
  // platform_detail_sections.platform_id 外键指向 platforms 表，先建最小 stub 表。
  db.exec("CREATE TABLE IF NOT EXISTS platforms (id TEXT PRIMARY KEY);");
  for (const pid of ["seed_eslive", "seed_gate-io", "seed_bc-game", "seed_kraken"]) {
    db.prepare("INSERT OR IGNORE INTO platforms (id) VALUES (?)").run(pid);
  }
  db.exec(SCHEMA_012);
  db.exec("ALTER TABLE platform_detail_sections ADD COLUMN expires_at TEXT;");
  const ins = db.prepare(
    "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, 0, 'published')",
  );
  const rows: Array<[string, string, string, string, string, string]> = [];
  for (const loc of LOCALES) {
    rows.push([`ds-eslive-guide-${loc}`, "seed_eslive", loc, "guide", "操作指引", "guide body"]);
    rows.push([`ds-eslive-risk-${loc}`, "seed_eslive", loc, "risk", "风险披露", "risk body"]);
    rows.push([`ds-eslive-eligibility-${loc}`, "seed_eslive", loc, "eligibility", "参与条件", "eligibility body"]);
  }
  for (const loc of ["zh-TW", "ko", "ja", "ar", "th", "es", "fr"]) {
    rows.push([`ds-gate-io-guide-${loc}`, "seed_gate-io", loc, "guide", "操作指引", "guide body"]);
  }
  // 种子文件里原有的 2 行 Gate.io guide（zh-CN + en，已从 seed 文件清掉，同属本次删除量）。
  rows.push(["ds-gate-io-guide-zh-CN", "seed_gate-io", "zh-CN", "guide", "操作指引", "guide body"]);
  rows.push(["ds-gate-io-guide-en", "seed_gate-io", "en", "guide", "How to use", "guide body"]);
  rows.push(["ds-bc-game-risk-en", "seed_bc-game", "en", "risk", "Risk disclosure", "risk body"]);
  rows.push(["ds-bc-game-risk-zh-CN", "seed_bc-game", "zh-CN", "risk", "风险披露", "risk body"]);
  rows.push(["ds-kraken-eligibility-en", "seed_kraken", "en", "eligibility", "Eligibility", "eligibility body"]);
  rows.push(["ds-kraken-eligibility-zh-CN", "seed_kraken", "zh-CN", "eligibility", "参与条件", "eligibility body"]);
  for (const r of rows) ins.run(...r);
  return rows;
}

const count = (db: DatabaseSync, sql: string) => (db.prepare(sql).get() as { c: number }).c;
const ids = (db: DatabaseSync, sql: string) =>
  (db.prepare(sql).all() as Array<{ id: string }>).map((r) => r.id).sort();

describe("删除迁移 072：清掉 guide/risk，保留 eligibility", () => {
  it("样例构成与真实删除量一致：guide 18、risk 11、eligibility 11", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections")).toBe(40);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections WHERE section = 'guide'")).toBe(18);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections WHERE section = 'risk'")).toBe(11);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections WHERE section = 'eligibility'")).toBe(11);
  });

  it("应用迁移：guide/risk 0 残留，eligibility 11 行原样完好", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    const before = ids(db, "SELECT id FROM platform_detail_sections WHERE section = 'eligibility'");
    db.exec(MIGRATION);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections WHERE section = 'guide'")).toBe(0);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections WHERE section = 'risk'")).toBe(0);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections")).toBe(11);
    expect(ids(db, "SELECT id FROM platform_detail_sections WHERE section = 'eligibility'")).toEqual(before);
    expect(ids(db, "SELECT id FROM platform_detail_sections")).toEqual(before);
  });

  it("重跑幂等：第二次应用删 0 行，库状态不变", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    db.exec(MIGRATION);
    const afterFirst = ids(db, "SELECT id FROM platform_detail_sections");
    db.exec(MIGRATION);
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections")).toBe(11);
    expect(ids(db, "SELECT id FROM platform_detail_sections")).toEqual(afterFirst);
  });

  it("已删干净的库上是空操作：guide/risk 本就为 0 时应用无报错、无变更", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE IF NOT EXISTS platforms (id TEXT PRIMARY KEY);");
    db.prepare("INSERT OR IGNORE INTO platforms (id) VALUES ('seed_kraken')").run();
    db.exec(SCHEMA_012);
    db.exec("ALTER TABLE platform_detail_sections ADD COLUMN expires_at TEXT;");
    db.prepare(
      "INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status) VALUES ('ds-kraken-eligibility-en', 'seed_kraken', 'en', 'eligibility', 'Eligibility', 'x', 0, 'published')",
    ).run();
    expect(() => db.exec(MIGRATION)).not.toThrow();
    expect(count(db, "SELECT COUNT(*) AS c FROM platform_detail_sections")).toBe(1);
  });

  it("ROLLBACK 为空操作说明：无可执行语句，且指明恢复备份路径", () => {
    expect(ROLLBACK).toContain("platform-detail-sections-guide-risk-restore-20261201-2255.sql");
    expect(ROLLBACK).toContain("不可自动回滚");
    const withoutComments = ROLLBACK.split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim();
    expect(withoutComments).toBe("");
  });
});
