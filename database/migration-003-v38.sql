-- JB8.ai — D1 migration 003 (V3.8, 2026-11-25)
-- 新增：趣社区、封禁、点击榜单、弹窗广告、文字/导航/排布后台、通知、用户会话、评分手动调整。
-- 只追加新表/新列，不改旧表结构；全部语句可重复执行（幂等）。
-- Apply: python3 scripts/apply-d1.py database/migration-003-v38.sql
-- 规则（V3.8 硬性）：
--  * 评分：platform_rating_adjustments 有 active=1 的行即锁定手动分（前台无任何标识）；
--    无 active 行时由 status='approved' 的 platform_reviews 计算平均分。
--  * 榜单：platform_clicks 只记真实点击事件；viewer_hash 为 SHA-256，不存原始 IP。
--  * 弹窗：popup_ad 最多只有一条 enabled=1 的记录（由代码强制，见 lib/popup.ts）。
--  * IP 只存哈希；社区浏览按 (post, viewer_hash, day) 去重。

-- 1) 用户表：邮箱注册（password_hash）+ 头像/简介
ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT '';

-- 2) 清理脏数据：平台分类里的测试残留 'uuu'
DELETE FROM platform_categories WHERE slug = 'uuu';

-- 3) Web3 App 第四分类：趣应用 Fun Web（空分类，Coming Soon，用户后期手动加）
INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active)
VALUES ('fun-web', 'Fun Web', '趣应用', 4, 1);

-- 4) 趣社区分类
CREATE TABLE IF NOT EXISTS community_categories (
  slug TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ru TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO community_categories (slug, name_zh, name_en, name_ru, sort_order) VALUES
  ('home', '首页推荐', 'Home', 'Web3', 0),
  ('daily', '日常生活', 'Daily', 'Повседневная жизнь', 1),
  ('bazaar', '自由集市', 'Bazaar', 'Базар', 2),
  ('deals', '羊毛分享', 'Deals & Savings', 'Скидки и акции', 3);

-- 5) 趣社区帖子（official=1 为官方置顶帖，由 articles 迁移而来；home 为聚合分类，不接受直接投稿）
CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'daily',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  author_user_id TEXT NOT NULL DEFAULT '',
  author_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending','rejected','hidden')),
  official INTEGER NOT NULL DEFAULT 0,
  pinned_home INTEGER NOT NULL DEFAULT 0,
  pinned_category INTEGER NOT NULL DEFAULT 0,
  views_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_community_posts_cat ON community_posts(category, status, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_home ON community_posts(pinned_home, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_official ON community_posts(official, status, created_at);

-- 6) 趣社区评论（parent_id 为空是顶级评论，否则为回复）
CREATE TABLE IF NOT EXISTS community_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  parent_id TEXT NOT NULL DEFAULT '',
  author_user_id TEXT NOT NULL DEFAULT '',
  author_label TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending','rejected','hidden')),
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id, status, created_at);

-- 7) 点赞（帖子/评论，每人每对象一次，可取消）
CREATE TABLE IF NOT EXISTS community_likes (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment')),
  target_id TEXT NOT NULL,
  user_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (target_type, target_id, user_key)
);
CREATE INDEX IF NOT EXISTS idx_community_likes_target ON community_likes(target_type, target_id);

-- 8) 浏览去重（同一浏览者同一天同一帖只计一次）
CREATE TABLE IF NOT EXISTS community_views (
  post_id TEXT NOT NULL,
  viewer_hash TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, viewer_hash, day)
);

-- 9) 举报
CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  reporter_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_community_reports_status ON community_reports(status, created_at);

-- 10) 封禁用户（封禁时吊销全部会话，见 lib/user-auth.ts）
CREATE TABLE IF NOT EXISTS user_bans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_user_bans_user ON user_bans(user_id, created_at);

