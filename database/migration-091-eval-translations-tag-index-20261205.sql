-- JB8.ai — D1 migration 091（评测译文 + 标签译文覆盖索引，2026-12-05）
-- D1 读量压量 lane（worker B）：今日 D1 已读 4,546,878/5,000,000 行（90.9%），
-- 今晚 20:30–22:30 可能撞线。wrangler d1 insights 实测（过去 24 小时）：
-- 第 1 名 evaluation_translations 点查 1,124,524 行（avg 117 行/次 × 9,546 次）；
-- 第 4/7/17 名标签 JOIN 合计约 761,489 行。
--
-- 索引 1：idx_eval_translations_cover
--   覆盖 lib/evaluation-translations.ts getEvalTranslations 的查询：
--     SELECT entity_type, entity_key, module, field, text
--       FROM evaluation_translations
--      WHERE status = 'published' AND locale = ? AND entity_type = ?
--        AND entity_key = ? AND module = ?
--   现只有 idx_eval_translations_lookup (entity_type, entity_key, field, locale)
--   （migration-074），缺 module/status 前缀，WHERE 只能先按
--   (entity_type, entity_key) 定位再逐行过滤，每查扫约 117 行。
--   新索引把 5 个等值谓词全放前缀，单次应降到约 5–15 行。
--   预计省约 1,050,000 行/日。
--
-- 索引 2：idx_tag_translations_cover
--   覆盖 lib/tags.ts getTagsForPlatforms / getAllTags 的两个 LEFT JOIN：
--     LEFT JOIN tag_translations tl ON tl.tag_id = t.id AND tl.locale = ?
--     LEFT JOIN tag_translations te ON te.tag_id = t.id AND te.locale = 'en'
--   现只有 idx_tag_translations_locale (locale)（migration-016），每标签行
--   要扫同语种全部条目；新索引按 (tag_id, locale) 直接定位，56 平台全量
--   查询应从 avg 约 826 行降到约 200 行。预计省约 350,000–500,000 行/日。
--
-- 只加读加速，不改任何查询语义、不改返回行、不改表结构。
-- CREATE INDEX IF NOT EXISTS 幂等，重跑改 0 行。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-091-eval-translations-tag-index-20261205.sql
-- 线上由协调人随部署一起应用（本 lane 不直接应用线上 D1）；应用前请备份 D1。

CREATE INDEX IF NOT EXISTS idx_eval_translations_cover ON evaluation_translations (entity_type, entity_key, module, locale, status, field);

CREATE INDEX IF NOT EXISTS idx_tag_translations_cover ON tag_translations (tag_id, locale, name);
