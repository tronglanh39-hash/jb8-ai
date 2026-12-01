-- JB8.ai — D1 migration 058（2026-11-30，社区分类俄语名，Top-5 第二阶段）
--
-- 编号：058（原定 057，因并行聊天推广链接 lane 占用 056 而顺延一位；060 为 SEO 表，不占）。
-- community_categories 加 name_ru 列 + 4 行种子 UPDATE。
-- 俄语译文按改法清单拟定（与 locales/ru.json 的 community 组同口径），
-- 全部需母语者复核后方可随部署上线；staging 验收只认“显示俄语、无中文残留”。
--   home  Web3 / daily  Повседневная жизнь / bazaar  Базар / deals  Скидки и акции
-- ALTER ADD COLUMN 在 SQLite/D1 上可重复执行会报 duplicate column name，
-- 故本文件为一次性迁移（只执行一次）；UPDATE 幂等（按 slug 精确匹配）。
ALTER TABLE community_categories ADD COLUMN name_ru TEXT NOT NULL DEFAULT '';
UPDATE community_categories SET name_ru = 'Web3' WHERE slug = 'home';
UPDATE community_categories SET name_ru = 'Повседневная жизнь' WHERE slug = 'daily';
UPDATE community_categories SET name_ru = 'Базар' WHERE slug = 'bazaar';
UPDATE community_categories SET name_ru = 'Скидки и акции' WHERE slug = 'deals';
