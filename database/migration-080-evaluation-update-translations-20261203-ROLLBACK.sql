-- ROLLBACK 080：删除 evaluation_update_translations 表（译文随表删除）。
-- 注意：本迁移只建表；回滚后读路径回退原文、写路径跳过翻译，发布本身不受影响。

DROP TABLE IF EXISTS evaluation_update_translations;
