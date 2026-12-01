-- migration-061-seo-intel-free-20261130-ROLLBACK.sql
-- 回滚 migration-061：按依赖倒序 DROP 10 张新建的 seo_* 表。
--
-- 注意：仅在表内无业务数据时执行；已产生快照/检测/机会记录后回滚即丢数据，
-- 须先备份（D1 导出只能主会话跑；或先用 SELECT 把 10 张表导出为 SQL）。
-- 本回滚不碰任何既有表（cms_article_keywords 等复用表不受影响）。
-- 幂等：DROP TABLE IF EXISTS，可重复执行。

DROP TABLE IF EXISTS seo_provider_usage;
DROP TABLE IF EXISTS seo_opportunities;
DROP TABLE IF EXISTS seo_originality_checks;
DROP TABLE IF EXISTS seo_competitor_articles;
DROP TABLE IF EXISTS seo_competitor_domains;
DROP TABLE IF EXISTS seo_snapshot_items;
DROP TABLE IF EXISTS seo_snapshots;
DROP TABLE IF EXISTS seo_keyword_targets;
DROP TABLE IF EXISTS seo_providers;
DROP TABLE IF EXISTS seo_engines;
