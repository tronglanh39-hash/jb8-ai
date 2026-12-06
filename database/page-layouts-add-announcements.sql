-- JB8.ai — G4 §3c 平台公告首页接线（2026-12-06，部署 #18）
-- 把已发布 home 排布里 official 之后插入 announcements，与
-- lib/site-config.ts DEFAULT_HOME_LAYOUT 顺序一致：
-- search, partners, prices, chains, rewards, official,
-- announcements, articles, games。
-- 仅匹配 official 后紧跟 articles 的行（即生产现行排布）；已含
-- announcements 的行不动，幂等可重跑。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official","articles"', '"official","announcements","articles"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official","articles"%'
   AND modules NOT LIKE '%"announcements"%';
