-- JB8.ai 文章 CMS — migration-001（内容运营第一阶段，2026-11-28）
--
-- 命名：库里已有旧 `articles` / `article_translations`（站内公告，三态
-- draft/published/archived，CHECK 约束），本轮不得改动现有表结构，故新表
-- 一律用 `cms_` 前缀；旧公告体系继续由现有接口管理，不迁移、不下线。
--
-- 应用顺序：待并行“全盘前后台对应核查”轮次部署完成后，再按顺序应用本文件：
--   wrangler d1 execute jb8-ai --remote --file=database/cms/migration-001-articles.sql
-- 本轮仅本地 --local 验证建表与导入，未部署、未写线上 D1。
-- 幂等：全部 CREATE TABLE / CREATE INDEX 均带 IF NOT EXISTS，可重复执行。
-- 时间字段一律 ISO 8601 UTC 文本；计数默认 0；JSON 字段存 JSON 文本。

CREATE TABLE IF NOT EXISTS cms_articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'news'
    CHECK (category IN ('news', 'cex-review', 'dex-review', 'casino-review', 'platform-review', 'tutorial', 'community-feature')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'withdrawn', 'rejected')),
  author TEXT NOT NULL DEFAULT '',
  featured_image TEXT NOT NULL DEFAULT '',
  image_alt TEXT NOT NULL DEFAULT '',
  affiliate_disclosure TEXT NOT NULL DEFAULT '',
  risk_disclosure TEXT NOT NULL DEFAULT '',
  platform_card_slug TEXT NOT NULL DEFAULT '',
  publish_at TEXT,
  scheduled_at TEXT,
  expires_at TEXT,
  last_verified_at TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cms_articles_status ON cms_articles(status);
CREATE INDEX IF NOT EXISTS idx_cms_articles_category ON cms_articles(category);
CREATE INDEX IF NOT EXISTS idx_cms_articles_scheduled ON cms_articles(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_cms_articles_publish ON cms_articles(publish_at);

-- 每篇文章 × 每语言一行。九语言全支持；内容生产以
-- zh-CN、zh-TW、en、ja、ko、es、ar 七组为主，th/fr 可选。
CREATE TABLE IF NOT EXISTS cms_article_translations (
  article_id TEXT NOT NULL REFERENCES cms_articles(id),
  locale TEXT NOT NULL,
  seo_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  h1 TEXT NOT NULL DEFAULT '',
  body_markdown TEXT NOT NULL DEFAULT '',
  faq_json TEXT NOT NULL DEFAULT '[]',
  keywords_json TEXT NOT NULL DEFAULT '[]',
  longtail_json TEXT NOT NULL DEFAULT '[]',
  internal_links_json TEXT NOT NULL DEFAULT '[]',
  external_sources_json TEXT NOT NULL DEFAULT '[]',
  search_intent TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'published')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (article_id, locale)
);

CREATE INDEX IF NOT EXISTS idx_cms_article_translations_locale ON cms_article_translations(locale, status);

-- 关键词库：search_volume_note / difficulty_note 只记定性备注
--（如“高/中/低”或来源备注），不编造具体搜索量数字。
CREATE TABLE IF NOT EXISTS cms_article_keywords (
  id TEXT PRIMARY KEY,
  keyword TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'zh-CN',
  category TEXT NOT NULL DEFAULT 'news',
  search_volume_note TEXT NOT NULL DEFAULT '',
  difficulty_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (keyword, locale)
);

CREATE INDEX IF NOT EXISTS idx_cms_article_keywords_locale ON cms_article_keywords(locale, status);

-- 选题库
CREATE TABLE IF NOT EXISTS cms_article_topics (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'news',
  angle TEXT NOT NULL DEFAULT '',
  target_platform TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',
  intent TEXT NOT NULL DEFAULT '',
  sources TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea'
    CHECK (status IN ('idea', 'researching', 'drafting', 'review', 'published', 'dropped')),
  assigned_to TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cms_article_topics_status ON cms_article_topics(status);

-- 审核记录：每次审核一行的 verdict + comment，不可改。
CREATE TABLE IF NOT EXISTS cms_article_reviews (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES cms_articles(id),
  reviewer TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('approved', 'rejected')),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cms_article_reviews_article ON cms_article_reviews(article_id, created_at);

-- 表现统计：按文章 × 按日汇总；ctr_note 只记备注，不编造 CTR。
CREATE TABLE IF NOT EXISTS cms_article_stats (
  article_id TEXT NOT NULL REFERENCES cms_articles(id),
  date TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  ctr_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (article_id, date)
);

CREATE INDEX IF NOT EXISTS idx_cms_article_stats_date ON cms_article_stats(date);
