-- JB8.ai — D1 migration 002 (2026-11-25, D 组 V3.2 P1)
-- 平台评分评论 + 资讯评论新表。Apply: python3 scripts/d1-exec.py --file database/migration-002-reviews.sql

-- Migration 002 (2026-11-25, D 组 V3.2 P1)：平台评分评论与资讯评论。
-- 只追加新表，不改旧表。综合评分只由 status='approved' 的有效评价计算；
-- 后台不得改写评分。user_label 为用户标识（昵称；登录未接入前以前台提交
-- 的昵称为标识，见 /api/platform-reviews 说明）；ip_hash 仅用于频率限制、
-- 重复提交限制与“有用”去重，存 SHA-256，不存原始 IP。
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS platform_reviews (
  id TEXT PRIMARY KEY,
  platform_slug TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL DEFAULT '',
  user_label TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_reviews_platform ON platform_reviews(platform_slug, status, created_at);
CREATE INDEX IF NOT EXISTS idx_platform_reviews_ip ON platform_reviews(platform_slug, ip_hash, created_at);

CREATE TABLE IF NOT EXISTS platform_review_replies (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES platform_reviews(id),
  author_label TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_review_replies_review ON platform_review_replies(review_id, created_at);

CREATE TABLE IF NOT EXISTS platform_review_reports (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES platform_reviews(id),
  reason TEXT NOT NULL,
  reporter TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_review_reports_review ON platform_review_reports(review_id, status, created_at);

CREATE TABLE IF NOT EXISTS platform_review_votes (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES platform_reviews(id),
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(review_id, ip_hash)
);

CREATE TABLE IF NOT EXISTS news_comments (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  user_label TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_news_comments_article ON news_comments(article_slug, status, created_at);
CREATE INDEX IF NOT EXISTS idx_news_comments_ip ON news_comments(article_slug, ip_hash, created_at);

CREATE TABLE IF NOT EXISTS news_comment_replies (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES news_comments(id),
  author_label TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_news_comment_replies_comment ON news_comment_replies(comment_id, created_at);

CREATE TABLE IF NOT EXISTS news_comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES news_comments(id),
  reason TEXT NOT NULL,
  reporter TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_news_comment_reports_comment ON news_comment_reports(comment_id, status, created_at);

CREATE TABLE IF NOT EXISTS news_comment_votes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES news_comments(id),
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(comment_id, ip_hash)
);
