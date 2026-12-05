/**
 * 迁移 087：2026-12-01 / 2026-12-02 两条新快照 note 的 9 语种译文行（18 行）。
 *
 * 覆盖：074 建表 + 087 写行 → 总行 90、history_snapshot 27、每快照 9 语种；
 * 逐行读回与生成脚本译文一致（en/ja/zh-TW 抽查关键句）；INSERT OR IGNORE
 * 幂等重跑 0 变更；ROLLBACK 只删 087 的 18 行、074 的 72 行不动；
 * 087 的两个 snapshotId 与 lib/data/evaluation-history.json 快照一致。
 */
// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- sqlite.d.ts 只含 ambient declare module，无导出可 import；须用三斜杠引用让定向 tsc 也能纳入声明
/// <reference path="./sqlite.d.ts" />
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { listHistorySnapshots } from "@/lib/evaluation-history";

const readSql = (name: string) =>
  fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");

const MIG_074 = "migration-074-evaluation-translations-20261202.sql";
const MIG_087 = "migration-087-evaluation-history-notes-20261204.sql";
const MIG_087_RB = "migration-087-evaluation-history-notes-20261204-ROLLBACK.sql";
const LOCALES = ["en", "ja", "ko", "zh-TW", "th", "es", "fr", "ar", "ru"];

function freshDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readSql(MIG_074));
  db.exec(readSql(MIG_087));
  return db;
}

describe("迁移 087 历史快照 note 译文行", () => {
  it("074 + 087：总行 90，history_snapshot 27，每快照 9 语种", () => {
    const db = freshDb();
    const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations")).toBe(90);
    expect(
      count(
        "SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'history_snapshot'",
      ),
    ).toBe(27);
    for (const sid of ["2026-11-30", "2026-12-01", "2026-12-02"]) {
      expect(
        count(
          `SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key = '${sid}'`,
        ),
      ).toBe(9);
      const locales = (
        db
          .prepare(
            "SELECT locale AS l FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key = ? ORDER BY locale",
          )
          .all(sid) as Array<{ l: string }>
      ).map((r) => r.l);
      expect(locales.sort()).toEqual([...LOCALES].sort());
    }
    expect(
      count("SELECT COUNT(*) AS c FROM evaluation_translations WHERE status != 'published'"),
    ).toBe(0);
    db.close();
  });

  it("两条新快照 note 译文内容正确（en/ja/zh-TW 抽查）", () => {
    const db = freshDb();
    const text = (sid: string, locale: string) =>
      (
        db
          .prepare(
            "SELECT text AS t FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key = ? AND module = '' AND field = 'note' AND locale = ?",
          )
          .get(sid, locale) as { t: string }
      ).t;
    expect(text("2026-12-01", "en")).toContain("December 1, 2026 rescoring of 9 brands");
    expect(text("2026-12-01", "en")).toContain("BC.GAME games 95→83");
    expect(text("2026-12-01", "en")).toContain("MEXC license 62→45");
    expect(text("2026-12-01", "ja")).toContain("9ブランド再評価");
    expect(text("2026-12-01", "zh-TW")).toContain("九家重評");
    expect(text("2026-12-02", "en")).toContain("major-events rescoring");
    expect(text("2026-12-02", "en")).toContain("BC.GAME games 83→72");
    expect(text("2026-12-02", "en")).toContain("second deduction");
    expect(text("2026-12-02", "ja")).toContain("重大イベント再評価");
    expect(text("2026-12-02", "zh-TW")).toContain("重大事件重評");
    db.close();
  });

  it("087 的 snapshotId 与历史数据文件快照一致", () => {
    const ids = listHistorySnapshots().map((s) => s.snapshotId);
    expect(ids).toContain("2026-12-01");
    expect(ids).toContain("2026-12-02");
    const db = freshDb();
    const dbIds = (
      db
        .prepare(
          "SELECT DISTINCT entity_key AS k FROM evaluation_translations WHERE entity_type = 'history_snapshot' ORDER BY entity_key",
        )
        .all() as Array<{ k: string }>
    ).map((r) => r.k);
    expect(dbIds).toEqual(ids);
    db.close();
  });

  it("幂等：087 重跑 0 变更；ROLLBACK 只删 18 行", () => {
    const db = freshDb();
    const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
    db.exec(readSql(MIG_087));
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations")).toBe(90);
    db.exec(readSql(MIG_087_RB));
    expect(count("SELECT COUNT(*) AS c FROM evaluation_translations")).toBe(72);
    expect(
      count(
        "SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'history_snapshot'",
      ),
    ).toBe(9);
    expect(
      count(
        "SELECT COUNT(*) AS c FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key = '2026-11-30'",
      ),
    ).toBe(9);
    db.close();
  });
});
