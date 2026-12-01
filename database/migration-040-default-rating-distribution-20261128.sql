-- migration-040-default-rating-distribution-20261128.sql
-- 默认评分分布显式存星数（A 组，2026-11-28 06:21 用户决定）。
--
-- 用户决定：
--   1. 优先展示的 7 家赌场（Shuffle、BC.GAME、Stake、BetFury、Rainbet、
--      Duelbits、Gamdom）默认评分分布：22 次五星 + 5 次四星（共 27 条，
--      平均分 130/27 ≈ 4.81，展示为 4.8）。
--   2. 其他展示的项目默认评分分布：12 次五星 + 10 次四星（共 22 条，
--      平均分 100/22 ≈ 4.55，展示为 4.5）。
--   3. 有真实有效评价后自动按真实数据接管；手动锁定分仍优先。
--
-- 为什么必须加两列新列：仅凭（评分，条数）无法精确还原 12×5★+10×4★——
-- lib/ratings.ts 的 defaultDistribution(4.5, 22) 会拆成 11×5★+11×4★。
-- 所以分布必须显式存：default_stars_5 / default_stars_4；评分与条数由
-- 星数推导写入（count = 两者之和，rating = round1((5*s5+4*s4)/和)），
-- 前台三处（getEffectiveRating / getEffectiveRatings / getRatingDistribution）
-- 共用同一解析（见 lib/ratings.ts resolvePlatformDefaults）。
-- 两列都非空且和 > 0 时显式分布生效；否则沿用旧的按分拆分布。
-- 后台改星数时同步推导写入 default_rating/default_review_count；只改
-- 评分/条数而不提供星数时把两列清为 NULL，改回按分拆分布。
--
-- 幂等：ALTER TABLE 只执行一次（SQLite 无 ADD COLUMN IF NOT EXISTS，与
-- migration-008/017 同款口径；重复执行在该语句报错退出，库内容不变）。
-- UPDATE 全部按 slug / active 定位的绝对值赋值，可重复执行，结果不变；
-- 但注意：重复应用本文件会把管理员事后在后台改过的默认值拨回本文件的值，
-- 因此本文件正常只应用一次。已下架项目（GMGN、BK8 等，active=0 或
-- deleted_at 非空）不在 UPDATE 范围内，一律不动。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-040-default-rating-distribution-20261128.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。不要直接改线上 D1。

ALTER TABLE platforms ADD COLUMN default_stars_5 INTEGER DEFAULT NULL;
ALTER TABLE platforms ADD COLUMN default_stars_4 INTEGER DEFAULT NULL;

-- 优先 7 家赌场：22×5★ + 5×4★ = 27 条，展示 4.8 分。
UPDATE platforms
   SET default_rating = 4.8,
       default_review_count = 27,
       default_stars_5 = 22,
       default_stars_4 = 5
 WHERE slug IN ('shuffle', 'bc-game', 'stake', 'betfury', 'rainbet', 'duelbits', 'gamdom')
   AND active = 1 AND deleted_at IS NULL;

-- 其余在营项目：12×5★ + 10×4★ = 22 条，展示 4.5 分。
UPDATE platforms
   SET default_rating = 4.5,
       default_review_count = 22,
       default_stars_5 = 12,
       default_stars_4 = 10
 WHERE active = 1 AND deleted_at IS NULL
   AND slug NOT IN ('shuffle', 'bc-game', 'stake', 'betfury', 'rainbet', 'duelbits', 'gamdom');

-- ============ 应用后核对（只读执行，全部通过才算迁移成功） ============
--   SELECT slug, default_rating, default_review_count, default_stars_5, default_stars_4
--     FROM platforms WHERE slug IN ('shuffle','bc-game','stake','betfury','rainbet','duelbits','gamdom');
--     -- 须为 7 行，均为 4.8 / 27 / 22 / 5
--   SELECT COUNT(*) FROM platforms
--    WHERE active = 1 AND deleted_at IS NULL
--      AND slug NOT IN ('shuffle','bc-game','stake','betfury','rainbet','duelbits','gamdom')
--      AND (default_rating <> 4.5 OR default_review_count <> 22
--        OR default_stars_5 <> 12 OR default_stars_4 <> 10);
--     -- 须为 0
--   SELECT slug FROM platforms WHERE slug IN ('gmgn','bk8');
--     -- default_rating / default_review_count / default_stars_5 / default_stars_4
--     -- 须与应用前一致（本迁移未动已下架行）
