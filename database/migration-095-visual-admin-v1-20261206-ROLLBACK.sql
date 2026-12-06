-- JB8.ai — D1 migration 095 ROLLBACK（仅本地验证 / 部署前回滚用；已发布到生产后回滚须 CTO 批准）。
-- D1（现代 SQLite）支持 DROP COLUMN；新表直接 DROP。
DROP INDEX IF EXISTS idx_ad_daily_stats_date;
DROP INDEX IF EXISTS idx_config_history_scope;
DROP INDEX IF EXISTS idx_ad_campaigns_env_slot;
DROP TABLE IF EXISTS edge_snapshot_versions;
DROP TABLE IF EXISTS ad_daily_stats;
DROP TABLE IF EXISTS config_publish_history;
ALTER TABLE ad_campaigns DROP COLUMN settlement_status;
ALTER TABLE ad_campaigns DROP COLUMN budget_usd;
ALTER TABLE ad_campaigns DROP COLUMN unit_price_usd;
ALTER TABLE ad_campaigns DROP COLUMN billing_model;
ALTER TABLE ad_campaigns DROP COLUMN env;
ALTER TABLE site_texts DROP COLUMN version;
ALTER TABLE site_texts DROP COLUMN draft_value;
ALTER TABLE page_layouts DROP COLUMN published_at;
ALTER TABLE page_layouts DROP COLUMN published_by;
ALTER TABLE page_layouts DROP COLUMN updated_by;
ALTER TABLE page_layouts DROP COLUMN version;
ALTER TABLE page_layouts DROP COLUMN published_json;
ALTER TABLE page_layouts DROP COLUMN draft_json;
