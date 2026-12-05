-- ROLLBACK 076：删除 platform_major_events.translations_json 列（译文随列删除）。
-- 注意：回滚后非中文详情页左列回退显示中文原文（代码有缺列回退，不 500）。

ALTER TABLE platform_major_events DROP COLUMN translations_json;
