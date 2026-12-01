-- JB8.ai — D1 migration 037（I2 组，2026-11-28）
-- BK8 下架（用户 2026-11-28 04:49 决定）。
--
-- 方式：平台行软删除，数据保留备查；只动 BK8，不动其他平台。
-- 与 migration-010（GMGN 下线）同款口径，另见 H2 组 migration-035
-- 的补充说明：BK8 的 FAQ Q4 行（sort_order=4，9 行）与 Q1/Q2/Q3
-- 同等处理，一并删除，不留任何 BK8 FAQ 行。
-- 幂等：平台行更新带 `deleted_at IS NULL` 守卫，重复执行为 no-op。
--
-- Apply（本地验证）：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-037-bk8-removal-20261128.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。
-- 与 I1 组 migration-036（赌场优先排序）的顺序无关：036 把 BK8 的
-- sort_order 拨到 160（赌场末尾），037 只改 active/deleted_at；
-- 036 先行时 037 照常软删除，037 先行时 036 的 bk8 UPDATE 无
-- deleted_at 守卫、仍会改写已软删除行的 sort_order，数值为孤值、无害。
--
-- 1) platforms：BK8 行置为软删除（active=0，deleted_at=当前时间）。
--    前台所有平台查询均带 `active = 1 AND deleted_at IS NULL`
--    （lib/content.ts d1Platforms/d1Platform、lib/leaderboard.ts、
--    app/api/affiliate/click/route.ts），下线后 BK8 不再出现在
--    列表、轮播、搜索、点击榜单；详情页 getPlatform 返回 null →
--    app/[locale]/platform/[slug]/page.tsx 走 notFound()（404）。
--    Affiliate 点击入口同步从代码白名单移除（app/api/affiliate/click/route.ts），
--    /api/affiliate/click?slug=bk8 返回 400 INVALID_SLUG，不留死链。
--    下线后：Web3 三类 44→43 家，Crypto Casino 16→15 家。
UPDATE platforms
   SET active = 0,
       deleted_at = datetime('now'),
       updated_at = datetime('now')
 WHERE slug = 'bk8'
   AND deleted_at IS NULL;

-- 2) platform_faqs：删除 BK8 的 36 行（9 语言 × 4 条：Q1/Q2/Q3 各 9 行
--    来自 database/seed-platform-faqs.sql，Q4 各 9 行来自
--    migration-035-casino-content-enrichment-20261128.sql）。
--    该表在 migration-006 中没有 deleted_at 列，无法软删除，只能硬删除；
--    内容仍可从 git 历史中的数据库文件恢复。
--    种子文件本次同步移除 BK8 的 27 行，否则重播种子会复活 FAQ
--    （Q4 行只在 migration-035 里，历史迁移文件不动，重播时
--    platform_id 子查询取不到已软删除的平台行，INSERT OR IGNORE
--    因 platform_id NOT NULL 约束自动跳过，不会复活）。
DELETE FROM platform_faqs
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bk8');

-- 3) platform_rewards：删除 BK8 的奖励行（9 行，9 语言 × 1 条，
--    migration-021 已核实为 published）。
--    该表同样没有 deleted_at 列，只能硬删除。
--    种子文件 database/seed-platform-rewards-20261127.sql 本次同步
--    移除 BK8 的 9 行，否则重播种子会复活奖励。
DELETE FROM platform_rewards
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bk8');

-- 4) platform_announcements：删除 BK8 的公告行（预期 0 行）。
DELETE FROM platform_announcements
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bk8');

-- 5) platform_tags：删除 BK8 的打标行（3 行：slots / live-casino /
--    sports-betting，来自 migration-016）。
--    GMGN 前例（migration-010）未含此步，因 GMGN 从未打标；BK8 有
--    3 行打标，不删会留在后台标签管理的使用计数与平台列表里
--    （lib/tags.ts listTagsAdmin 不按平台 active 过滤）。
--    该表没有 deleted_at 列，只能硬删除；打标是展示用关联数据，
--    不是真实历史事件（真实点击/评价历史见下，保留）。
--    种子层面：lib/data/tags.ts 的 TAG_ASSIGNMENTS 本次同步移除 bk8；
--    migration-016 的 bk8 插入行带 `deleted_at IS NULL` 守卫，
--    重播时自动跳过，不会复活。
DELETE FROM platform_tags
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bk8');

-- 保留、不删除（备查 / 真实历史数据）：
--  * platform_translations：BK8 的翻译行保留，恢复平台时复用；前台只
--    JOIN 在营平台（deleted_at IS NULL），不会被读到。
--  * platform_reviews / platform_review_replies：用户评价历史保留。
--  * platform_clicks / affiliate_events：真实点击历史保留；榜单查询已按
--    平台 active/deleted_at 过滤，BK8 不会再上榜。
--  * platform_rating_adjustments / display_overrides：审计类调整记录保留。
--  * platform_detail_sections：BK8 无行（种子与线上实查均为 0 行），无需处理。
--  * public/platforms/bk8.svg：品牌牌文件保留在仓库备查；前台不再引用。
--
-- 恢复（如用户日后改主意）：UPDATE platforms SET deleted_at = NULL, active = 1
-- WHERE slug = 'bk8'（已有 POST /api/admin/platforms/[id]/restore 接口，
-- 恢复时自动处理 sort_order 冲突）；FAQ/奖励/打标需从 git 历史恢复种子行后重播。
