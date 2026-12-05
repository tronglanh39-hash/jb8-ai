-- JB8.ai — D1 migration 091 ROLLBACK（评测译文 + 标签译文覆盖索引回滚）
-- 删掉 migration-091 新建的两条覆盖索引，恢复到只有旧索引的状态：
--   evaluation_translations：idx_eval_translations_lookup（migration-074）
--   tag_translations：idx_tag_translations_locale（migration-016）
-- 只删索引，不动表与数据；DROP INDEX IF EXISTS 幂等，重跑改 0 行。

DROP INDEX IF EXISTS idx_eval_translations_cover;

DROP INDEX IF EXISTS idx_tag_translations_cover;
