-- JB8.ai — D1 migration 092（第二梯队覆盖索引，2026-12-05）
-- D1 读量压量 lane（worker C）：今日 D1 已读 4,546,878/5,000,000 行（90.9%），
-- 今晚 20:30–22:30 可能撞线。wrangler d1 insights 实测（过去 24 小时）：
--   platform_translations 按语种查询 202,106 行（avg 522 行/次 × 387 次）；
--   evaluation_update_translations 按 update_id 点查 168,704 行（avg 659 行/次 × 256 次）；
--   evaluation_update_translations 按语种 IN 查询 96,152 行（avg 105 行/次 × 908 次）。
--
-- 索引 1：idx_pt_locale_status
--   覆盖 lib/globe/server.ts 与 lib/content.ts / lib/cms-store.ts 的
--   platform_translations 按 (locale, status) 查询；表上原无任何索引，
--   每次全扫 467 行。预计省约 184,000 行/日。
--
-- 索引 2：idx_eut_update_status
--   覆盖 lib/update-translations.ts 按 (update_id, status) 点查与批量 COUNT；
--   原唯一索引 idx_eut_status (status, update_id) 的 update_id 在第二列无法寻址。
--   预计省约 166,000 + 28,000 行/日。
--
-- 索引 3：idx_eut_locale_status_update
--   覆盖 lib/update-translations.ts getUpdateTranslations 按
--   (locale, status, update_id IN) 查询。预计省约 17,000 行/日。
--
-- 三条合计预期再省约 367,000 行/日。只加读加速，不改任何查询语义、
-- 不改返回行、不改表结构。CREATE INDEX IF NOT EXISTS 幂等，重跑改 0 行。
-- 本地核查（部署 #16，scratch SQLite + EXPLAIN QUERY PLAN）：
--   三条语句语法有效、列均存在；三条目标查询均走新索引
--   （Q1 idx_pt_locale_status、Q2 idx_eut_update_status、Q3 idx_eut_locale_status_update）。
-- 应用前请备份 D1。

CREATE INDEX IF NOT EXISTS idx_pt_locale_status ON platform_translations (locale, status, platform_id);

CREATE INDEX IF NOT EXISTS idx_eut_update_status ON evaluation_update_translations (update_id, status);

CREATE INDEX IF NOT EXISTS idx_eut_locale_status_update ON evaluation_update_translations (locale, status, update_id);
