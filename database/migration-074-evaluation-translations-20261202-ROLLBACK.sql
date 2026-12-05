-- ROLLBACK 074：删除 evaluation_translations 表（译文随表删除）。
-- 注意：本迁移只建表 + 写译文；P7 的 evaluation_meta 直接改动不在本迁移内，
--   回滚 074 不影响 evaluation_meta（Stake 标签/备注需另行恢复，见执行记录备份）。

DROP TABLE IF EXISTS evaluation_translations;
