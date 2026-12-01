-- JB8.ai — D1 migration 009（F 组，2026-11-26）
-- 趣社区置顶横幅统一到广告系统（E 组 G5）：横幅内容不再读
-- community_settings.banner_*，改由广告系统的活动/素材驱动。
-- 本迁移预建广告位 COMMUNITY_BANNER（趣社区置顶横幅），管理员在
-- /admin/ads 里给该广告位建素材（标题/文案/图片/落地链接）与活动
-- （时间窗、语言、优先级），前台 lib/community.ts getCommunityBanner
-- 按广告系统选投放口径取一条；无有效投放时横幅隐藏。
-- community_settings.banner_* 列保留（历史数据不删），不再被前台读取。
-- 应用（本地）：对本地 miniflare D1 执行本文件；线上由总协调人随部署一起应用。

INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at)
VALUES (
  'slot-community-banner',
  'COMMUNITY_BANNER',
  '趣社区置顶横幅',
  '趣社区列表页与详情页顶部',
  '["970x250","728x90"]',
  'all',
  1,
  datetime('now'),
  datetime('now')
);
