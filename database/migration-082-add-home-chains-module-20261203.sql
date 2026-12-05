-- JB8.ai — D1 migration 082（首页太阳系星轨模块，2026-12-03）
-- 用户决定（2026-12-03 12:46）：主页「支持的链」模块原地替换为 BTC
-- 太阳系多链星轨系统（21 链），点星体开看板；位置在 prices 之后。
--
-- 本迁移只做一件事：把已发布 home 排布里仍为已知默认顺序的行插入
-- chains，改后默认顺序为
--   ["search","partners","prices","chains","rewards","official","community"]
-- （与 lib/site-config.ts DEFAULT_HOME_LAYOUT 一致）。
-- 语句可重复执行（幂等：WHERE 只匹配旧六模块顺序，改后不再匹配）。
-- 管理员已自定义过的排布（顺序/显隐被改过）按 migration-014/020/025
-- 的既有惯例不由本迁移改写；但代码层已兜底：getHomeLayout
-- （lib/site-config.ts）无配置时返回含 chains 的默认顺序；后台排布
-- 编辑的 home 可用模块已补 chains，管理员可自行加回。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-082-add-home-chains-module-20261203.sql
-- 线上由总协调人随部署一起应用（本组不直接应用线上 D1）；应用前请备份 D1。

UPDATE page_layouts
   SET modules = '["search","partners","prices","chains","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","prices","rewards","official","community"]';
