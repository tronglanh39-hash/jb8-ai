-- migration-068 ROLLBACK：逆序清理（只删 068 新建的一张表）
-- 注意：回滚会删除后台改过的权限矩阵——回滚后服务端回退到
-- lib/role-permissions.ts 代码矩阵（行为与迁移前一致）。
DROP TABLE IF EXISTS role_permissions;