-- 11) 封禁 IP（只存哈希；默认只封写操作，不封只读）
CREATE TABLE IF NOT EXISTS ip_bans (
  id TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT,
  scope TEXT NOT NULL DEFAULT 'write' CHECK (scope IN ('write','all')),
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ip_bans_hash ON ip_bans(ip_hash, created_at);

-- 12) 平台点击事件（榜单唯一数据源；click_type: card=点卡片/榜单行，outbound=点跳转官网）
CREATE TABLE IF NOT EXISTS platform_clicks (
  id TEXT PRIMARY KEY,
  platform_slug TEXT NOT NULL,
  click_type TEXT NOT NULL DEFAULT 'card' CHECK (click_type IN ('card','outbound')),
  viewer_hash TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_clicks_slug_day ON platform_clicks(platform_slug, day);

-- 13) 榜单配置（单行，id='default'）
CREATE TABLE IF NOT EXISTS leaderboard_config (
  id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  limit_count INTEGER NOT NULL DEFAULT 10,
  default_range TEXT NOT NULL DEFAULT 'week' CHECK (default_range IN ('today','week','month')),
  sort_rule TEXT NOT NULL DEFAULT 'clicks' CHECK (sort_rule IN ('clicks','growth')),
  position TEXT NOT NULL DEFAULT 'right' CHECK (position IN ('right','bottom','hidden')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO leaderboard_config (id, enabled, limit_count, default_range, sort_rule, position)
VALUES ('default', 1, 10, 'week', 'clicks', 'right');

-- 14) 榜单手动干预（pin 置顶 / hide 隐藏 / exclude 排除统计）
CREATE TABLE IF NOT EXISTS leaderboard_overrides (
  platform_slug TEXT PRIMARY KEY,
  action TEXT NOT NULL CHECK (action IN ('pin','hide','exclude')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 15) 弹窗广告（只配一条；enabled=1 的记录最多一条，由代码强制）
CREATE TABLE IF NOT EXISTS popup_ad (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '',
  utm TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT 'bottom-right' CHECK (position IN ('center','bottom-right')),
  delay_seconds INTEGER NOT NULL DEFAULT 5,
  frequency TEXT NOT NULL DEFAULT 'day' CHECK (frequency IN ('day','week')),
  pages TEXT NOT NULL DEFAULT 'home' CHECK (pages IN ('home','all')),
  devices TEXT NOT NULL DEFAULT 'all' CHECK (devices IN ('pc','h5','all')),
  trigger TEXT NOT NULL DEFAULT 'delay' CHECK (trigger IN ('delay','scroll','immediate')),
  starts_at TEXT,
  ends_at TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16) 弹窗事件统计（曝光=实际展示才算）
CREATE TABLE IF NOT EXISTS popup_events (
  id TEXT PRIMARY KEY,
  popup_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('impression','click','close')),
  viewer_hash TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_popup_events_popup ON popup_events(popup_id, type, day);

-- 17) 全站文案（文字编辑器；status=draft 草稿 / published 已发布）
CREATE TABLE IF NOT EXISTS site_texts (
  id TEXT PRIMARY KEY,
  page TEXT NOT NULL,
  key TEXT NOT NULL,
  locale TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (page, key, locale)
);
CREATE INDEX IF NOT EXISTS idx_site_texts_page ON site_texts(page, locale);

-- 18) 导航项（labels 为 JSON：{zh-CN, zh-TW, en, ko, ja, ar, th, es, fr}）
CREATE TABLE IF NOT EXISTS nav_items (
  id TEXT PRIMARY KEY,
  labels TEXT NOT NULL DEFAULT '{}',
  href TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  devices TEXT NOT NULL DEFAULT 'all' CHECK (devices IN ('pc','h5','all')),
  auth_state TEXT NOT NULL DEFAULT 'all' CHECK (auth_state IN ('all','guest','authed')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO nav_items (id, labels, href, sort_order, visible) VALUES
  ('home', '{"zh-CN":"首页","zh-TW":"首頁","en":"Home","ko":"홈","ja":"ホーム","ar":"الرئيسية","th":"หน้าแรก","es":"Inicio","fr":"Accueil"}', '/', 0, 1),
  ('community', '{"zh-CN":"趣社区","zh-TW":"趣社區","en":"Fun Community","ko":"펀 커뮤니티","ja":"ファンコミュニティ","ar":"المجتمع","th":"ชุมชน","es":"Comunidad","fr":"Communauté"}', '/community', 1, 1),
  ('apps', '{"zh-CN":"Web3 App","zh-TW":"Web3 App","en":"Web3 App","ko":"Web3 App","ja":"Web3 App","ar":"Web3 App","th":"Web3 App","es":"Web3 App","fr":"Web3 App"}', '/apps', 2, 1);

-- 19) 页面排布（modules 为 JSON 数组；status=draft 草稿 / published 已发布）
CREATE TABLE IF NOT EXISTS page_layouts (
  page TEXT PRIMARY KEY,
  modules TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO page_layouts (page, modules, status) VALUES
  ('home', '["search","partners","prices","official","community"]', 'published'),
  ('apps', '["categories","leaderboard","recommended"]', 'published'),
  ('community', '["official","categories","posts"]', 'published');

-- 20) 站内通知
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);

-- 21) 用户登录会话（封禁用户时全部吊销）
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, created_at);

-- 22) 平台总体评分手动调整（active=1 的行即锁定手动分；改回自动时把行置 active=0）
CREATE TABLE IF NOT EXISTS platform_rating_adjustments (
  id TEXT PRIMARY KEY,
  platform_slug TEXT NOT NULL,
  manual_rating REAL NOT NULL CHECK (manual_rating >= 0 AND manual_rating <= 5),
  reason TEXT NOT NULL,
  admin_id TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reverted_at TEXT,
  reverted_by TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rating_adj_active ON platform_rating_adjustments(platform_slug) WHERE active = 1;
CREATE INDEX IF NOT EXISTS idx_rating_adj_slug ON platform_rating_adjustments(platform_slug, created_at);

-- 23) 已发布资讯转为趣社区官方置顶帖（当前 articles 为 0 行，此句为空操作；保留作迁移口径）
INSERT INTO community_posts (id, category, title, body, author_user_id, author_label, status, official, pinned_home, created_at, updated_at)
SELECT 'official-' || id, 'home', title, body, created_by, 'JB8.ai 官方', 'published', 1, 1, COALESCE(published_at, created_at), updated_at
FROM articles WHERE status = 'published'
AND NOT EXISTS (SELECT 1 FROM community_posts WHERE id = 'official-' || articles.id);
