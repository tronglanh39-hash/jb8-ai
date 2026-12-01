-- JB8.ai — D1 migration 065 回滚（六维评测文章内细长条 G 位）
--
-- 删除 slot G 的 ad_slots 行。注意：若已有投放活动引用 slot-g（slot_id），
-- 需先在后台暂停/删除相关活动，否则外键约束会阻止删除。
DELETE FROM ad_slots WHERE code = 'G';
