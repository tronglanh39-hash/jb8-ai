-- migration-005-display-overrides.sql — 展示数据手动调整（F 组，2026-11-26 用户追加需求）
-- 趣社区帖子浏览/点赞/收藏/分享/评论数、平台展示浏览/热度数，管理员可手动改值并锁定，
-- 改回自动即删除本行；每次改动由应用层记审计（display_override.set / .revert）。
-- 广告与 Affiliate 的点击/转化/结算数据不在此列（只认真实回传），本表不接受 ad/affiliate 实体。
CREATE TABLE IF NOT EXISTS display_overrides (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('community_post', 'platform')),
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('views', 'likes', 'favorites', 'shares', 'comments', 'hotness')),
  manual_value INTEGER NOT NULL CHECK (manual_value >= 0),
  reason TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_by_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (entity_type, entity_id, field)
);
CREATE INDEX IF NOT EXISTS idx_display_overrides_entity ON display_overrides (entity_type, entity_id);
