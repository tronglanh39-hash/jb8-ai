/**
 * 迁移 096：2026-12-01 / 2026-12-02 两条快照 note 里的 →（U+2192）改 ›（U+203A）。
 *
 * 背景：→ 不在 Geist latin 子集内，字体受限环境显示为空框；› 在子集内（U+2000–206F）。
 * 覆盖：074 建表 + 087 写行 + 096 UPDATE → 两条快照 18 行 note 无 →、有 ›；
 * JSON 中文原文（lib/data/evaluation-history.json）同步改 9 处；幂等重跑 0 变更；
 * ROLLBACK 把 › 换回 →；11-30 快照行不动。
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
const MIG_096 = "migration-096-history-note-glyph-20261208.sql";
const MIG_096_RB = "migration-096-history-note-glyph-20261208-ROLLBACK.sql";
const IDS = ["2026-12-01", "2026-12-02"];

function freshDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readSql(MIG_074));
  db.exec(readSql(MIG_087));
  return db;
}

function notes(db: DatabaseSync, sid: string) {
  return (
    db
      .prepare(
        "SELECT locale AS l, text AS t FROM evaluation_translations WHERE entity_type = 'history_snapshot' AND entity_key = ? AND module = '' AND field = 'note'",
      )
      .all(sid) as Array<{ l: string; t: string }>
  );
}

describe("迁移 096 历史快照 note 缺字符号 → 改 ›", () => {
  it("096 应用后：两条快照 18 行 note 无 →、有 ›", () => {
    const db = freshDb();
    db.exec(readSql(MIG_096));
    for (const sid of IDS) {
      const rows = notes(db, sid);
      expect(rows).toHaveLength(9);
      for (const r of rows) {
        expect(r.t).not.toContain("→");
      }
      const byLocale = new Map(rows.map((r) => [r.l, r.t]));
      expect(byLocale.get("en")).toContain("›");
    }
    expect(notes(db, "2026-12-01").find((r) => r.l === "en")?.t).toContain(
      "BC.GAME games 95›83",
    );
    expect(notes(db, "2026-12-01").find((r) => r.l === "en")?.t).toContain(
      "MEXC license 62›45",
    );
    expect(notes(db, "2026-12-02").find((r) => r.l === "en")?.t).toContain(
      "BC.GAME games 83›72",
    );
    expect(notes(db, "2026-12-02").find((r) => r.l === "zh-TW")?.t).toContain(
      "83›72",
    );
    db.close();
  });

  it("JSON 中文原文同步改：两条快照 note 无 →、有 ›", () => {
    const snaps = listHistorySnapshots().filter((s) =>
      IDS.includes(s.snapshotId),
    );
    expect(snaps).toHaveLength(2);
    for (const s of snaps) {
      expect(s.note ?? "").not.toContain("→");
      expect(s.note ?? "").toContain("›");
    }
    expect(snaps.find((s) => s.snapshotId === "2026-12-01")?.note).toContain(
      "95›83",
    );
    expect(snaps.find((s) => s.snapshotId === "2026-12-02")?.note).toContain(
      "83›72",
    );
  });

  it("幂等：096 重跑 0 变更；11-30 快照行不动", () => {
    const db = freshDb();
    db.exec(readSql(MIG_096));
    db.exec(readSql(MIG_096));
    expect(
      (db.prepare("SELECT changes() AS c").get() as { c: number }).c,
    ).toBe(0);
    const rows1130 = notes(db, "2026-11-30");
    expect(rows1130).toHaveLength(9);
    for (const r of rows1130) {
      expect(r.t).not.toContain("›");
    }
    expect(
      (db.prepare(
        "SELECT COUNT(*) AS c FROM evaluation_translations",
      ).get() as { c: number }).c,
    ).toBe(90);
    db.close();
  });

  it("ROLLBACK 把 › 换回 →，再应用 096 恢复", () => {
    const db = freshDb();
    db.exec(readSql(MIG_096));
    db.exec(readSql(MIG_096_RB));
    for (const sid of IDS) {
      for (const r of notes(db, sid)) {
        expect(r.t).not.toContain("›");
      }
    }
    expect(notes(db, "2026-12-01").find((r) => r.l === "en")?.t).toContain(
      "BC.GAME games 95→83",
    );
    db.exec(readSql(MIG_096));
    expect(notes(db, "2026-12-01").find((r) => r.l === "en")?.t).toContain(
      "BC.GAME games 95›83",
    );
    db.close();
  });
});
