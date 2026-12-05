-- JB8.ai — D1 migration 090（首页「最新文章」模块，2026-12-05）
-- 文章系统决策包第 3 项（推荐 B，用户定）：首页新增「最新文章」模块，
-- 位置在 official 之后、community（将变 games）之前；默认顺序变为
--   ["search","partners","prices","chains","rewards","official","articles","community"]
-- （与 lib/site-config.ts DEFAULT_HOME_LAYOUT 一致）。
--
-- 写法（D-A6，2026-12-05 18:35 修订）：REPLACE 式幂等 UPDATE，按 official
-- 后一位匹配多条变体——现行 7 模块串、games 互换后串、G4 公告块插入后串、
-- official 为末位、以及其他任意后继模块。无论下架 lane（088/089）、
-- G4 渲染 lane 的 page_layouts SQL 以何顺序应用，本迁移都能把 articles
-- 插到 official 之后；终态均为 official 之后含 articles 与 announcements
--（相对顺序以执行顺序为准，两者都合理）、末位为 games。
-- 每条 UPDATE 只在对应旧串出现且尚未含 articles 时生效（LIKE 守卫 +
-- NOT LIKE '%"articles"%' 幂等守卫），重跑改 0 行；管理员已自定义过
-- 的排布（顺序/显隐被改过）只要含 official 串同样被插 articles——
-- 与 migration-082 只改确切默认顺序不同，本迁移按位置语义改写，
-- 因 articles 是新增模块而非既有模块的移位，自定义排布也应获得它；
-- 管理员仍可在后台排布编辑里关闭或移动 articles（LAYOUT_MODULES.home
-- 已补 articles）。已含 articles 的行一律不动（不重复插入、不改位置）。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-090-home-articles-module-20261205.sql
-- 线上由协调人随部署一起应用（本 lane 不直接应用线上 D1）；应用前请备份 D1。

-- 变体 1：现行 7 模块串（official 后为 community）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official","community"', '"official","articles","community"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official","community"%'
   AND modules NOT LIKE '%"articles"%';

-- 变体 2：下架 lane 把 community 换 games 后的串（official 后为 games）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official","games"', '"official","articles","games"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official","games"%'
   AND modules NOT LIKE '%"articles"%';

-- 变体 3：G4 公告块已插到 official 之后（official 后为 announcements）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official","announcements"', '"official","articles","announcements"'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official","announcements"%'
   AND modules NOT LIKE '%"articles"%';

-- 变体 4：official 为末位（无后继模块）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official"]', '"official","articles"]'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official"]%'
   AND modules NOT LIKE '%"articles"%';

-- 变体 5（兜底）：official 后为其他任意模块（未来新增模块、或 G4/下架
-- lane 组合后的其他串）。前四条已命中的行含 articles，守卫跳过。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"official",', '"official","articles",'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"official",%'
   AND modules NOT LIKE '%"articles"%';
