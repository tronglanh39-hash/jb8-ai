-- migration-086-uploads-purpose-globe-20261204.sql
-- JB8.ai Globe module (globe-module-20261204, lane 3b): uploads.purpose CHECK
-- 加 'globe' 取值。
--
-- 背景：生产站 /api/uploads/file/uploads/globe/* 四张贴图全 404，根因之一是
-- uploads 表 purpose CHECK 只允许 ('post','article','ad')（migration-042），
-- lane 1 登记 4 条 globe 行时 purpose 只能暂用 article 占位。SQLite 不能
-- ALTER CHECK，改用表重建。
-- 步骤：CREATE uploads_new（含新 CHECK）→ INSERT SELECT 全量复制 →
-- DROP TABLE uploads → RENAME uploads_new TO uploads → 重建三个索引。
-- 幂等：重跑时 uploads_new 不存在（上次已改名），全量复制后 DROP/RENAME，
-- 数据与 CHECK 均保持一致，无行丢失、无重复。
-- 注意：本迁移只改 CHECK 与索引，不改任何行；globe 行 purpose 由 article
-- 改 globe 是 lane 3b 的后续 UPDATE（迁移应用后执行），不在本文件内。
-- No BEGIN TRANSACTION.

CREATE TABLE uploads_new (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  owner_kind TEXT NOT NULL DEFAULT 'user' CHECK (owner_kind IN ('user', 'admin')),
  r2_key TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  purpose TEXT NOT NULL DEFAULT 'post' CHECK (purpose IN ('post', 'article', 'ad', 'globe')),
  original_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO uploads_new SELECT * FROM uploads;

DROP TABLE uploads;

ALTER TABLE uploads_new RENAME TO uploads;

CREATE INDEX idx_uploads_owner ON uploads (owner_id, created_at);
CREATE INDEX idx_uploads_created ON uploads (created_at);
CREATE INDEX idx_uploads_purpose ON uploads (purpose, created_at);
