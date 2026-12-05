-- 072 删除 platform_detail_sections 里 guide / risk 两区全部行（2026-12-01）
-- 背景：生产库 guide 18 + risk 11 = 29 行已于 2026-12-01 22:55 按用户批准（22:51）删除；
-- 种子文件 database/seed-detail-sections.sql 里的 4 行 INSERT 已清（Gate.io guide 2 +
-- BC.GAME risk 2）。但另 25 行藏在已应用迁移里：migration-022（ESLive guide 9 +
-- risk 9 = 18 行）与 migration-029（Gate.io guide 7 行）。已应用迁移正常不重跑，
-- 生产现在安全；但全新库按序应用迁移会把这 25 行插回来（前台过滤仍挡住不显示，
-- 但库里会脏）。本迁移在全新库上兜底清掉它们；在已删干净的生产库上是空操作。
-- 幂等：DELETE WHERE section IN ('guide', 'risk')，重跑删 0 行；不逐行列 id，
-- 不动 eligibility（参与条件）行；不碰其他表。
-- 部署顺序：067 → 068 → 069 → 070 → 071 → 072。
-- 不可逆：删前备份在 ~/workspace/jb8-ai-backups/
--   platform-detail-sections-guide-risk-backup-20261201-2255.json（29 行）
--   及同名 restore SQL（已在临时 sqlite 验过能原样插回 29 行）。

DELETE FROM platform_detail_sections WHERE section IN ('guide', 'risk');
