-- 068 角色权限矩阵：角色×模块×读/写（2026-12-01）
-- 幂等：全部 IF NOT EXISTS / INSERT OR IGNORE；重跑 0 变更。
-- 约定（沿用 063/066）：只建新表，不动现有表；不设跨表外键
-- （role / module 只存文本，应用层关联）；审计复用 audit_logs
-- （action 为 role_permissions.update，无需改表）。
-- 语义：role_permissions 只存“有权限”的行；某角色某模块无行 = 无权限。
-- 种子 = lib/role-permissions.ts 现行代码矩阵的等价转换：
--   不带 :read 后缀的键 → 读+写；audit:read → audit 模块只读；
--   super_admin（代码 "*"）→ 全部 12 模块读+写。
-- 服务端判定（lib/auth.ts）：读库，表不存在或某角色无行时回退代码矩阵，
-- 故迁移前后、部署前后行为一致；后台改完下一请求即生效。

CREATE TABLE IF NOT EXISTS role_permissions (
  role TEXT NOT NULL CHECK (role IN ('super_admin','operator','ad_operator','editor','analyst')),
  module TEXT NOT NULL,
  can_read INTEGER NOT NULL DEFAULT 0,
  can_write INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (role, module)
);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions (role);

-- 种子：super_admin 全部 12 模块读+写（共 12 行）
INSERT OR IGNORE INTO role_permissions (role, module, can_read, can_write, updated_by) VALUES
  ('super_admin', 'platforms', 1, 1, 'migration-068'),
  ('super_admin', 'fun_sites', 1, 1, 'migration-068'),
  ('super_admin', 'ads', 1, 1, 'migration-068'),
  ('super_admin', 'communities', 1, 1, 'migration-068'),
  ('super_admin', 'articles', 1, 1, 'migration-068'),
  ('super_admin', 'translations', 1, 1, 'migration-068'),
  ('super_admin', 'chains', 1, 1, 'migration-068'),
  ('super_admin', 'settings', 1, 1, 'migration-068'),
  ('super_admin', 'dashboard', 1, 1, 'migration-068'),
  ('super_admin', 'affiliate', 1, 1, 'migration-068'),
  ('super_admin', 'seo', 1, 1, 'migration-068'),
  ('super_admin', 'audit', 1, 1, 'migration-068');

-- 种子：operator 10 模块读+写 + audit 只读（共 11 行）
INSERT OR IGNORE INTO role_permissions (role, module, can_read, can_write, updated_by) VALUES
  ('operator', 'platforms', 1, 1, 'migration-068'),
  ('operator', 'fun_sites', 1, 1, 'migration-068'),
  ('operator', 'ads', 1, 1, 'migration-068'),
  ('operator', 'communities', 1, 1, 'migration-068'),
  ('operator', 'articles', 1, 1, 'migration-068'),
  ('operator', 'translations', 1, 1, 'migration-068'),
  ('operator', 'chains', 1, 1, 'migration-068'),
  ('operator', 'settings', 1, 1, 'migration-068'),
  ('operator', 'dashboard', 1, 1, 'migration-068'),
  ('operator', 'seo', 1, 1, 'migration-068'),
  ('operator', 'audit', 1, 0, 'migration-068');

-- 种子：ad_operator 3 模块读+写（共 3 行）
INSERT OR IGNORE INTO role_permissions (role, module, can_read, can_write, updated_by) VALUES
  ('ad_operator', 'ads', 1, 1, 'migration-068'),
  ('ad_operator', 'affiliate', 1, 1, 'migration-068'),
  ('ad_operator', 'dashboard', 1, 1, 'migration-068');

-- 种子：editor 5 模块读+写（共 5 行）
INSERT OR IGNORE INTO role_permissions (role, module, can_read, can_write, updated_by) VALUES
  ('editor', 'fun_sites', 1, 1, 'migration-068'),
  ('editor', 'articles', 1, 1, 'migration-068'),
  ('editor', 'translations', 1, 1, 'migration-068'),
  ('editor', 'dashboard', 1, 1, 'migration-068'),
  ('editor', 'seo', 1, 1, 'migration-068');

-- 种子：analyst 仅 dashboard 读+写（代码 "dashboard" 键的等价转换，共 1 行）
INSERT OR IGNORE INTO role_permissions (role, module, can_read, can_write, updated_by) VALUES
  ('analyst', 'dashboard', 1, 1, 'migration-068');
