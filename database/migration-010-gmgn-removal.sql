-- JB8.ai — D1 migration 010（A 组，2026-11-27）
-- GMGN 下线（用户 2026-11-27 20:35 决定：GMGN 取消）。
--
-- 方式：平台行软删除，数据保留备查；只动 GMGN，不动其他平台。
-- 幂等：平台行更新带 `deleted_at IS NULL` 守卫，重复执行为 no-op。
--
-- Apply（本地验证）：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-010-gmgn-removal.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。
--
-- 1) platforms：GMGN 行置为软删除（active=0，deleted_at=当前时间）。
--    前台所有平台查询均带 `active = 1 AND deleted_at IS NULL`
--    （lib/content.ts d1Platforms/d1Platform、lib/leaderboard.ts、
--    app/api/affiliate/click/route.ts），下线后 GMGN 不再出现在
--    列表、轮播、搜索、点击榜单；详情页 getPlatform 返回 null →
--    app/[locale]/platform/[slug]/page.tsx 走 notFound()（404）。
--    Affiliate 点击入口同步从代码白名单移除（app/api/affiliate/click/route.ts），
--    /api/affiliate/click?slug=gmgn 返回 400 INVALID_SLUG，不留死链。
UPDATE platforms
   SET active = 0,
       deleted_at = datetime('now'),
       updated_at = datetime('now')
 WHERE slug = 'gmgn'
   AND deleted_at IS NULL;

-- 2) platform_faqs：删除 GMGN 的 27 行（9 语言 × 3 条）。
--    该表在 migration-006 中没有 deleted_at 列，无法软删除，只能硬删除；
--    内容仍可从 git 历史中的 database/seed-platform-faqs.sql 恢复。
--    种子文件本次同步移除 GMGN 的 27 行，否则重播种子会复活 FAQ。
DELETE FROM platform_faqs
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gmgn');

-- 3) platform_rewards：删除 GMGN 的奖励行（预期 0 行——GMGN 从未有奖励内容，
--    仅 BC.GAME 有 9 行；写上是为防日后有人补录后重跑本迁移时残留）。
--    该表同样没有 deleted_at 列，只能硬删除。
DELETE FROM platform_rewards
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gmgn');

-- 4) platform_announcements：删除 GMGN 的公告行（预期 0 行）。
DELETE FROM platform_announcements
 WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'gmgn');

-- 保留、不删除（备查 / 真实历史数据）：
--  * platform_translations：GMGN 的翻译行保留，恢复平台时复用；前台只
--    JOIN 在营平台（deleted_at IS NULL），不会被读到。
--  * platform_reviews / platform_review_replies：用户评价历史保留。
--  * platform_clicks / affiliate_events：真实点击历史保留；榜单查询已按
--    平台 active/deleted_at 过滤，GMGN 不会再上榜。
--  * platform_rating_adjustments / display_overrides：审计类调整记录保留。
--  * public/platforms/gmgn.svg：品牌牌文件保留在仓库备查；前台不再引用。
--
-- 恢复（如用户日后改主意）：UPDATE platforms SET deleted_at = NULL, active = 1
-- WHERE slug = 'gmgn'（已有 POST /api/admin/platforms/[id]/restore 接口，
-- 恢复时自动处理 sort_order 冲突）；FAQ 需从 git 历史恢复种子行后重播。
