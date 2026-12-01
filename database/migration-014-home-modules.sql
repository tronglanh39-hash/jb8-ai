-- JB8.ai — D1 migration 014（E 组，2026-11-27 大扩容）
-- 首页新增两大模块：三大分类（categories）与奖励精选（rewards）。
--
-- 背景（docs/INVENTORY_GAP_31PLATFORMS.md §3 P1-3）：
--   首页缺“三大分类”区块与“奖励精选区”。代码层已就绪：
--   lib/site-config.ts DEFAULT_HOME_LAYOUT 含两新模块；
--   app/api/admin/layouts/[page]/route.ts LAYOUT_MODULES.home 已开放两模块，
--   后台排布编辑可调顺序/显隐；app/[locale]/page.tsx 按 page_layouts.home
--   渲染两区（分类数量按平台列表统计、Fun Web 为空显示 Coming Soon；
--   奖励精选只取 platform_rewards 已发布行，无有效奖励时整区隐藏）。
--
-- 本迁移只做一件事：把已发布 home 排布里缺失的两模块补进默认位置
-- （Partners 轮播之后、实时价格之前），且仅当该行仍为旧默认顺序时才改；
-- 管理员已自定义过的排布（顺序/显隐被改过）一律不动，由管理员在后台
-- 排布编辑里自行添加。语句可重复执行（幂等）。
-- 新建库不受影响：migration-003 种子行仍为旧五模块，本迁移随后补齐。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-014-home-modules.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。

UPDATE page_layouts
   SET modules = '["search","partners","categories","rewards","prices","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","prices","official","community"]';
