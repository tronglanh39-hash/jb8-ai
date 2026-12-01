-- JB8.ai — D1 migration 032（F2 后台功能补齐组，2026-11-28）
--
-- 内容（只做 F2 范围，见 docs/FRONTEND_BACKEND_MAP.md F2 小节）：
--  1. G2：清理已发布首页排布与首页草稿里残留的已移除 `categories` 模块
--     （migration-025 只覆盖了两种已知默认顺序；管理员自定义过的排布、
--      草稿里的 categories 仍会让排布页点保存/发布即 400）。
--     本迁移用字符串替换处理 categories 在数组任意位置的情况；代码层
--     PUT/发布接口同时改为自动剔除未知模块并返回提示（见
--     app/api/admin/layouts/[page]/route.ts），排布页会标出未知模块行。
--  2. G7/N09：`users.locale`（用户最近一次注册/登录时的语言，供通知按
--     用户语言生成标题/正文；空 = 未知，按中文兜底）与
--     `notifications.locale`（该条通知实际使用的语言；空 = 历史中文通知）。
--  3. N16：新增 `account_deletion_requests` 注销申请受理表，并从审计日志
--     （action='user.delete_request'）回填历史申请（pending 状态）。
--     注销申请此前只写审计 + 发受理通知，无工单式受理入口。
--  4. 其余 F2 项（弹窗 PATCH 语义、显示数据接口诚实报错、术语表 CRUD、
--     通知手动发送、法律页数据驱动）不需要新表：术语表复用 glossary，
--     法律页复用 articles（category='legal'），见对应接口与页面。
--
-- 应用：python3 scripts/apply-d1.py database/migration-032-f2-backend-gaps.sql
-- （由集成组统一应用到线上 D1；应用前请备份 D1。）
-- 注意：ALTER TABLE ADD COLUMN 不可重复执行——本迁移只应用一次；
-- 若库里已有同名列，请跳过对应 ALTER 句再应用其余语句。
-- ============================================================================

-- G2：清理首页已发布排布里的 categories（任意位置）。
UPDATE page_layouts
   SET modules = REPLACE(
                 REPLACE(
                   REPLACE(modules, '"categories",', ''),
                   ',"categories"', ''),
                 '"categories"', ''),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND modules LIKE '%categories%';

-- G2：清理首页排布草稿（system_settings.layout_draft_home 的 JSON 文本
-- 里同样含 modules 数组）里的 categories。
UPDATE system_settings
   SET value = REPLACE(
                 REPLACE(
                   REPLACE(value, '"categories",', ''),
                   ',"categories"', ''),
                 '"categories"', ''),
       updated_at = datetime('now')
 WHERE key = 'layout_draft_home'
   AND value LIKE '%categories%';

-- G7/N09：用户语言（最近一次注册/登录时记录的语言）。
ALTER TABLE users ADD COLUMN locale TEXT NOT NULL DEFAULT '';

-- G7/N09：通知实际使用的语言。
ALTER TABLE notifications ADD COLUMN locale TEXT NOT NULL DEFAULT '';

-- N16：注销申请受理表。
CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at TEXT,
  processed_by TEXT,
  processed_by_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_status ON account_deletion_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_user ON account_deletion_requests(user_id, created_at);

-- N16：从审计日志回填历史注销申请（只回填尚未建行的）。
-- after_json 形如 {"reason": "..."}；actor_email 为申请人邮箱。
INSERT INTO account_deletion_requests (id, user_id, email, reason, status, created_at)
SELECT 'adr_' || lower(hex(randomblob(12))),
       a.entity_id,
       COALESCE(a.actor_email, ''),
       COALESCE(json_extract(a.after_json, '$.reason'), ''),
       'pending',
       a.created_at
  FROM audit_logs a
 WHERE a.action = 'user.delete_request'
   AND a.entity = 'users'
   AND NOT EXISTS (
     SELECT 1 FROM account_deletion_requests d
      WHERE d.user_id = a.entity_id AND d.created_at = a.created_at
   );
