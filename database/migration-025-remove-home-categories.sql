-- JB8.ai — D1 migration 025（首页分类区块移除组，2026-11-28）
-- 用户决定（2026-11-28 02:00）：把首页的「分类」四卡片区块
-- （Crypto CEX 15 / Chain DEX 13 / Crypto Casino 16 / Fun Web 8）
-- 从首页移除。分类页 /[locale]/apps 与 /[locale]/apps/[category]
-- 及 Web3 App 总览一律不动；首页其他模块不受影响。
--
-- 本迁移只做一件事：把已发布 home 排布里仍为已知默认顺序的行去掉
-- categories，改后默认顺序为
--   ["search","partners","prices","rewards","official","community"]
-- （与 lib/site-config.ts DEFAULT_HOME_LAYOUT 一致）。
-- 语句可重复执行（幂等）。
-- 覆盖两种已知默认顺序：
--   1) migration-020 产出的顺序（prices 在 rewards 之前）；
--   2) migration-014 产出的旧顺序（rewards 在 prices 之前；
--      若 migration-020 未应用才残留，本迁移顺带归一为新默认顺序，
--      与 migration-020 的目标一致）。
-- 管理员已自定义过的排布（顺序/显隐被改过）按 migration-014/020 的
-- 既有惯例不由本迁移改写；但代码层已兜底：getHomeLayout
-- （lib/site-config.ts）只保留 DEFAULT_HOME_LAYOUT 内的已知模块名，
-- 残留的 categories 在读出时即被丢弃，前台不渲染、不占位；
-- 后台排布编辑的 home 可用模块也已去掉 categories，不可再加回。
-- 新建库不受影响：migration-003 种子行（五模块）→ 014 → 020 →
-- 本迁移，最终为六模块新默认顺序。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-025-remove-home-categories.sql
-- 线上由总协调人随部署一起应用（本组不直接应用线上 D1）；应用前请备份 D1。

UPDATE page_layouts
   SET modules = '["search","partners","prices","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","categories","prices","rewards","official","community"]';

UPDATE page_layouts
   SET modules = '["search","partners","prices","rewards","official","community"]',
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules = '["search","partners","categories","rewards","prices","official","community"]';
