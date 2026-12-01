-- 066 六维评测“最新动态”：官方账号登记 + 动态流（2026-12-01）
-- 幂等：全部 IF NOT EXISTS；重跑 0 变更。
-- 约定（沿用 063）：只建新表，不动现有表；不设跨表外键
-- （platform_slug 只存文本，account_id 只存整数，应用层关联）；
-- 审计复用 evaluation_audit（action 为自由文本，无需改表）。

CREATE TABLE IF NOT EXISTS evaluation_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,          -- 43 家之一（platform-list.txt 的 slug）
  module TEXT NOT NULL,                 -- betting | cex | dex
  channel TEXT NOT NULL CHECK (channel IN ('x','telegram','youtube','blog','discord','medium','reddit','other')),
  handle TEXT NOT NULL,                 -- 账号标识，如 @Stake、t.me/stake、youtube.com/@stake
  url TEXT NOT NULL,                    -- 账号主页 URL
  display_name TEXT,                    -- 显示名（为空时用 handle）
  is_official INTEGER NOT NULL DEFAULT 1, -- 1 = 已核实为官方账号；0 = 未核实/待核实
  auto_publish INTEGER NOT NULL DEFAULT 1, -- 该账号来稿是否导入即发布（仅 verified 且 is_official=1 时生效）
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_slug, channel, handle)
);
CREATE INDEX IF NOT EXISTS idx_eval_accounts_slug ON evaluation_accounts (platform_slug, module);

CREATE TABLE IF NOT EXISTS evaluation_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,
  module TEXT NOT NULL,                 -- betting | cex | dex
  account_id INTEGER,                   -- 关联 evaluation_accounts.id（可空；热帖无账号时为 NULL）
  channel TEXT NOT NULL CHECK (channel IN ('x','telegram','youtube','blog','discord','medium','reddit','other')),
  kind TEXT NOT NULL DEFAULT 'official' CHECK (kind IN ('official','hot')),
  title TEXT NOT NULL,                  -- 标题（供料原文标题或人工编辑标题）
  summary TEXT,                         -- 摘要/摘录（可空）
  url TEXT NOT NULL,                    -- 原帖/原文链接（必填；前台出站链接）
  media_url TEXT,                       -- 封面/缩略图（可选）
  published_at TEXT NOT NULL,           -- 原文发布时间（ISO 8601）
  collected_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  sort_order INTEGER NOT NULL DEFAULT 0, -- 手动排序（置顶之外同时间内的顺序；越大越靠前）
  is_pinned INTEGER NOT NULL DEFAULT 0, -- 1 = 置顶（置顶项排在时间流最前）
  source_batch TEXT,                    -- 导入批次号（如 20261201-14），供追溯
  verified INTEGER NOT NULL DEFAULT 0, -- 供料是否已核实（0 = 未核实，永不自动发布）
  created_by TEXT,                      -- 手工录入的操作人邮箱（导入时为 NULL）
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_slug, url)           -- 去重键：同一品牌同一原文 URL 只存一条（重导入幂等）
);
CREATE INDEX IF NOT EXISTS idx_eval_updates_feed ON evaluation_updates (status, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_eval_updates_brand ON evaluation_updates (platform_slug, module, status, published_at DESC, id DESC);
