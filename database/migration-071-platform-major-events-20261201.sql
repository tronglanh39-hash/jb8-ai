-- 071 平台详情页“平台动向”左列重大事件 + 采集状态（2026-12-01）
-- 幂等：全部 IF NOT EXISTS / INSERT OR IGNORE；重跑 0 变更。
-- 约定（沿用 063/066/068/070）：只建新表，不动现有表；不设跨表外键
-- （platform_slug 只存文本，应用层关联；平台下架时事件行保留，
-- 公开读按 platforms.deleted_at IS NULL 再过滤一次，见 lib/platform-events.ts）；
-- 审计复用 audit_logs（action 为自由文本，无需改表）。
-- 种子数据：不写。重大事件是人工编辑内容，无可信的批量种子；首批事件由后台人工录入。
-- 部署顺序：067 → 068 → 069 → 070 → 071。

CREATE TABLE IF NOT EXISTS platform_major_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,              -- 任意平台 slug（不限 43 家评测品牌；须在 platforms 表存在，应用层校验）
  title TEXT NOT NULL,                      -- 标题（必填，人工编辑；上限 200 字符，API 层校验）
  summary TEXT,                             -- 一句话摘要（可空；为空时卡片只显示标题）
  event_type TEXT NOT NULL DEFAULT 'other' CHECK (event_type IN (
    'listing','delisting','partnership','product_launch','security_incident',
    'regulatory','funding','rebrand','maintenance','other')),
  source_name TEXT NOT NULL,                -- 来源名称（如 "Binance 官方公告"；必填，展示用）
  source_url TEXT NOT NULL CHECK (           -- 来源链接（必填；无来源链接不发布，见设计文档 §2.4）
    source_url LIKE 'http://%' OR source_url LIKE 'https://%'),
  published_at TEXT NOT NULL,               -- 事件发布时间（ISO 8601；人工填写的事件发生时间，不是入库时间）
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,     -- 手动排序（同时间越大越靠前；与 evaluation_updates 同约定）
  is_pinned INTEGER NOT NULL DEFAULT 0,      -- 1 = 置顶（首屏最多 3 条，复用 MAX_PINNED 语义；是否启用由 Lane B 定，表先留列）
  created_by TEXT,                           -- 录入人邮箱
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL DEFAULT '',
  UNIQUE (platform_slug, source_url)         -- 去重键：同一平台同一来源链接只存一条（与 evaluation_updates 同约定）
);
CREATE INDEX IF NOT EXISTS idx_platform_major_events_feed
  ON platform_major_events (platform_slug, status, published_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS evaluation_collection_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,              -- '' 空串 = 全站批次（v1 导入是按批次多品牌的，行按品牌写；全站汇总行 slug 为 ''）
  batch TEXT NOT NULL,                      -- 批次号（如 20261201-14；失败时为尝试的批次号或 'manual'）
  status TEXT NOT NULL CHECK (status IN ('success','failed')),
  items_published INTEGER NOT NULL DEFAULT 0,
  items_draft INTEGER NOT NULL DEFAULT 0,
  items_skipped INTEGER NOT NULL DEFAULT 0,
  error TEXT,                               -- 失败原因（人工可读短句；成功时 NULL）
  ran_at TEXT NOT NULL DEFAULT (datetime('now')),
  run_by TEXT NOT NULL DEFAULT ''           -- 'import-api' / 操作人邮箱 / 'agent-cron'
);
CREATE INDEX IF NOT EXISTS idx_eval_collection_runs_brand
  ON evaluation_collection_runs (platform_slug, ran_at DESC, id DESC);
