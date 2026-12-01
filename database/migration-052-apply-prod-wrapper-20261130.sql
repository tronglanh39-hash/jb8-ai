PRAGMA foreign_keys=OFF;
-- JB8.ai CMS 新增两个文章分类：exchange-review / fun-web-review — migration-052（2026-11-30）
--
-- 编号：052。原写 051，与台账（docs/MIGRATION_QUEUE_20261130.md）已分配给
-- AD-C 导航单语的 051（migration-051-nav-ru-labels.sql）撞号，2026-11-30
-- 改号为 052（050 仍预留给 W-D 评分轮，未写文件）；已登记进台账。
--
-- 背景：三篇 Top-5 专题（用户 2026-11-30 09:17 批准翻译 + 发布）中，
-- 赌场篇用现有 casino-review（亚洲五大赌场篇同款），交易所篇 category
-- 为 exchange-review、成人篇为 fun-web-review，两者不在 CMS_CATEGORIES
-- 中，导入校验（lib/cms-articles.ts parseImportDraft）会报 400。
-- 用户 2026-11-30 12:45 决定：按亚洲五大赌场篇的风格对照，差分类就增加分类。
-- 代码侧同步改动（同批）：lib/cms-articles.ts CMS_CATEGORIES /
-- CMS_CATEGORY_LABELS（交易所评测 / 趣站评测）、
-- app/[locale]/(home)/page.tsx ARTICLE_CATEGORY_DICT_KEY、
-- locales/* 10 语言 articleCategory 组（exchangeReview / funWebReview）。
--
-- SQLite / D1 的 ALTER 不能改 CHECK 约束，故按 migration-030 的做法重建
-- cms_articles：新表 category CHECK 扩为 11 值（原 9 值 + 2 新值）。
-- 重建表定义 = migration-030 的表定义 + migration-038 新增的 4 列
-- （editor、brand_links_json、related_articles_json、update_log_json），
-- 其余列与约束照搬；数据全量复制，索引重建。幂等：重建后重复执行会因
-- cms_articles_new 已不存在而报错，属一次性迁移（与 migration-030 同口径）。
-- 注意：migration-050 已由评分规约（docs/RATING_35_SPEC_20261130.md）
-- 预留给 default_stars_3/2/1 三列，本文件用 052，避免编号冲突。

CREATE TABLE cms_articles_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'news'
    CHECK (category IN ('news', 'cex-review', 'dex-review', 'casino-review', 'exchange-review', 'fun-web-review', 'platform-review', 'tutorial', 'community-feature', 'announcements', 'legal')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'withdrawn', 'rejected')),
  author TEXT NOT NULL DEFAULT '',
  editor TEXT NOT NULL DEFAULT '',
  featured_image TEXT NOT NULL DEFAULT '',
  image_alt TEXT NOT NULL DEFAULT '',
  affiliate_disclosure TEXT NOT NULL DEFAULT '',
  risk_disclosure TEXT NOT NULL DEFAULT '',
  brand_links_json TEXT NOT NULL DEFAULT '{}',
  related_articles_json TEXT NOT NULL DEFAULT '[]',
  update_log_json TEXT NOT NULL DEFAULT '[]',
  platform_card_slug TEXT NOT NULL DEFAULT '',
  publish_at TEXT,
  scheduled_at TEXT,
  expires_at TEXT,
  last_verified_at TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO cms_articles_new
  (id, slug, category, status, author, editor, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, brand_links_json,
   related_articles_json, update_log_json, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
SELECT
  id, slug, category, status, author, editor, featured_image, image_alt,
  affiliate_disclosure, risk_disclosure, brand_links_json,
  related_articles_json, update_log_json, platform_card_slug,
  publish_at, scheduled_at, expires_at, last_verified_at,
  view_count, click_count, deleted_at,
  created_by, updated_by, created_at, updated_at
FROM cms_articles;

DROP TABLE cms_articles;

ALTER TABLE cms_articles_new RENAME TO cms_articles;

CREATE INDEX IF NOT EXISTS idx_cms_articles_status ON cms_articles(status);
CREATE INDEX IF NOT EXISTS idx_cms_articles_category ON cms_articles(category);
CREATE INDEX IF NOT EXISTS idx_cms_articles_scheduled ON cms_articles(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_cms_articles_publish ON cms_articles(publish_at);
PRAGMA foreign_keys=ON;
