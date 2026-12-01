-- migration-063 ROLLBACK：逆序清理（须实测可用）
-- 注意：回滚会删除已导入的 17 家数据——回滚只在迁移刚上、导入尚未发生
-- （或导入可重跑）时用；导入完成后回滚须先导出数据备份。
DROP TABLE IF EXISTS evaluation_audit;
DROP TABLE IF EXISTS evaluation_countries;
DROP TABLE IF EXISTS evaluation_meta;
DROP TABLE IF EXISTS evaluation_scores;
DROP TABLE IF EXISTS evaluation_modules;
UPDATE platform_categories SET name = 'Crypto Casino' WHERE slug = 'casino';
