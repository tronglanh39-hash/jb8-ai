-- ROLLBACK 071：删除 platform_major_events 与 evaluation_collection_runs 表（及索引随表删除）。
-- 注意：回滚后详情页“平台动向”左列无数据（公开读缺表即空态，不 500），
-- 右列“更新于 xx:xx”回退到 evaluation_updates MAX(collected_at)（由 Lane C 实现）。
DROP TABLE IF EXISTS platform_major_events;
DROP TABLE IF EXISTS evaluation_collection_runs;
