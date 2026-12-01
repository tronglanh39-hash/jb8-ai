-- JB8.ai — D1 migration 006 (后台深化，2026-11-26)
-- 新增：平台奖励信息（platform_rewards）、平台 FAQ（platform_faqs）、
-- 平台公告（platform_announcements）；platform_translations 补按语言链接字段。
-- 只追加新表/新列，不改旧表结构；新表语句可重复执行（幂等）。
-- ALTER TABLE … ADD COLUMN 不可重复执行：本文件只执行一次。
-- Apply（部署前，线上库必须先执行；本地验证用 D1 本地库）：
--   python3 scripts/apply-d1.py database/migration-006-platform-rewards.sql
--
-- 规则（与任务书一致）：
--  * 奖励信息：每个平台每个语言一行（UNIQUE(platform_id, locale)），
--    含标题、奖励文案、条款、按钮文案、徽章 + 免责小字 disclaimer。
--    disclaimer 存在 DB 里、后台可编辑，绝不写死在前端；新建时如未填，
--    由 API 按语言填入 lib/rewards.ts 的 DEFAULT_DISCLAIMERS 默认文案。
--  * 公开读取：某语言无已发布行时只回退英文（fallback_en），并在响应里
--    标注 translation_status / fallback_locale / machine_translated，
--    绝不悄悄回退中文；英文也没有时返回空（404），不编造。
--  * FAQ / 公告：按平台 + 语言 + 排序管理；公开读取同样只回退英文。
--  * 官方/推广/备用链接按语言可编辑：platform_translations 新增
--    official_url / affiliate_url / backup_url 三列；为空时前台沿用
--    platforms 表的主链接（回退逻辑在 lib/content.ts，后续由前台组接；
--    本次只做数据层 + 后台编辑，不动前台渲染）。

-- 1) 平台奖励信息：每平台每语言一条奖励卡片内容
CREATE TABLE IF NOT EXISTS platform_rewards (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  terms TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  disclaimer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_id, locale)
);
CREATE INDEX IF NOT EXISTS idx_platform_rewards_platform ON platform_rewards(platform_id, locale, status);

-- 2) 平台 FAQ：按平台 + 语言 + 排序，多条
CREATE TABLE IF NOT EXISTS platform_faqs (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  question TEXT NOT NULL DEFAULT '',
  answer TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_faqs_platform ON platform_faqs(platform_id, locale, status, sort_order);

-- 3) 平台公告：按平台 + 语言 + 排序，多条（前台“平台公告”区改版为“奖励信息”后，
--    公告仍由本表管理，供后续公告流/站内公告复用）
CREATE TABLE IF NOT EXISTS platform_announcements (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_announcements_platform ON platform_announcements(platform_id, locale, status, sort_order);

-- 4) 平台翻译表：按语言的官方/推广/备用链接（空 = 沿用 platforms 主链接）
ALTER TABLE platform_translations ADD COLUMN official_url TEXT NOT NULL DEFAULT '';
ALTER TABLE platform_translations ADD COLUMN affiliate_url TEXT NOT NULL DEFAULT '';
ALTER TABLE platform_translations ADD COLUMN backup_url TEXT NOT NULL DEFAULT '';
