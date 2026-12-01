-- migration-041-display-overrides-clicks-20261128.sql — 展示数据手动调整：平台点击数（B 组，2026-11-28）
-- 用户决定 2026-11-28 06:21（原话）：点击数、浏览量之类的展示数字全部 300–1200。
-- 卡片上展示的点击数（displayClicks）改为种子默认值（lib/display-views.ts
-- seededDisplayClicks，盐值 v2，300–1200），并允许后台按平台手动调整（原因必填、记审计，
-- 复用 display_overrides 机制，与 views / hotness 同款）；帖子实体不开放 clicks。
--
-- 本迁移只做一件事：把 display_overrides.field 的 CHECK 约束扩展为包含 'clicks'。
-- SQLite 不能 ALTER CHECK，沿用 migration-015 的重建表模式：
-- 建新表 → 复制数据 → 删旧表 → 改名 → 重建索引。
--
-- 红线（绝不动）：真实点击统计不受影响——点击榜单只读 platform_clicks，
-- 分类页 sort=clicks 仍用真实 clicks 字段；本表只存“展示用点击数”的手动锁定值，
-- 广告 / Affiliate 的点击/转化/结算数据不在此列（只认真实回传）。
--
-- 幂等：重跑时 display_overrides_new 不存在即重建，INSERT OR IGNORE 拷贝、
-- DROP/改名后结果相同；已有 clicks 行原值保留。旧表无外键引用，DROP 安全。
-- 前置：migration-005 已应用（display_overrides 表由其创建）。
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-041-display-overrides-clicks-20261128.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。

CREATE TABLE IF NOT EXISTS display_overrides_new (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('community_post', 'platform')),
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('views', 'likes', 'favorites', 'shares', 'comments', 'hotness', 'clicks')),
  manual_value INTEGER NOT NULL CHECK (manual_value >= 0),
  reason TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_by_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (entity_type, entity_id, field)
);
INSERT OR IGNORE INTO display_overrides_new
  (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email, created_at, updated_at)
SELECT id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email, created_at, updated_at
  FROM display_overrides;
DROP TABLE display_overrides;
ALTER TABLE display_overrides_new RENAME TO display_overrides;
CREATE INDEX IF NOT EXISTS idx_display_overrides_entity ON display_overrides (entity_type, entity_id);
