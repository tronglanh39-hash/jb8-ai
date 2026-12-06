-- JB8.ai — D1 migration 095（后台可视化 + SEO/10 语种集成，2026-12-06）
-- 来源：用户提供的 jb8-visual-admin-seo-starter 示意包 migrations/20261206_visual_admin_v1.sql，
-- 经 Phase A 逐项核对后合入（检查点 ~/workspace/data-files/visual-admin-seo-20261206/PROGRESS.md）：
-- page_layouts / site_texts / ad_campaigns 均为 ADD COLUMN（本地 D1 读回确认列不存在），
-- config_publish_history / ad_daily_stats / edge_snapshot_versions 为新建表，
-- audit_logs 的 `details` 列不存在——发布路由改用 lib/audit.ts，不引用该列。
-- 注意：page_layouts 现行读路径用 `modules` 列 + system_settings layout_draft_* 草稿；
-- 本迁移新增的 draft_json/published_json 供未来可视化区块编辑器（/api/admin/publish）使用，
-- 不碰 modules 列，不干扰现有排布发布流。
-- 应用（本地）：npx wrangler d1 migrations apply jb8-ai --local
-- 线上随下次部署应用（部署流程）；应用前请备份 D1。

ALTER TABLE page_layouts ADD COLUMN draft_json TEXT;
ALTER TABLE page_layouts ADD COLUMN published_json TEXT;
ALTER TABLE page_layouts ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE page_layouts ADD COLUMN updated_by TEXT;
ALTER TABLE page_layouts ADD COLUMN published_by TEXT;
ALTER TABLE page_layouts ADD COLUMN published_at TEXT;

ALTER TABLE site_texts ADD COLUMN draft_value TEXT;
ALTER TABLE site_texts ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE ad_campaigns ADD COLUMN env TEXT NOT NULL DEFAULT 'prod';
ALTER TABLE ad_campaigns ADD COLUMN billing_model TEXT NOT NULL DEFAULT 'cpt';
ALTER TABLE ad_campaigns ADD COLUMN unit_price_usd REAL NOT NULL DEFAULT 0;
ALTER TABLE ad_campaigns ADD COLUMN budget_usd REAL;
ALTER TABLE ad_campaigns ADD COLUMN settlement_status TEXT NOT NULL DEFAULT 'unbilled';

CREATE INDEX IF NOT EXISTS idx_ad_campaigns_env_slot
  ON ad_campaigns (env, slot_id, status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS config_publish_history (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  diff_summary TEXT,
  reason TEXT NOT NULL DEFAULT '',
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_config_history_scope
  ON config_publish_history (scope, scope_key, version DESC);

CREATE TABLE IF NOT EXISTS ad_daily_stats (
  stat_date TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  slot_code TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'all',
  device TEXT NOT NULL DEFAULT 'all',
  impressions INTEGER NOT NULL DEFAULT 0,
  unique_impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  unique_clicks INTEGER NOT NULL DEFAULT 0,
  estimated_revenue_usd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (stat_date, campaign_id, slot_code, locale, device)
);

CREATE INDEX IF NOT EXISTS idx_ad_daily_stats_date
  ON ad_daily_stats (stat_date, campaign_id);

CREATE TABLE IF NOT EXISTS edge_snapshot_versions (
  locale TEXT PRIMARY KEY,
  bundle_version INTEGER NOT NULL DEFAULT 1,
  kv_key TEXT NOT NULL,
  checksum TEXT NOT NULL,
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
