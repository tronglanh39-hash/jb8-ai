-- migration-067 ROLLBACK：删 browser_chains 的 data_source 与 rate_limit_per_min 两列。
-- 仅在后台尚未用这两列改过值时用；改过值后回滚须先导出数据备份。
ALTER TABLE browser_chains DROP COLUMN data_source;
ALTER TABLE browser_chains DROP COLUMN rate_limit_per_min;
