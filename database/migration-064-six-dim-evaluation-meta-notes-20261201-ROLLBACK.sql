-- migration-064 ROLLBACK：删 evaluation_meta 的三列展示文案列。
-- 仅在导入尚未发生时用；导入完成后回滚须先导出数据备份。
ALTER TABLE evaluation_meta DROP COLUMN restricted_count_label;
ALTER TABLE evaluation_meta DROP COLUMN restricted_note;
ALTER TABLE evaluation_meta DROP COLUMN supported_note;
