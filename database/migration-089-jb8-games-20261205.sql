-- 089 JB8 游戏模块建表（2026-12-05，fun-removal 阶段 3）
-- 背景：审计 AUDIT.md §9 阶段 3——树里无任何游戏路由/页面/数据表/导航项/
--   词典键，游戏模块全部新建。本迁移只建表 + 权限种子行，不写任何业务
--   数据行：没有真实游戏数据就不上架空列表（铁律），游戏/分类/供应商
--   条目等用户提供真实内容后由后台录入。
-- 内容：
--   game_categories      游戏分类（slug 唯一）
--   game_providers       游戏供应商（slug 唯一；integration_status 只记录
--                        真实接入状态，默认 not_connected，禁伪造）
--   games                游戏（slug 唯一；status draft/published/archived，
--                        默认 draft；play_url 为空时前台不渲染试玩入口）
--   game_display_config  游戏展示配置（key/value 通用键值；前台大厅展示
--                        位由后台改，不另建一套配置系统）
--   role_permissions     module='games' 种子行（operator、super_admin 读/写；
--                        须与迁移同批应用，否则 /api/admin/games/* 的
--                        guard("games") 会 403；D1 矩阵按行生效，无须改代码）
-- 幂等：建表 IF NOT EXISTS；权限行 WHERE NOT EXISTS；重跑改 0 行。
-- 部署顺序：088（阶段 2 删表迁移）之后应用；与 088 无表名冲突。
-- 可逆：ROLLBACK 文件删 4 张表 + 2 行权限种子（不删其他表）。

CREATE TABLE IF NOT EXISTS game_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS game_providers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  website_url TEXT NOT NULL DEFAULT '',
  integration_status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (integration_status IN ('not_connected', 'pending', 'connected')),
  api_base_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rules TEXT NOT NULL DEFAULT '',
  category_id TEXT NOT NULL DEFAULT '',
  provider_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  play_url TEXT NOT NULL DEFAULT '',
  logo_path TEXT NOT NULL DEFAULT '',
  cover_color TEXT NOT NULL DEFAULT '#7C5CFF',
  published_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS game_display_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_games_status ON games (status, sort_order);
CREATE INDEX IF NOT EXISTS idx_games_category ON games (category_id, status);
CREATE INDEX IF NOT EXISTS idx_games_provider ON games (provider_id, status);
CREATE INDEX IF NOT EXISTS idx_games_featured ON games (featured, status);
CREATE INDEX IF NOT EXISTS idx_game_categories_sort ON game_categories (sort_order);
CREATE INDEX IF NOT EXISTS idx_game_providers_sort ON game_providers (sort_order);

-- 权限种子：games 模块（operator / super_admin 读+写；其余角色无）。
-- 注意：role_permissions 表由迁移 068 建；此处只插 games 两行。
INSERT INTO role_permissions (role, module, can_read, can_write, updated_by)
SELECT 'operator', 'games', 1, 1, 'migration-089'
WHERE NOT EXISTS (SELECT 1 FROM role_permissions WHERE role = 'operator' AND module = 'games');

INSERT INTO role_permissions (role, module, can_read, can_write, updated_by)
SELECT 'super_admin', 'games', 1, 1, 'migration-089'
WHERE NOT EXISTS (SELECT 1 FROM role_permissions WHERE role = 'super_admin' AND module = 'games');
