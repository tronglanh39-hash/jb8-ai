-- JB8.ai — D1 migration 094（趣社区下架阶段 2 + 阶段 3 整合：首页排布 community→games，2026-12-05）
-- 补 C1（阶段 3 共用文件整合）留下的 D1 缺口：代码侧 DEFAULT_HOME_LAYOUT 已把
-- 末位 community 改为 games，但生产 page_layouts 的 home 已发布行仍是 090 终态
--   ["search","partners","prices","chains","rewards","official","articles","community"]
-- #17 上线后 getHomeLayout 只保留已知模块名，会把 community 丢弃且不补 games——
-- 首页将少一个模块、游戏入口不上首页。本迁移按 090 的 REPLACE 写法把末位
-- （任意位置）的 "community" 换成 "games"，位置不变；LIKE + NOT LIKE 守卫
-- 保证幂等（重跑改 0 行），管理员自定义顺序同样被换位（community 模块已不
-- 存在，换 games 是同一终态）。
--
-- 注意：role_permissions 的 games 行不在此迁移——迁移 089 已插（operator、
-- super_admin 读+写），生产库读回已确认在位；tests/role-permissions.test.ts
-- 失败只是该测试只种了 068 未种 089（测试层缺口，已在测试里补种 089）。
--
-- 另删 page_layouts /community 排布孤儿行：/community 页已删，后台排布编辑
-- LAYOUT_MODULES 也已移除该页项。
--
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-094-home-layout-community-to-games-20261205.sql
-- 线上随部署 #17 与迁移 088、093 一起应用；应用前请备份 D1。

-- ① home 已发布排布：community → games（原位替换，任意顺序均适用）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"community"', '"games"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"community"%'
   AND modules NOT LIKE '%"games"%';

-- ② 删 /community 排布孤儿行。
DELETE FROM page_layouts WHERE page = 'community';
