-- JB8.ai — D1 migration 020（A 组，2026-11-27）
-- 编号说明（F 组集成，2026-11-27）：本文件原编号 015，与 B 组
-- migration-015-funweb-adjust.sql 撞号；按总协调人决定，A 组本文件
-- 重编号为 020，B 组保持 015。应用顺序：015（B）→ 016 → 017 → 018 →
-- 019 → 020（本文件）。内容未改，只改编号与本行注释。
-- 首页顺序 + 轮播/奖励精选范围（用户 2026-11-27 23:28 决定）。
--
-- 1) 首页默认顺序：实时价格（prices）移到奖励精选（rewards）之上。
--    新默认：search → partners → categories → prices → rewards →
--    official → community（代码默认值见 lib/site-config.ts
--    DEFAULT_HOME_LAYOUT；后台 /admin/content「排布编辑」仍可调顺序/显隐）。
-- 2) 轮播与奖励精选的分类范围不建新表：由 system_settings 的
--    home_carousel_categories / home_featured_reward_categories
--   （JSON 数组）控制，代码默认值均为 ["cex","dex","casino"]，
--    无键时即默认 44 家口径；后台写接口 /api/admin/settings 校验。
--
-- 本迁移只做一件事：把已发布 home 排布里仍为旧默认顺序的行改为新默认
-- 顺序，且仅当该行仍为旧默认顺序时才改；管理员已自定义过的排布
-- （顺序/显隐被改过）一律不动，由管理员在后台排布编辑里自行调整。
-- 语句可重复执行（幂等）。
-- 新建库不受影响：migration-003 种子行仍为旧五模块，migration-014
-- 随后补齐为七模块旧顺序，本迁移再改为七模块新顺序；若 migration-014
-- 未应用（库仍为旧五模块），第二条 UPDATE 直接补为七模块新顺序。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-020-home-order-carousel-rewards.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。

UPDATE page_layouts
   SET modules = '["search","partners","categories","prices","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","categories","rewards","prices","official","community"]';

UPDATE page_layouts
   SET modules = '["search","partners","categories","prices","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","prices","official","community"]';
