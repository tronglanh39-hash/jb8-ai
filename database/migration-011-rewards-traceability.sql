-- JB8.ai — D1 migration 011（奖励落地 C 组，2026-11-27）
-- 奖励可追溯性：给 platform_rewards 表加来源与核验字段，并放宽 status。
--
-- 背景（docs/INVENTORY_GAP_31PLATFORMS.md §5 P0-5）：
--   platform_rewards 原先无 source_url / verified_at / verified_by 字段，
--   status 只有 CHECK (status IN ('draft','published'))，无法表达
--   “待核实 / 已结束 / 无公开活动”。
-- 本次改动：
--   * 新增 source_url TEXT（来源 URL，须为 HTTPS）、verified_at TEXT
--     （核验日期，YYYY-MM-DD）、verified_by TEXT（核验人）。
--   * status 放宽为 ('draft','published','pending_verification','ended',
--     'no_activity')：draft 草稿（前台不显示）；published 已核实；
--     pending_verification 待核实；ended 已结束；no_activity 无公开活动。
--     后四者中 published 以外的三者前台同样公开显示，但不放强促销按钮。
--   * 保持每平台每语言一行奖励的现有模型（UNIQUE(platform_id, locale)），
--     不重设计为多活动表。如需一平台多活动，须另行定夺（见 C 组汇报）。
--
-- 实现方式：SQLite/D1 不能直接改 CHECK 约束，故重建表（建新表 → 拷数据 →
-- 删旧表 → 改名 → 重建索引）。旧行数据原样保留，新字段默认空（旧 BC.GAME
-- 行由更新后的 database/seed-platform-rewards-bcgame.sql 回填）。
-- 可重复执行：重建后再次执行时，新表名不存在、旧表已有新列，拷贝语句仍成立。
-- 前置：migration-006 已应用。只改 D1，不动线上库；本地验证用 D1 本地库。
-- Apply（本地）：python3 scripts/apply-d1.py database/migration-011-rewards-traceability.sql

-- 1) 新表：完整定义 + 新字段 + 放宽的 status 约束
CREATE TABLE IF NOT EXISTS platform_rewards_new (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  terms TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  disclaimer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','pending_verification','ended','no_activity')),
  source_url TEXT NOT NULL DEFAULT '',
  verified_at TEXT,
  verified_by TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_id, locale)
);

-- 2) 拷数据（旧表无新列，新字段填默认空值）
INSERT OR IGNORE INTO platform_rewards_new
  (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status,
   source_url, verified_at, verified_by, created_by, updated_by, created_at, updated_at)
SELECT id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status,
  '', NULL, '', created_by, updated_by, created_at, updated_at
FROM platform_rewards;

-- 3) 替换旧表并重建索引
DROP TABLE platform_rewards;
ALTER TABLE platform_rewards_new RENAME TO platform_rewards;
CREATE INDEX IF NOT EXISTS idx_platform_rewards_platform ON platform_rewards(platform_id, locale, status);
