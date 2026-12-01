-- JB8.ai — D1 migration 017（D 组，2026-11-27，用户 2026-11-27 23:29 明确决定）
-- 所有项目默认 10 人 5 星评分：无任何真实有效评价（approved）时，前台统一展示
--   评分 = platforms.default_rating（默认 5.0），
--   评价数 = platforms.default_review_count（本迁移新增，默认 10 条），
--   评分分布 = 10 条全 5 星（默认分非 5.0 时按默认分拆到相邻两档星级，分布平均分 = 默认分，见 lib/ratings.ts defaultDistribution）。
-- 有真实有效评价后，真实评价数与分布自动接管默认值；手动锁定分（platform_rating_adjustments）
-- 仍优先于两者（调过锁定、改回自动才解锁，前台绝不显示“已调整”标识）。
-- 后台在 app/admin/platforms 的评分面板里按平台编辑默认评分与默认评价数，
-- 须填原因、记审计（app/api/admin/platforms/[id]/rating，action:"default"）。
--
-- 幂等说明：SQLite 没有 ADD COLUMN IF NOT EXISTS，本文件 ALTER 只执行一次
-- （与 migration-008/013 同款口径）；重复执行会在该语句报错退出，库内容不变，
-- 属预期行为，执行前请备份 D1。应用层已做兼容：旧库缺本列时 lib/ratings.ts
-- 按默认值 5.0 / 10 条处理，前台展示不受影响。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-017-default-ratings.sql
-- 线上由总协调人随部署一起应用。

ALTER TABLE platforms ADD COLUMN default_review_count INTEGER NOT NULL DEFAULT 10;
