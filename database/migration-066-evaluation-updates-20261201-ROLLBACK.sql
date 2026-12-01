-- migration-066 ROLLBACK：逆序清理（只删 066 新建的两张表）
-- 注意：回滚会删除已导入的账号与动态——回滚只在迁移刚上、导入尚未发生
-- （或导入可重跑）时用；导入完成后回滚须先导出数据备份。
DROP TABLE IF EXISTS evaluation_updates;
DROP TABLE IF EXISTS evaluation_accounts;
