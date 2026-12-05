-- 089 回滚：JB8 游戏模块建表（2026-12-05，fun-removal 阶段 3）
-- 删 4 张游戏表 + role_permissions 的 games 种子行（2 行）。
-- 注意：只删本迁移建的表与行；不删其他表，不动游戏业务数据之外的任何行。
-- 业务数据行（后台录入的游戏/分类/供应商）随表删除一并消失，回滚前须确认
-- 已无须保留的真实游戏数据（上线初期表为空，回滚无数据损失）。

DROP TABLE IF EXISTS game_display_config;
DROP TABLE IF EXISTS games;
DROP TABLE IF EXISTS game_providers;
DROP TABLE IF EXISTS game_categories;

DELETE FROM role_permissions WHERE module = 'games';
