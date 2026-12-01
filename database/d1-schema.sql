-- JB8.ai — Cloudflare D1 migration 001 (2026-11-25)
-- Database: jb8-ai (uuid 31ac45d1-16c7-4019-9e15-c8cfbe007b0f)
-- Apply: wrangler d1 execute jb8-ai --remote --file database/d1-schema.sql
-- All business content is driven by these tables. The static seed files in
-- lib/data/* are only the initial seed source; the runtime seeds D1 from them
-- once (lib/d1.ts seedIfEmpty) and the frontend then reads D1.
-- Soft delete everywhere: deleted_at IS NULL means live.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('super_admin','operator','ad_operator','editor','analyst')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES admin_users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON admin_sessions(token_hash);

CREATE TABLE IF NOT EXISTS platform_categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platforms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL REFERENCES platform_categories(slug),
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL,
  affiliate_url TEXT NOT NULL DEFAULT '',
  backup_url TEXT NOT NULL DEFAULT '',
  brand_color TEXT NOT NULL DEFAULT '#7C5CFF',
  logo_path TEXT NOT NULL DEFAULT '',
  logo_kind TEXT NOT NULL DEFAULT 'jb8' CHECK (logo_kind IN ('jb8','official')),
  logo_source TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_platforms_category_sort ON platforms(category, sort_order) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_platforms_category ON platforms(category);

CREATE TABLE IF NOT EXISTS platform_translations (
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reviewed','published')),
  reviewed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (platform_id, locale)
);

CREATE TABLE IF NOT EXISTS fun_sites (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  category TEXT NOT NULL,
  cover_color TEXT NOT NULL DEFAULT '#7C5CFF',
  logo_path TEXT NOT NULL DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','changes_requested')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','submission','partner')),
  submitter TEXT NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  link_status TEXT NOT NULL DEFAULT 'unknown',
  link_checked_at TEXT,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fun_sites_category ON fun_sites(category);
CREATE INDEX IF NOT EXISTS idx_fun_sites_status ON fun_sites(status);

CREATE TABLE IF NOT EXISTS fun_site_reviews (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES fun_sites(id),
  action TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  reviewer TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fun_site_reports (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES fun_sites(id),
  reason TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '',
  reporter TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  handled_by TEXT,
  resolution TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fun_site_translations (
  site_id TEXT NOT NULL REFERENCES fun_sites(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reviewed','published')),
  reviewed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (site_id, locale)
);

CREATE TABLE IF NOT EXISTS ad_slots (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  placement TEXT NOT NULL DEFAULT '',
  sizes TEXT NOT NULL DEFAULT '[]',
  device TEXT NOT NULL DEFAULT 'all' CHECK (device IN ('all','desktop','mobile')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ad_creatives (
  id TEXT PRIMARY KEY,
  slot_id TEXT NOT NULL REFERENCES ad_slots(id),
  advertiser TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  image_data TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'zh-CN',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slot_id TEXT NOT NULL REFERENCES ad_slots(id),
  creative_id TEXT NOT NULL REFERENCES ad_creatives(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','ended','archived')),
  starts_at TEXT,
  ends_at TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  weight INTEGER NOT NULL DEFAULT 1,
  device TEXT NOT NULL DEFAULT 'all' CHECK (device IN ('all','desktop','mobile')),
  locale TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  max_impressions INTEGER,
  max_clicks INTEGER,
  freq_cap_per_day INTEGER,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_slot ON ad_campaigns(slot_id, status);

CREATE TABLE IF NOT EXISTS ad_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN ('impression','click')),
  campaign_id TEXT NOT NULL,
  slot_code TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  ip_hash TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ad_events_campaign ON ad_events(campaign_id, event_type, created_at);

CREATE TABLE IF NOT EXISTS communities (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'announcements',
  cover_color TEXT NOT NULL DEFAULT '#7C5CFF',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  published_at TEXT,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS article_translations (
  article_id TEXT NOT NULL REFERENCES articles(id),
  locale TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reviewed','published')),
  reviewed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (article_id, locale)
);

CREATE TABLE IF NOT EXISTS glossary (
  term TEXT PRIMARY KEY,
  protected INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS translation_jobs (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL,
  source_locale TEXT NOT NULL,
  target_locale TEXT NOT NULL,
  source_text TEXT NOT NULL,
  translated_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed','reviewed')),
  provider TEXT NOT NULL DEFAULT 'mymemory',
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_translation_jobs_status ON translation_jobs(status, created_at);

CREATE TABLE IF NOT EXISTS browser_chains (
  chain TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rpc_urls TEXT NOT NULL DEFAULT '[]',
  api_key_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','degraded','disabled')),
  timeout_ms INTEGER NOT NULL DEFAULT 8000,
  cache_ttl_s INTEGER NOT NULL DEFAULT 30,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS browser_query_logs (
  id TEXT PRIMARY KEY,
  chain TEXT NOT NULL,
  query_type TEXT NOT NULL,
  query_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_browser_query_logs_chain ON browser_query_logs(chain, created_at);

CREATE TABLE IF NOT EXISTS affiliate_events (
  id TEXT PRIMARY KEY,
  click_id TEXT NOT NULL UNIQUE,
  platform_slug TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('click','register','conversion')),
  sub_id TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  amount TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','settled','rejected')),
  postback_sig TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_affiliate_events_platform ON affiliate_events(platform_slug, event_type, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  before_json TEXT NOT NULL DEFAULT '',
  after_json TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_email, created_at);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'google',
  provider_id TEXT NOT NULL,
  email TEXT,
  display_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(provider, provider_id)
);

-- ---------------------------------------------------------------------------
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
