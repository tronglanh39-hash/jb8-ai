-- JB8.ai — D1 migration 065（2026-12-01，六维评测文章内细长条 G 位）
--
-- 编号：065（063、064 已被六维取用，065 为下一空号；见 docs/MIGRATION_QUEUE_20261130.md）。
--
-- 背景：六维评测文章式详情页在逐项解析与牌照与资金之间加约 50px 细长条
-- （slot G，PLAN.md §9 / 设计 §8）。G 位只走现有广告系统（AdSlot
-- variant="strip"），与任何卡片位互不共用；代码侧白名单同步放行 G：
-- lib/data/ads.ts（AD_SLOTS + AdSlotCode）、components/AdSlot.tsx（AdSlotId）。
--
-- 执行：仅 staging D1 先行验证，再随部署上生产；生产 D1 绝不直接执行。
-- 幂等：INSERT OR IGNORE，重复执行 0 行。
-- 执行前核对：SELECT COUNT(*) FROM ad_slots WHERE code='G'; 应为 0。
-- 执行后核对：同上查询应为 1；ad_slots 总行数 +1，其余位不受影响。
--
-- 数据步骤（非代码，后台操作）：G 位建好后，文章内细长条无投放即不显示。
-- 需在后台 /admin/ads 给 G 位新建活动；验收前确认 staging D1 有至少一条
-- slot_id='slot-g' 的 active 活动，否则细长条验收无法进行。
INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at)
VALUES ('slot-g', 'G', '六维文章细长条', '品牌详情页六维评测文章内细长条', '["728x90","970x90"]', 'all', 1, datetime('now'), datetime('now'));
