-- JB8.ai — D1 migration 082 ROLLBACK（首页太阳系星轨模块回滚）
-- 把已发布 home 排布里含 chains 的默认顺序还原为旧六模块顺序。
-- 仅匹配 081 改后的确切顺序；管理员自定义排布不动。

UPDATE page_layouts
   SET modules = '["search","partners","prices","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","prices","chains","rewards","official","community"]';
