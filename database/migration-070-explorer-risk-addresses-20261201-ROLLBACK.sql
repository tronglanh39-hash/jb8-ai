-- ROLLBACK 070：删除 explorer_risk_addresses 表（及索引随表删除）。
-- 注意：回滚后浏览器地址页不再展示实体归属横幅（查表失败即无横幅），
-- 启发式风险分析（lib/chains/risks.ts）不受影响。
DROP TABLE IF EXISTS explorer_risk_addresses;
