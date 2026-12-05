-- migration-069 ROLLBACK：逆序清理（只删 069 新建的一张表）
-- 注意：回滚后标签失效记录丢失，revalidatePath / revalidateTag 在
-- D1 标签缓存启用期间写入的失效标记一并消失；页面仍按 revalidate=60
-- 兜底过期（最迟 60 秒可见），不影响正常渲染。
DROP TABLE IF EXISTS revalidations;
