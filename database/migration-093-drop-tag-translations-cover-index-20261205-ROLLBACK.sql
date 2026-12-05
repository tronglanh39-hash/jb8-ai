-- JB8.ai — D1 migration 093 ROLLBACK（重建 091 索引 2，2026-12-05）
--
-- 仅在迁移 093 回滚时用：按迁移 091 的原定义重建
-- idx_tag_translations_cover。
-- CREATE INDEX IF NOT EXISTS 幂等，重跑改 0 行。

CREATE INDEX IF NOT EXISTS idx_tag_translations_cover ON tag_translations (tag_id, locale, name);
