-- 064 六维评测：evaluation_meta 补三列展示文案（2026-12-01）
-- 原因：063 建表时漏了导入文件的三个逐家展示字段（D14 要求 restricted_count_label
-- 一字不改保留，如 Stake“受限 45-46”、BetFury“受限约 71-73”、Roobet 两套并列；
-- restricted_note / supported_note 为逐家说明文字，文章页受限国家区渲染用）。
-- ALTER 不可重复执行，本文件只执行一次（与 migration-013 同例）；
-- 重跑前先 SELECT pragma_table_info(evaluation_meta) 核对，列已存在则跳过本文件。
ALTER TABLE evaluation_meta ADD COLUMN restricted_count_label TEXT;
ALTER TABLE evaluation_meta ADD COLUMN restricted_note TEXT;
ALTER TABLE evaluation_meta ADD COLUMN supported_note TEXT;
