-- migration-043-admin-mfa-20261128.sql — 管理员 TOTP MFA（B 轮，2026-11-28）
--
-- 内容：
--   1. admin_users 加 MFA 列：mfa_enabled / mfa_secret_enc（AES-GCM 密文，
--      密钥来自服务端环境变量 MFA_ENCRYPTION_KEY，绝不明文存）/
--      mfa_recovery_hashes（10 个一次性恢复码的 SHA-256 哈希 JSON 数组）/
--      mfa_enabled_at / mfa_pending_secret_enc / mfa_pending_expires_at
--      （绑定流程进行中的待确认密钥，确认后才转正）。
--   2. 新建 admin_mfa_challenges：登录第二步挑战 token（只存 SHA-256 哈希，
--      15 分钟过期，单次使用，用后记 used_at）。
--   3. 新建 admin_login_attempts：登录限流计数（邮箱 + IP 维度，5 分钟内
--      5 次失败后锁定 15 分钟；计数失败不阻塞登录）。
--
-- 幂等说明：SQLite 没有 ADD COLUMN IF NOT EXISTS（见 migration-017 /
-- migration-031 / migration-040 同款说明），本文件的 6 条 ALTER 只执行
-- 一次——列已存在时重跑会报 duplicate column；CREATE TABLE / CREATE INDEX
-- 均用 IF NOT EXISTS，可重复执行。应用前请先备份（见 docs/BACKUP_RECOVERY.md）。
-- 部署顺序：先应用本迁移，再部署含 MFA 的代码；代码对未应用迁移的旧库
-- 有回退（MFA 视为未启用，登录流程与现在完全一致），但新代码的绑定接口
-- 在缺列库上会返回 503 提示先应用迁移。
-- 环境变量：生产必须先在 Cloudflare Dashboard（或 wrangler secret）设置
--   MFA_ENCRYPTION_KEY=<32 字节 base64>（生成：openssl rand -base64 32），
-- 否则绑定接口返回 503 MFA_CONFIG_MISSING；本地开发缺失时用固定测试密钥
-- 兜底并打日志警告（仅限开发，见 lib/mfa.ts）。
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-043-admin-mfa-20261128.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。

ALTER TABLE admin_users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admin_users ADD COLUMN mfa_secret_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_users ADD COLUMN mfa_recovery_hashes TEXT NOT NULL DEFAULT '[]';
ALTER TABLE admin_users ADD COLUMN mfa_enabled_at TEXT;
ALTER TABLE admin_users ADD COLUMN mfa_pending_secret_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_users ADD COLUMN mfa_pending_expires_at TEXT;

CREATE TABLE IF NOT EXISTS admin_mfa_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES admin_users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mfa_challenges_token ON admin_mfa_challenges(token_hash);
CREATE INDEX IF NOT EXISTS idx_mfa_challenges_user ON admin_mfa_challenges(user_id);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  success INTEGER NOT NULL DEFAULT 0,
  attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email_ip ON admin_login_attempts(email, ip, attempted_at);
