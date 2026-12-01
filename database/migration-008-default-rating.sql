-- JB8.ai — D1 migration 008（A 组，2026-11-26）
-- 平台默认评分：无任何有效评价时，前台综合评分默认显示该值（默认 5.0/5，五星），
-- 评价数与评分分布仍为真实数据（0 条就是 0 条）；一旦有了真实有效评价，自动计算接管；
-- 手动锁定分（platform_rating_adjustments）仍优先于默认值与自动分。
-- 后台在 app/admin/platforms 的评分面板里按平台编辑默认值，须填原因，记审计
-- （app/api/admin/platforms/[id]/rating，action:"default"）。
-- 前台读取逻辑在 lib/ratings.ts：读不到本列的旧库（未应用本迁移）时按 5.0 处理，
-- 因此本迁移只执行一次即可；重复执行 ALTER TABLE 会报错，属预期行为。
-- 应用（本地）：对本地 miniflare D1 执行本文件；线上由总协调人随部署一起应用。

ALTER TABLE platforms ADD COLUMN default_rating REAL NOT NULL DEFAULT 5.0;
