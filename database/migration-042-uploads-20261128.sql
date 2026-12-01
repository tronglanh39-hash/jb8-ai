-- JB8.ai 上传存储 — migration-042（A 组，2026-11-28）
--
-- 背景：帖子/文章/广告图片此前只能贴 http(s) 外链，本地文件直传未做。
-- 本轮开通 R2 对象存储（bucket 名 jb8-ai-uploads，绑定名 UPLOADS，见
-- wrangler.toml）+ 服务端上传接口 POST /api/uploads；本迁移只建
-- 元数据表与默认上传配置，不存文件本体、不存原始 IP、不存密钥。
--
-- 注意：R2 桶本身需在 Cloudflare Dashboard 先启用 R2 后创建（2026-11-28
-- 实测：账号未启用 R2 时 API 返回 403 code 10042 "Please enable R2
-- through the Cloudflare Dashboard"，且开通需绑定付款方式；免费额度内
-- 费用为 $0）。桶未建好前 wrangler.toml 的绑定声明 harmless：本地
-- wrangler dev / Miniflare 会用本地模拟 R2，线上部署须先建桶（见部署清单）。
--
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-042-uploads-20261128.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。
-- 本文件幂等：CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS +
-- INSERT OR IGNORE，重复执行安全。
--
-- 新增表 uploads：
--   uploads.id            TEXT    主键（upl_ 前缀，见 lib/d1.ts newId）
--   uploads.owner_id      TEXT    上传者用户 id（社区用户 id 或管理员 id）
--   uploads.owner_email   TEXT    上传者邮箱（审计用；不存 IP）
--   uploads.owner_kind    TEXT    'user'（社区登录用户）/ 'admin'（管理员）
--   uploads.r2_key        TEXT    UNIQUE，R2 对象 key，如 uploads/post/2026/11/<随机>.jpg
--   uploads.url           TEXT    稳定访问地址 /api/uploads/file/<r2_key>
--   uploads.mime          TEXT    服务端魔数校验后的真实 MIME（不信任客户端声明）
--   uploads.size_bytes    INTEGER 文件字节数
--   uploads.purpose       TEXT    post（帖子）/ article（文章封面）/ ad（广告素材）
--   uploads.original_name TEXT    用户原始文件名（仅展示/审计，不用于存储路径）
--   uploads.created_at    TEXT    DEFAULT (datetime('now'))
--
-- 配置：system_settings.upload_config（JSON），后台可配，见 lib/uploads.ts
-- DEFAULT_UPLOAD_CONFIG；缺键时读默认，不依赖本迁移的种子行。

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  owner_kind TEXT NOT NULL DEFAULT 'user' CHECK (owner_kind IN ('user', 'admin')),
  r2_key TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  purpose TEXT NOT NULL DEFAULT 'post' CHECK (purpose IN ('post', 'article', 'ad')),
  original_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_uploads_owner ON uploads (owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_uploads_created ON uploads (created_at);
CREATE INDEX IF NOT EXISTS idx_uploads_purpose ON uploads (purpose, created_at);

-- 默认上传配置（后台 /admin/settings 上传一节可改；值与 lib/uploads.ts
-- DEFAULT_UPLOAD_CONFIG 一致，库里缺键时代码读默认）。
INSERT OR IGNORE INTO system_settings (key, value) VALUES (
  'upload_config',
  '{"maxFileSizeMB":5,"allowedMimes":["image/jpeg","image/png","image/webp","image/gif"],"maxUploadsPerHour":20,"maxUploadsPerDay":100}'
);
