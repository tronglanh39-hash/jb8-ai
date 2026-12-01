-- migration-036-casino-priority-20261128.sql
-- 赌场优先展示（I1，2026-11-28 04:49 用户决定）：Shuffle、BC.GAME、Stake、
-- BetFury、Rainbet、Duelbits、Gamdom 这 7 家放到 Crypto Casino 分类最前面，
-- 排序权重最高；其余 8 家（Thrill、Betpanda、Cloudbet、Dexsport、Roobet、
-- Rollbit、Sportsbet.io、FortuneJack）按原相对顺序顺延排后。
--
-- 机制（现有机制，不新增字段、不写死代码）：只改 platforms.sort_order。
--   - 分类页默认排序（app/[locale]/apps/[category]/page.tsx，sort=rating）：
--     评分 desc → 评价数 desc → sort_order asc；全部默认 5.0/10 条时由
--     sort_order 决定，7 家优先即置顶；其余排序模式（clicks/latest/name）
--     本就以 sort_order 作并列 tie-break，不变。
--   - 首页轮播（app/[locale]/(home)/page.tsx + lib/content.ts）：
--     getPlatforms 按 category, sort_order 取数，LogoTrack 按传入顺序渲染，
--     赌场段按 sort_order 排，7 家优先即轮播赌场段前 7 位。
--   - 后台可调：/admin/platforms 编辑表单“排序”字段 +
--     PATCH /api/admin/platforms/[id]（sort_order，冲突自动顺移，记审计），
--     改后前台即刻生效；本迁移只是把 sort_order 的初值拨到目标顺序。
--
-- 目标值（分类内步长 10，与种子编号口径一致；只改 casino 分类）：
--   shuffle 10, bc-game 20, stake 30, betfury 40, rainbet 50,
--   duelbits 60, gamdom 70, thrill 80, betpanda 90, cloudbet 100,
--   dexsport 110, roobet 120, rollbit 130, sportsbet 140,
--   fortunejack 150, bk8 160。
-- bk8 同样拨到末尾（160）：BK8 下架由 I2 组并行做（active=0 +
-- deleted_at，与 GMGN 同款口径）；下架前它排赌场最后一位，不影响
-- “7 家优先 + 8 家在后”的 15 家口径；下架后本行 deleted_at 非空，
-- 不再参与 (category, sort_order) 唯一索引，本迁移对它的 UPDATE 无害。
-- 内容、链接、featured 一律不动；其它分类不动。
--
-- 幂等：全部按 slug 定位的绝对值 UPDATE，不以旧值为 WHERE 条件，可重复
-- 执行；两步法（先整体 +1000000 偏移、再逐家定值）避开
-- idx_platforms_category_sort 唯一索引在重排过程中的中间态冲突
-- （新值是旧值的重排，直接逐条 UPDATE 会撞唯一索引）。
-- 未在下表列出的赌场行（如管理员后续新增）：第一步后仍带 +1000000 偏移，
-- 即排在全部已知赌场之后、相对顺序不变，管理员可在后台再调 sort_order。
-- updated_at 不动：sort_order 调整不是内容更新，不干扰“最新”排序。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-036-casino-priority-20261128.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。不要直接改线上 D1。

-- 第一步：赌场全部分类行整体偏移，腾出目标值区间（避唯一索引冲突）。
UPDATE platforms SET sort_order = sort_order + 1000000
 WHERE category = 'casino' AND deleted_at IS NULL;

-- 第二步：逐家定值（7 家优先 + 8 家顺延 + 待下架 BK8 末尾）。
UPDATE platforms SET sort_order = 10 WHERE slug = 'shuffle' AND category = 'casino';
UPDATE platforms SET sort_order = 20 WHERE slug = 'bc-game' AND category = 'casino';
UPDATE platforms SET sort_order = 30 WHERE slug = 'stake' AND category = 'casino';
UPDATE platforms SET sort_order = 40 WHERE slug = 'betfury' AND category = 'casino';
UPDATE platforms SET sort_order = 50 WHERE slug = 'rainbet' AND category = 'casino';
UPDATE platforms SET sort_order = 60 WHERE slug = 'duelbits' AND category = 'casino';
UPDATE platforms SET sort_order = 70 WHERE slug = 'gamdom' AND category = 'casino';
UPDATE platforms SET sort_order = 80 WHERE slug = 'thrill' AND category = 'casino';
UPDATE platforms SET sort_order = 90 WHERE slug = 'betpanda' AND category = 'casino';
UPDATE platforms SET sort_order = 100 WHERE slug = 'cloudbet' AND category = 'casino';
UPDATE platforms SET sort_order = 110 WHERE slug = 'dexsport' AND category = 'casino';
UPDATE platforms SET sort_order = 120 WHERE slug = 'roobet' AND category = 'casino';
UPDATE platforms SET sort_order = 130 WHERE slug = 'rollbit' AND category = 'casino';
UPDATE platforms SET sort_order = 140 WHERE slug = 'sportsbet' AND category = 'casino';
UPDATE platforms SET sort_order = 150 WHERE slug = 'fortunejack' AND category = 'casino';
UPDATE platforms SET sort_order = 160 WHERE slug = 'bk8' AND category = 'casino';
