-- JB8.ai — D1 migration 004 (V3.8 P0-3 趣社区积分/签到/等级，2026-11-25)
-- 新增：积分、签到、等级、社区设置、收藏/关注；补 community_posts 的 tags/images 列。
-- 只追加新表/新列，不改旧表结构；全部语句可重复执行（幂等）。
-- 注意：本文件只写 SQL，不由实施组自行应用到远程 D1，由总协调人统一应用。
-- Apply: python3 scripts/apply-d1.py database/migration-004-points.sql
--
-- 口径（V3.8 第 10 节）：
--  * user_points.points_total = 累计赚取积分（只增不减，等级唯一依据）；
--    points_available = 可用余额（赚取增加、扣分减少，最低为 0）。
--  * 等级按 points_total 对照 level_config.min_points 升级；V1 默认。
--  * V5 及以上发帖免审（先审后发模式也直接发布），屏蔽词硬拦截与举报照常生效。
--  * 手动降级置 user_levels.manual_lock=1，自动升级不再把它升回去；
--    管理员以 level=null 调整即解除锁定、恢复自动。
--  * IP 只存 SHA-256 哈希（ip_bans.ip_hash，见 migration-003）。
--  * 屏蔽词、审核模式、置顶横幅、Google CSE 配置存在 community_settings（单行 id='default'）。

-- 0) community_posts 补标签与图片列（JSON 数组字符串）
ALTER TABLE community_posts ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE community_posts ADD COLUMN images TEXT NOT NULL DEFAULT '[]';

-- 1) 用户积分总账（user_id 唯一）
CREATE TABLE IF NOT EXISTS user_points (
  user_id TEXT PRIMARY KEY,
  points_total INTEGER NOT NULL DEFAULT 0,
  points_available INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2) 积分流水（change 正为赚取、负为扣除；ref_type/ref_id 用于防刷去重）
CREATE TABLE IF NOT EXISTS points_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  change_amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_type TEXT NOT NULL DEFAULT '',
  ref_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_points_ledger_user ON points_ledger(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_points_ledger_ref ON points_ledger(user_id, ref_type, ref_id);

-- 3) 签到记录（user_id + check_date 唯一；streak 为签到当日的连续天数）
CREATE TABLE IF NOT EXISTS checkins (
  user_id TEXT NOT NULL,
  check_date TEXT NOT NULL,
  streak INTEGER NOT NULL DEFAULT 1,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, check_date)
);
CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_id, check_date);

-- 4) 等级配置 V1–V10（阈值/名称/徽章/权益 JSON 均后台可改）
CREATE TABLE IF NOT EXISTS level_config (
  level INTEGER PRIMARY KEY CHECK (level >= 1 AND level <= 10),
  min_points INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  perks TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO level_config (level, min_points, name, badge, perks) VALUES
  (1, 0, '新手', '🌱', '{"daily_posts":10,"daily_comments":50,"max_images":3,"max_post_chars":5000,"recommend_weight":1}'),
  (2, 100, '探索者', '🔍', '{"daily_posts":15,"daily_comments":80,"max_images":3,"max_post_chars":6000,"recommend_weight":1}'),
  (3, 300, '活跃者', '🔥', '{"daily_posts":20,"daily_comments":100,"max_images":4,"max_post_chars":8000,"recommend_weight":1}'),
  (4, 600, '达人', '⭐', '{"daily_posts":30,"daily_comments":150,"max_images":4,"max_post_chars":10000,"recommend_weight":1}'),
  (5, 1000, '精英', '💎', '{"daily_posts":50,"daily_comments":200,"max_images":6,"max_post_chars":15000,"recommend_weight":2,"no_review":true}'),
  (6, 1800, '专家', '👑', '{"daily_posts":80,"daily_comments":300,"max_images":6,"max_post_chars":20000,"recommend_weight":2,"no_review":true}'),
  (7, 3000, '大师', '🏆', '{"daily_posts":100,"daily_comments":400,"max_images":9,"max_post_chars":25000,"recommend_weight":3,"no_review":true}'),
  (8, 5000, '宗师', '🌟', '{"daily_posts":150,"daily_comments":500,"max_images":9,"max_post_chars":30000,"recommend_weight":3,"no_review":true}'),
  (9, 8000, '传奇', '✨', '{"daily_posts":200,"daily_comments":800,"max_images":9,"max_post_chars":40000,"recommend_weight":4,"no_review":true}'),
  (10, 12000, '至尊', '👑', '{"daily_posts":500,"daily_comments":1000,"max_images":9,"max_post_chars":50000,"recommend_weight":5,"no_review":true}');

-- 5) 用户当前等级（manual_lock=1 时自动升级不生效，须管理员解除锁定）
CREATE TABLE IF NOT EXISTS user_levels (
  user_id TEXT PRIMARY KEY,
  level INTEGER NOT NULL DEFAULT 1,
  manual_lock INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6) 积分规则配置（单行 id='default'；分值与每日上限均后台可配）
CREATE TABLE IF NOT EXISTS points_config (
  id TEXT PRIMARY KEY,
  checkin_points INTEGER NOT NULL DEFAULT 10,
  streak_bonus_per_day INTEGER NOT NULL DEFAULT 2,
  streak_bonus_cap INTEGER NOT NULL DEFAULT 20,
  post_points INTEGER NOT NULL DEFAULT 20,
  comment_points INTEGER NOT NULL DEFAULT 5,
  liked_points INTEGER NOT NULL DEFAULT 2,
  favorited_points INTEGER NOT NULL DEFAULT 3,
  recommended_points INTEGER NOT NULL DEFAULT 50,
  report_penalty INTEGER NOT NULL DEFAULT 20,
  violation_penalty INTEGER NOT NULL DEFAULT 30,
  daily_cap INTEGER NOT NULL DEFAULT 100,
  post_interval_seconds INTEGER NOT NULL DEFAULT 60,
  comment_interval_seconds INTEGER NOT NULL DEFAULT 10,
  allow_makeup_checkin INTEGER NOT NULL DEFAULT 0,
  makeup_checkin_cost INTEGER NOT NULL DEFAULT 0,
  makeup_checkin_max INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO points_config (id) VALUES ('default');

-- 7) 趣社区设置（单行 id='default'；审核模式默认先发后审 post）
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
INSERT OR IGNORE INTO community_settings (id) VALUES ('default');

-- 8) 收藏（每人每帖一次）
CREATE TABLE IF NOT EXISTS community_favorites (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_favorites_user ON community_favorites(user_id, created_at);

-- 9) 关注帖子（每人每帖一次；有新评论/审核结果时通知关注者）
CREATE TABLE IF NOT EXISTS community_follows (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_follows_post ON community_follows(post_id, created_at);
