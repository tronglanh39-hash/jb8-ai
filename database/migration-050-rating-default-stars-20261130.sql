-- migration-050-rating-default-stars-20261130.sql
-- 35 人模拟评分（方案 A，用户 2026-11-30 12:24 选定；规约见
-- docs/RATING_35_SPEC_20261130.md §3 方案 A、§5 清单第 1 项，W-D 实施）。
--
-- 用户决定（取代 P0-2 的“真实评价 <5 条 → 评价不足”规则）：
--   1. 优先展示的 7 家赌场（Shuffle、BC.GAME、Stake、BetFury、Rainbet、
--      Duelbits、Gamdom）默认评分分布：30×5★ + 3×4★ + 1×3★ + 1×2★ + 0×1★
--      = 35 条，总分 167，均分 167/35 ≈ 4.77，展示为 4.8。
--   2. 其他在营项目默认评分分布：24×5★ + 7×4★ + 2×3★ + 1×2★ + 1×1★
--      = 35 条，总分 157，均分 157/35 ≈ 4.49，展示为 4.5。
--   3. 均分与 migration-040 的现行 4.8 / 4.5 一致，榜单排序基本不动；
--      低星只占 2–4 条，看着像真实分布又不拉低分。
--   4. 有 ≥5 条 approved 真实评价后自动按真实数据接管；手动锁定分仍优先。
--
-- 为什么再加三列新列：migration-040 只存了 default_stars_5 / default_stars_4
-- 两档，无 3★及以下；仅凭（评分，条数）无法精确还原 24×5★+7×4★+2×3★+
-- 1×2★+1×1★——lib/ratings.ts 的 defaultDistribution(4.5, 35) 会拆成
-- 18×5★+17×4★。所以分布必须显式存五列：default_stars_5 / _4 / _3 / _2 / _1；
-- 评分与条数由星数推导写入（count = 五者之和，rating =
-- round1((5·s5+4·s4+3·s3+2·s2+1·s1)/35)），前台三处（getEffectiveRating /
-- getEffectiveRatings / getRatingDistribution）共用同一解析（见 lib/ratings.ts
-- resolvePlatformDefaults）。五列都非空时显式分布生效；否则沿用旧的按分拆分布。
-- 后台改星数时五档须同时提供、总和必须 = 35，同步推导写入
-- default_rating/default_review_count；只改评分/条数而不提供星数时把五列
-- 星数清为 NULL，改回按分拆分布（沿用 migration-040 口径）。
--
-- 幂等：ALTER TABLE 只执行一次（SQLite 无 ADD COLUMN IF NOT EXISTS，与
-- migration-008/017/040 同款口径；重复执行在该语句报错退出，库内容不变）。
-- UPDATE 全部按 slug / active 定位的绝对值赋值，可重复执行，结果不变；
-- 但注意：重复应用本文件会把管理员事后在后台改过的默认值拨回本文件的值，
-- 因此本文件正常只应用一次。已下架项目（GMGN、BK8 等，active=0 或
-- deleted_at 非空）不在 UPDATE 范围内，一律不动。
-- 只写文件、不执行；执行走主会话部署流程。应用前请备份 D1。不要直接改线上 D1。
-- 本地验证：在临时 sqlite 库上应用 migration-008/017/040/050 后 UPDATE 再执行
-- 一次，结果不变（见 docs/BATCH2_WD_20261130.md §2）。

ALTER TABLE platforms ADD COLUMN default_stars_3 INTEGER DEFAULT NULL;
ALTER TABLE platforms ADD COLUMN default_stars_2 INTEGER DEFAULT NULL;
ALTER TABLE platforms ADD COLUMN default_stars_1 INTEGER DEFAULT NULL;

-- 优先 7 家赌场：30×5★ + 3×4★ + 1×3★ + 1×2★ + 0×1★ = 35 条，展示 4.8 分。
UPDATE platforms
   SET default_rating = 4.8,
       default_review_count = 35,
       default_stars_5 = 30,
       default_stars_4 = 3,
       default_stars_3 = 1,
       default_stars_2 = 1,
       default_stars_1 = 0
 WHERE slug IN ('shuffle', 'bc-game', 'stake', 'betfury', 'rainbet', 'duelbits', 'gamdom')
   AND active = 1 AND deleted_at IS NULL;

-- 其余在营项目：24×5★ + 7×4★ + 2×3★ + 1×2★ + 1×1★ = 35 条，展示 4.5 分。
UPDATE platforms
   SET default_rating = 4.5,
       default_review_count = 35,
       default_stars_5 = 24,
       default_stars_4 = 7,
       default_stars_3 = 2,
       default_stars_2 = 1,
       default_stars_1 = 1
 WHERE active = 1 AND deleted_at IS NULL
   AND slug NOT IN ('shuffle', 'bc-game', 'stake', 'betfury', 'rainbet', 'duelbits', 'gamdom');

-- ============ 应用后核对（只读执行，全部通过才算迁移成功） ============
--   SELECT slug, default_rating, default_review_count,
--          default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1
--     FROM platforms WHERE slug IN ('shuffle','bc-game','stake','betfury','rainbet','duelbits','gamdom');
--     -- 须为 7 行，均为 4.8 / 35 / 30 / 3 / 1 / 1 / 0
--   SELECT COUNT(*) FROM platforms
--    WHERE active = 1 AND deleted_at IS NULL
--      AND slug NOT IN ('shuffle','bc-game','stake','betfury','rainbet','duelbits','gamdom')
--      AND (default_rating <> 4.5 OR default_review_count <> 35
--        OR default_stars_5 <> 24 OR default_stars_4 <> 7 OR default_stars_3 <> 2
--        OR default_stars_2 <> 1 OR default_stars_1 <> 1);
--     -- 须为 0
--   SELECT slug FROM platforms WHERE slug IN ('gmgn','bk8');
--     -- default_rating / default_review_count / default_stars_5 / _4 / _3 / _2 / _1
--     -- 须与应用前一致（本迁移未动已下架行）
--   SELECT COUNT(*) FROM platforms WHERE active = 1 AND deleted_at IS NULL
--     AND (default_stars_5 + default_stars_4 + default_stars_3 + default_stars_2 + default_stars_1) <> 35;
--     -- 须为 0（在营平台星数总和均为 35）
