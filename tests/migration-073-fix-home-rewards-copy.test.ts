/**
 * 修复迁移 073 实测（vitest + node:sqlite 内存库）。
 * 覆盖：按生产行构成建 4 行旧值（Gamdom zh-CN / zh-TW body 为空、
 * BC.GAME zh-CN / zh-TW terms 为 body 三事实的复述）+ 对照行（Gamdom en
 * body 为空、BC.GAME en terms、Duelbits zh-CN badge 均不动）→ 应用迁移
 * 073 → 4 行新值正确、对照行原样 → 重跑幂等 → ROLLBACK 恢复旧值。
 * 不碰生产 D1、不改任何已应用迁移文件。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const MIGRATION = fs.readFileSync(
  path.join(process.cwd(), "database/migration-073-fix-home-rewards-copy-20261201.sql"),
  "utf8",
);
const ROLLBACK = fs.readFileSync(
  path.join(process.cwd(), "database/migration-073-fix-home-rewards-copy-20261201-ROLLBACK.sql"),
  "utf8",
);

// 最小表结构取 migration-006 原文（platform_rewards 建表部分）。
const SCHEMA = `
CREATE TABLE IF NOT EXISTS platforms (id TEXT PRIMARY KEY, slug TEXT);
CREATE TABLE IF NOT EXISTS platform_rewards (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  terms TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  disclaimer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_id, locale)
);
`;

const GAMDOM_BODY_ZH = "加密娱乐场平台，新用户注册后可参与游戏与平台活动；奖励内容与条款以官方网站为准。";
const GAMDOM_BODY_TW = "加密娛樂場平台，新用戶註冊後可參與遊戲與平台活動；獎勵內容與條款以官方網站為準。";
const BCGAME_TERMS_ZH = "礼包分阶段到账；未达条件前奖金与相关盈利无法提现；仅限 18 岁及以上用户参与。";
const BCGAME_TERMS_TW = "禮包分階段到賬；未達條件前獎金與相關盈利無法提現；僅限 18 歲及以上用戶參與。";
const BCGAME_TERMS_ZH_OLD = "流水要求 40x–45x；BCD 解锁无有效期；最低存款约 10 美元。具体条款以官方网站为准。";
const BCGAME_TERMS_TW_OLD = "流水要求 40x–45x；BCD 解鎖無有效期；最低存款約 10 美元。具體條款以官方網站為準。";

function seed(db: DatabaseSync) {
  db.exec(SCHEMA);
  for (const slug of ["gamdom", "bc-game", "duelbits"]) {
    db.prepare("INSERT OR IGNORE INTO platforms (id, slug) VALUES (?, ?)").run(slug, slug);
  }
  const ins = db.prepare(
    "INSERT INTO platform_rewards (id, platform_id, locale, title, body, terms, badge, disclaimer, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')",
  );
  ins.run("rw-gamdom-zh-CN", "gamdom", "zh-CN", "Gamdom 新用户奖励", "", "具体条款以官方网站为准。", "注册 7 天 15% 返水", "具体优惠信息以官方网站为准。");
  ins.run("rw-gamdom-zh-TW", "gamdom", "zh-TW", "Gamdom 新用戶獎勵", "", "具體條款以官方網站為準。", "註冊 7 天 15% 返水", "具體優惠資訊以官方網站為準。");
  ins.run("rw-gamdom-en", "gamdom", "en", "Gamdom new player bonus", "", "See the official website for full terms.", "15% rakeback 7 days", "See the official website.");
  ins.run("rw-bcgame-zh-CN", "bc-game", "zh-CN", "BC.GAME 新用户奖励", "新用户首存礼包为分阶段现金匹配。流水要求为 40x–45x；已解锁的 BCD 没有有效期；最低存款约 10 美元。", BCGAME_TERMS_ZH_OLD, "首存礼包", "具体优惠信息以官方网站为准。");
  ins.run("rw-bcgame-zh-TW", "bc-game", "zh-TW", "BC.GAME 新用戶獎勵", "新用戶首存禮包為分階段現金匹配。流水要求為 40x–45x；已解鎖的 BCD 沒有有效期；最低存款約 10 美元。", BCGAME_TERMS_TW_OLD, "首存禮包", "具體優惠資訊以官方網站為準。");
  ins.run("rw-bcgame-en", "bc-game", "en", "BC.GAME new player bonus", "First-deposit package.", "Wagering 40x–45x; BCD has no expiry; min deposit about $10.", "First-deposit package", "See the official website.");
  ins.run("rw-duelbits-zh-CN", "duelbits", "zh-CN", "Duelbits 新用户奖励", "Rookie Rush 500 次免费旋转 + 100 美元免费投注。", "具体条款以官方网站为准。", "500 免费旋转 + $100 免费投注", "具体优惠信息以官方网站为准。");
}

const get = (db: DatabaseSync, id: string, col: string) =>
  (db.prepare(`SELECT ${col} AS v FROM platform_rewards WHERE id = ?`).get(id) as { v: string }).v;

describe("修复迁移 073：Gamdom 补描述、BC.GAME terms 去重", () => {
  it("应用迁移：4 行新值正确，对照行原样不动", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    db.exec(MIGRATION);
    expect(get(db, "rw-gamdom-zh-CN", "body")).toBe(GAMDOM_BODY_ZH);
    expect(get(db, "rw-gamdom-zh-TW", "body")).toBe(GAMDOM_BODY_TW);
    expect(get(db, "rw-bcgame-zh-CN", "terms")).toBe(BCGAME_TERMS_ZH);
    expect(get(db, "rw-bcgame-zh-TW", "terms")).toBe(BCGAME_TERMS_TW);
    // 对照行：其他语种与无关行不动
    expect(get(db, "rw-gamdom-en", "body")).toBe("");
    expect(get(db, "rw-bcgame-en", "terms")).toBe("Wagering 40x–45x; BCD has no expiry; min deposit about $10.");
    expect(get(db, "rw-duelbits-zh-CN", "badge")).toBe("500 免费旋转 + $100 免费投注");
    // 新文案不含返佣 / 返水表述
    expect(GAMDOM_BODY_ZH).not.toMatch(/返水|返佣|佣金/);
    expect(GAMDOM_BODY_TW).not.toMatch(/返水|返佣|佣金/);
    // BC.GAME 新 terms 不再重复 body 的三个事实（40x–45x、BCD、10 美元）
    expect(BCGAME_TERMS_ZH).not.toMatch(/40x|BCD|10 美元/);
    expect(BCGAME_TERMS_TW).not.toMatch(/40x|BCD|10 美元/);
  });

  it("重跑幂等：第二次应用无变更", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    db.exec(MIGRATION);
    const afterFirst = db.prepare("SELECT id, body, terms FROM platform_rewards ORDER BY id").all();
    db.exec(MIGRATION);
    expect(db.prepare("SELECT id, body, terms FROM platform_rewards ORDER BY id").all()).toEqual(afterFirst);
  });

  it("ROLLBACK 恢复旧值：Gamdom body 回空串、BC.GAME terms 回原复述文本", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    db.exec(MIGRATION);
    db.exec(ROLLBACK);
    expect(get(db, "rw-gamdom-zh-CN", "body")).toBe("");
    expect(get(db, "rw-gamdom-zh-TW", "body")).toBe("");
    expect(get(db, "rw-bcgame-zh-CN", "terms")).toBe(BCGAME_TERMS_ZH_OLD);
    expect(get(db, "rw-bcgame-zh-TW", "terms")).toBe(BCGAME_TERMS_TW_OLD);
  });

  it("已修复的库上是空操作：新值已在时应用迁移无报错、无变更", () => {
    const db = new DatabaseSync(":memory:");
    seed(db);
    db.exec(MIGRATION);
    expect(() => db.exec(MIGRATION)).not.toThrow();
    expect(get(db, "rw-gamdom-zh-CN", "body")).toBe(GAMDOM_BODY_ZH);
  });
});
