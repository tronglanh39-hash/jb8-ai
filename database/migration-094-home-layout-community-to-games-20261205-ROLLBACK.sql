-- JB8.ai — D1 migration 094 ROLLBACK（趣社区下架阶段 2 + 阶段 3 整合，2026-12-05）
-- 仅在部署 #17 回滚时手工应用；应用前请备份 D1。

-- ① home 已发布排布：games → community（原位换回）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"games"', '"community"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"games"%'
   AND modules NOT LIKE '%"community"%';

-- ② 恢复 /community 排布行（部署 #17 前生产原值）。
INSERT OR IGNORE INTO page_layouts (page, modules, status, updated_at) VALUES
  ('community', '["official","categories","posts"]', 'published', datetime('now'));
