-- migration-088-community-removal-20261205.sql — 趣社区下架：删帖子系统数据（阶段 2，2026-12-05）
--
-- 依据：~/workspace/data-files/fun-community-removal-20261204/AUDIT.md §2、§10（D-01/D-03/D-05）
--       与 IMPLEMENTATION.md 步骤 4（D-02/D-04 已定）。
-- 前置：阶段 0 备份已做（2026-12-05 17:56，全量 D1 + 代码 tarball；社区专属数据
--       单独导出在 backups/community/：posts 15、comments 1、likes 1、views 20、
--       categories 4、settings 1、communities 8、favorites/follows/reports 0 行）。
--       阶段 1 已下线 community_posts 全部引用方（个人主页、首页精选流、sitemap、
--       管理端 dashboard、display_overrides），删表不再 500。
-- 应用：只随部署 #17 应用，不要手工对生产库执行本文件以外的操作。
-- 幂等：全部语句重跑安全（DROP TABLE IF EXISTS / 按主键定位的 DELETE、UPDATE /
--       display_overrides 重建后重跑仍得同一终态）。ROLLBACK 见同名 -ROLLBACK 文件，
--       注意 ROLLBACK 只恢复表结构与本文件改的行，帖子等业务数据须从
--       backups/community/ 导出恢复（见 ROLLBACK 文件头）。
--
-- 生产实测前置状态（2026-12-05 20:35–21:00，只读查询，lane fun-removal-p2-mig88）：
--   10 张社区表都在库；notifications 唯一社区行 id='notif_mwwhnka2iyy27rgz'；
--   points_config id='default'（post 20 / comment 5 / liked 2 / favorited 3 / recommended 50）；
--   display_overrides 0 行，entity_type CHECK IN ('community_post','platform')；
--   nav_items 4 行 home 0 / community 1 / apps 2 / explorer 3；
--   fun-community-guide-2026 published；cms_categories community 行 is_active=1；
--   无任何表以外键引用 community% 表，DROP 不受阻拦。
--
-- 不写（协调人已定）：
--   role_permissions communities 2 行不删——lib/auth.ts getRoleMatrix 规则下删了会 403
--     保留的 /admin/communities；DROP idx_tag_translations_cover 不写——已在迁移 093 里。
--
-- 注意 check-migrations.py：2026-12-05 协调人已修——脚本现识别 DROP TABLE
-- （按文件+语句顺序处理，换表重建的 DROP 会被同文件 RENAME TO 抵消）、
-- 排除 *-ROLLBACK.sql（其 CREATE TABLE 不再计入期望）、补扫 database/cms/
-- 的迁移文件。#17 应用本迁移后检查应通过；旧版脚本会误报 9 张表缺失
-- （已用本地 post-#17 模拟库复核：旧脚本报 13 项误报，新脚本 0 项）。
-- 另：popup_ad 不是本问题的先例——059 是重建（CREATE popup_ad_new →
-- DROP → RENAME），popup_ad 在生产库真实存在，旧脚本期望它并无误报。

-- 1. 删 9 张社区专属表。communities 表保留不删（D-01：外部社群链接表，
--    /admin/communities 与首页 CommunityBar 仍在用）。
DROP TABLE IF EXISTS community_categories;
DROP TABLE IF EXISTS community_posts;
DROP TABLE IF EXISTS community_comments;
DROP TABLE IF EXISTS community_likes;
DROP TABLE IF EXISTS community_favorites;
DROP TABLE IF EXISTS community_follows;
DROP TABLE IF EXISTS community_reports;
DROP TABLE IF EXISTS community_settings;
DROP TABLE IF EXISTS community_views;

-- 2. notifications 仅删 1 行社区通知（id + type + link 三重定位，生产实测唯一；
--    其余 7 行欢迎通知 type='system'、link=''，不动）。
DELETE FROM notifications
 WHERE id = 'notif_mwwhnka2iyy27rgz'
   AND type = 'comment'
   AND link = '/zh-CN/community/post_mwwhc7m799fwfcw9';

-- 3. points_config 社区分值停用（D-03：发帖/评论/被赞/被收藏/推荐均停发）。
--    签到 checkin_points、连签 streak_bonus_*、daily_cap 与罚则不动；
--    用户积分余额（user_points）与流水（points_ledger）是用户资产，一律保留。
UPDATE points_config
   SET post_points = 0,
       comment_points = 0,
       liked_points = 0,
       favorited_points = 0,
       recommended_points = 0
 WHERE id = 'default';

-- 4. display_overrides CHECK 清理（D-05）。SQLite 不能 ALTER CHECK，按迁移 041
--    重建表先例：建新表（entity_type 仅 'platform'，其余列与原表一致）→ 复制行
--    （生产 0 行）→ 删旧表 → 改名 → 重建原表索引。
CREATE TABLE IF NOT EXISTS display_overrides_new (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('platform')),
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

-- 5. nav_items：community 行改为 JB8 游戏行（D-04：顶部栏最终 3 项 home / games / apps，
--    explorer 从顶部栏移除、保留为首页 hero 核心入口）。
--    games 行口径：id='games'、href='/games'、sort_order=1；labels 取 locales/*/nav.games
--    10 语种（p3 lane 已落地，vi 已下线不含），与 lib/site-config.ts 新导航默认值一致。
UPDATE nav_items
   SET id = 'games',
       labels = '{"zh-CN":"JB8 游戏","zh-TW":"JB8 遊戲","en":"JB8 Games","ko":"JB8 게임","ja":"JB8 ゲーム","ar":"ألعاب JB8","th":"เกม JB8","es":"Juegos JB8","fr":"Jeux JB8","ru":"Игры JB8"}',
       href = '/games',
       sort_order = 1
 WHERE id = 'community';
DELETE FROM nav_items WHERE id = 'explorer';
UPDATE nav_items SET sort_order = 0 WHERE id = 'home';
UPDATE nav_items SET sort_order = 2 WHERE id = 'apps';

-- 6. fun-community-guide-2026 下线（D-02：随社区下架的 2 篇之一；其 URL 已由
--    next.config 301 至 /articles，此举是为让它不再出现在 /articles 列表里）。
--    status CHECK（生产实测）为 ('draft','in_review','scheduled','published',
--    'withdrawn','rejected')，无 'archived'，故用 withdrawn——该文已发布过，
--    “已发布后下线”语义上比 draft（从未发布）准确（协调人 2026-12-05 定）。
UPDATE cms_articles SET status = 'withdrawn' WHERE slug = 'fun-community-guide-2026';

-- 7. cms_categories community 行停用（D-02：5 篇已迁 news、2 篇下线后该分类为空，
--    勿留空分类；只停用不停删，分类行本身保留可查）。
UPDATE cms_categories SET is_active = 0 WHERE slug = 'community';
