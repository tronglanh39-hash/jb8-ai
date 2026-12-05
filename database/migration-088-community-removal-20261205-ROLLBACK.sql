-- migration-088-community-removal-20261205-ROLLBACK.sql — 迁移 088 回滚（阶段 2，2026-12-05）
--
-- 只在迁移 088 已应用的前提下执行。回滚只恢复表结构与本迁移改的行：
--   9 张社区表重建为空表 + 索引；被删的 1 行社区通知按生产实测全字段插回；
--   points_config 5 项分值、display_overrides CHECK、nav_items 4 行、
--   fun-community-guide-2026 状态、cms_categories community 行 is_active 均恢复。
-- ⚠️ 帖子等业务数据（posts 15、comments 1、likes 1、views 20、categories 4、
--    settings 1）不在本文件恢复范围内——回滚后如需数据恢复，须从阶段 0 导出
--    backups/community/ 的 JSON 重新导入（回滚前先确认备份在位）。
-- 幂等：重跑安全（CREATE TABLE IF NOT EXISTS / INSERT OR IGNORE / 按主键定位的 UPDATE）。

-- 1. 重建 9 张社区专属表（空表；结构照搬生产现行定义，2026-12-05 只读实测）。
CREATE TABLE IF NOT EXISTS community_categories (
  slug TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  name_ru TEXT NOT NULL DEFAULT ''
);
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
  deleted_at TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  images TEXT NOT NULL DEFAULT '[]',
  locale TEXT NOT NULL DEFAULT 'zh-CN'
);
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
CREATE TABLE IF NOT EXISTS community_likes (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment')),
  target_id TEXT NOT NULL,
  user_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (target_type, target_id, user_key)
);
CREATE TABLE IF NOT EXISTS community_favorites (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS community_follows (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (post_id, user_id)
);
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
CREATE TABLE IF NOT EXISTS community_settings (
  id TEXT PRIMARY KEY,
  review_mode TEXT NOT NULL DEFAULT 'post' CHECK (review_mode IN ('post','pre')),
  blocked_words TEXT NOT NULL DEFAULT '["诈骗","传销","色情","赌博","毒品","刷单","代孕","贷款"]',
  banner_enabled INTEGER NOT NULL DEFAULT 0,
  banner_title TEXT NOT NULL DEFAULT '',
  banner_body TEXT NOT NULL DEFAULT '',
  banner_image_url TEXT NOT NULL DEFAULT '',
  banner_target_url TEXT NOT NULL DEFAULT '',
  banner_show_detail INTEGER NOT NULL DEFAULT 0,
  banner_starts_at TEXT,
  banner_ends_at TEXT,
  google_cse_id TEXT NOT NULL DEFAULT '',
  google_cse_configured INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS community_views (
  post_id TEXT NOT NULL,
  viewer_hash TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, viewer_hash, day)
);

-- 重建 9 张表的非自增索引（生产实测清单；PK/UNIQUE 的 autoindex 随建表自动恢复）。
CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments (post_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_community_favorites_user ON community_favorites (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_follows_post ON community_follows (post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_likes_target ON community_likes (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_community_posts_cat ON community_posts (category, status, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_home ON community_posts (pinned_home, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_locale ON community_posts (locale, official, status, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_official ON community_posts (official, status, created_at);
CREATE INDEX IF NOT EXISTS idx_community_reports_status ON community_reports (status, created_at);

-- 2. 恢复被删的 1 行社区通知（全字段照搬生产实测值）。
INSERT OR IGNORE INTO notifications (id, user_id, type, title, body, link, is_read, created_at, locale)
VALUES ('notif_mwwhnka2iyy27rgz', 'user_mwwhbi2znpo77c1v', 'comment', '你的帖子有新评论', '小北 评论了「新手第一课：助记词到底怎么保管」', '/zh-CN/community/post_mwwhc7m799fwfcw9', 0, '2026-11-25 19:00:15', '');

-- 3. points_config 社区分值恢复（生产实测原值）。
UPDATE points_config
   SET post_points = 20,
       comment_points = 5,
       liked_points = 2,
       favorited_points = 3,
       recommended_points = 50
 WHERE id = 'default';

-- 4. display_overrides CHECK 恢复为 ('community_post', 'platform')，按迁移 041 重建表先例。
CREATE TABLE IF NOT EXISTS display_overrides_new (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('community_post', 'platform')),
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('views', 'likes', 'favorites', 'shares', 'comments', 'hotness', 'clicks')),
  manual_value INTEGER NOT NULL CHECK (manual_value >= 0),
  reason TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_by_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (entity_type, entity_id, field)
);
INSERT OR IGNORE INTO display_overrides_new
  (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email, created_at, updated_at)
SELECT id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email, created_at, updated_at
  FROM display_overrides;
DROP TABLE display_overrides;
ALTER TABLE display_overrides_new RENAME TO display_overrides;
CREATE INDEX IF NOT EXISTS idx_display_overrides_entity ON display_overrides (entity_type, entity_id);

-- 5. nav_items 恢复 4 行（explorer 行插回，games 行改回 community 行，sort_order 复位）。
INSERT OR IGNORE INTO nav_items (id, labels, href, sort_order, visible, devices, auth_state)
VALUES ('explorer', '{"zh-CN":"区块链浏览器","zh-TW":"區塊鏈瀏覽器","en":"Blockchain Explorer","ko":"블록체인 탐색기","ja":"ブロックチェーンエクスプローラー","ar":"مستكشف البلوك تشين","th":"ตัวสำรวจบล็อกเชน","es":"Explorador de blockchain","fr":"Explorateur de blockchain","ru":"Обозреватель блокчейна"}', '/explorer', 3, 1, 'all', 'all');
UPDATE nav_items
   SET id = 'community',
       labels = '{"zh-CN":"趣社区","zh-TW":"趣社區","en":"Fun Community","ko":"펀 커뮤니티","ja":"ファンコミュニティ","ar":"المجتمع","th":"ชุมชน","es":"Comunidad","fr":"Communauté","ru":"Fun-сообщество"}',
       href = '/community',
       sort_order = 1
 WHERE id = 'games';
UPDATE nav_items SET sort_order = 0 WHERE id = 'home';
UPDATE nav_items SET sort_order = 2 WHERE id = 'apps';

-- 6. fun-community-guide-2026 恢复已发布。
UPDATE cms_articles SET status = 'published' WHERE slug = 'fun-community-guide-2026';

-- 7. cms_categories community 行恢复启用。
UPDATE cms_categories SET is_active = 1 WHERE slug = 'community';
