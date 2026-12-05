-- 077 回滚：恢复旧分类值、恢复 11 值 CHECK、删 cms_categories 表。
-- 顺序：先按篇/整类恢复旧值（此时表无 CHECK），再重建表恢复 CHECK，
-- 最后 DROP TABLE cms_categories。
-- 注意：若 077 应用后管理员新建了频道、且有文章用了新频道 slug，
-- 重建时的 INSERT...SELECT 会被 CHECK 拦住而失败——回滚前须先把这类
-- 文章改回旧分类，否则回滚无法执行。

-- 注意 FK：生产 D1 的 foreign_keys 是开的，cms_article_translations
-- 引用 cms_articles(id)，重建要 DROP 父表，必须先关 FK（077 本文件同款），
-- 批内生效，执行完恢复。
PRAGMA foreign_keys = OFF;

UPDATE cms_articles SET category = 'platform-review' WHERE slug IN ('1inch-review-2026', 'aster-review-2026', 'dydx-review-2026', 'imtoken-review-2026', 'jupiter-review-2026', 'metamask-review-2026', 'pancakeswap-review-2026', 'tokenpocket-review-2026');
UPDATE cms_articles SET category = 'dex-review' WHERE slug IN ('hyperliquid-review-2026', 'lighter-review-2026', 'uniswap-review-2026');
UPDATE cms_articles SET category = 'fun-web-review' WHERE slug = 'top-5-adult-video-sites-2026';
UPDATE cms_articles SET category = 'casino-review' WHERE category = 'casino';
UPDATE cms_articles SET category = 'exchange-review' WHERE slug = 'top-5-crypto-exchanges-2026';
UPDATE cms_articles SET category = 'cex-review' WHERE category = 'exchange';
UPDATE cms_articles SET category = 'community-feature' WHERE category = 'community';
UPDATE cms_articles SET category = 'news' WHERE slug IN ('security-reminder', 'seed-phrase-theft-paths-2026');
UPDATE cms_articles SET category = 'tutorial' WHERE slug IN ('web3-anti-scam-guide-2026', 'seed-phrase-backup-guide-2026');
-- 兜底：security 频道如有其他残留行（部署后新建的防骗文章），回 news
UPDATE cms_articles SET category = 'news' WHERE category = 'security';

-- 重建 cms_articles，恢复 migration-052 的 11 值 category CHECK
--（其余列与约束照搬生产现行定义；数据全量复制，索引重建）。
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

DROP TABLE IF EXISTS cms_categories;

PRAGMA foreign_keys = ON;
